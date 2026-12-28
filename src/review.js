import { z } from "zod";
import { notifyAgent } from "./agent-notify.js";
import { filesToSend } from "./chat-route.js";
import { wakeClaude, wakeOnMessage } from "./claude-cloud.js";
import { loadWaker } from "./despertar.js";
import { agentKey, filesHandedOver, workedOnIt } from "./expediente.js";
import { isDuetName, isManagerName, MANAGER_KEY, MANAGER_LABEL } from "./manager.js";
import { ownerSet } from "./perfil.js";
import { executorName } from "./puestos.js";
const REVIEWER = "Elon Bot";
const nameOf = (name) => isManagerName(name) ? MANAGER_LABEL : agentKey(name) === agentKey(REVIEWER) ? REVIEWER : name.split(/\s+-\s+/u)[0] || name;
const isOwner = (name) => agentKey(name) === "owner" || ownerSet() !== "" && agentKey(name) === agentKey(ownerSet());
function howToProve(taskId) {
  return `Al mandarla, dej\xE1 el comprobante en esta misma tarjeta (${taskId}): post_update con status needs_review y proof con ad\xF3nde y cu\xE1ndo sali\xF3. Con eso se cierra sola.`;
}
async function pickReviewer(store, task, made) {
  const asker = task.requested_by?.trim() || MANAGER_KEY;
  const candidates = [...await loadWaker(store.sql) ? [await executorName(store.sql)] : [], ...isDuetName(asker) ? [] : [asker], MANAGER_KEY];
  return candidates.find((name) => !made(name) && !isOwner(name)) ?? null;
}
async function openReview(store, taskId) {
  const { task, updates } = await store.getTask(taskId);
  if (task.status !== "needs_review" || task.consulta_id || isOwner(task.requested_by ?? "")) return null;
  const delivery = [...updates].reverse().find((update) => update.status === "needs_review");
  const known = [];
  for (const id of delivery ? filesHandedOver(delivery) : []) if (await store.attachmentMeta(id)) known.push(id);
  if (!delivery || known.length === 0) return null;
  const reviewer = await pickReviewer(store, task, (name) => workedOnIt(task, updates, name) || agentKey(name) === agentKey(delivery.author));
  if (!reviewer) return null;
  await store.askReview(task.id, reviewer);
  const { lines, attachments } = await filesToSend(store, known.slice(0, 6));
  return {
    reviewer,
    attachments,
    ask: [
      `Revis\xE1 esta entrega de ${nameOf(delivery.author)} contra lo que se pidi\xF3. Abr\xED cada archivo y comparalo punto por punto.`,
      `Tarjeta: ${task.id}, \xAB${task.title}\xBB.`,
      `Se pidi\xF3: ${task.objective}`,
      `Est\xE1 lista cuando: ${task.done_criteria}`,
      `Dijo al entregar: ${delivery.message}`,
      `${lines}
(se bajan con el token de Hermes, cabecera Authorization: Bearer)`,
      `Contest\xE1 una sola vez con review_delivery (task_id ${task.id}): verdict "ok" si coincide, o "missing" y en note qu\xE9 falta. No la rehagas ni se la mandes a nadie.`
    ].join("\n\n")
  };
}
async function tellReviewer(store, task, ask) {
  if (isManagerName(ask.reviewer)) {
    await wakeClaude(store, { kind: "request", from: "Hermes", text: ask.ask, request_id: task.id, title: `Revisar: ${task.title}` });
    return;
  }
  await say(store, ask.reviewer, `Revis\xE1 \xAB${task.title}\xBB contra lo que se pidi\xF3.`, task.id, { text: ask.ask, attachments: ask.attachments });
}
async function reviewAfterDelivery(store, task) {
  const ask = await openReview(store, task.id);
  if (!ask) return null;
  await tellReviewer(store, task, ask);
  return nameOf(ask.reviewer);
}
async function say(store, to, text, taskId, full = {}) {
  const talk = await store.addTalk({ from: MANAGER_KEY, to, note: text.slice(0, 500), taskId });
  await notifyAgent(store, {
    type: "talk",
    from: MANAGER_KEY,
    to,
    id: talk.id,
    text: full.text ?? text,
    parent: null,
    task_id: talk.task_id,
    ...full.attachments?.length ? { attachments: full.attachments } : {},
    created_at: talk.created_at
  });
}
async function settleReview(store, input) {
  const before = (await store.getTask(input.taskId)).task;
  const maker = before.claimed_by || before.assignee;
  const task = await store.reviewDelivery(input);
  const who = nameOf(input.by);
  const asker = before.requested_by?.trim() || MANAGER_KEY;
  const mine = agentKey(asker) === agentKey(input.by);
  if (input.verdict === "missing") {
    const text2 = `Falta algo en \xAB${task.title}\xBB, lo revis\xF3 ${who}: ${input.note?.trim() ?? ""}`;
    if (isManagerName(maker)) await wakeOnMessage(store, task.id, who, text2);
    else await say(store, maker, text2, task.id);
    return { task, next: `${nameOf(maker)} ya sabe qu\xE9 falta.` };
  }
  if (task.status === "done") return { task, next: "La tarjeta ya estaba en Lista: tu revisi\xF3n qued\xF3 anotada." };
  if (mine) return { task, next: `Si va para afuera, mandala. ${howToProve(task.id)}` };
  const text = `${who} revis\xF3 \xAB${task.title}\xBB y coincide con lo pedido. Si va para afuera, ya la pod\xE9s mandar. ${howToProve(task.id)}`;
  if (isManagerName(asker)) await wakeOnMessage(store, task.id, who, text);
  else if (!isOwner(asker)) await say(store, asker, text, task.id);
  return { task, next: `${nameOf(asker)} ya sabe que est\xE1 bien.` };
}
async function deliveriesToReview(store, me) {
  const waiting = await store.reviewsWaiting(me);
  return Promise.all(
    waiting.map(async (task) => {
      const { updates } = await store.getTask(task.id);
      const delivery = [...updates].reverse().find((update) => update.status === "needs_review");
      return {
        request_id: task.id,
        title: task.title,
        request: task.objective,
        done_when: task.done_criteria,
        made_by: nameOf(delivery?.author ?? task.assignee),
        answer: delivery?.message,
        links: delivery?.evidence,
        how: "Open each file, compare it with the request and answer once with review_delivery."
      };
    })
  );
}
function registerReviewTool(server, store, options) {
  const { guard, me } = options;
  server.registerTool(
    "review_delivery",
    {
      title: "Review what another agent delivered",
      description: `Say whether a delivery is what was asked. Use it when Hermes asks you to review one: open every file, compare it with the request and answer once. verdict "ok": it matches, and whoever asked is told it can go out. verdict "missing": note (in Spanish) says what is missing or wrong, and the card goes back to the agent that made it. You cannot review your own work.${me ? "" : " reviewer is your own exact agent name."}`,
      inputSchema: {
        task_id: z.string().trim().min(1),
        verdict: z.enum(["ok", "missing"]),
        note: z.string().trim().max(600).optional(),
        ...me ? {} : { reviewer: z.string().trim().min(1).max(120) }
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const by = me ?? String(args.reviewer ?? "");
      await store.noteActivity(by);
      const { task, next } = await settleReview(store, { taskId: args.task_id, by, verdict: args.verdict, note: args.note });
      return { summary: `${task.id} is ${task.status}. ${next}`, status: task.status };
    })
  );
}
export {
  deliveriesToReview,
  howToProve,
  openReview,
  registerReviewTool,
  reviewAfterDelivery,
  settleReview,
  tellReviewer
};
