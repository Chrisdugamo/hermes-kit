import { z } from "zod";
import { loadDot } from "./dot.js";
import { BoardError } from "./errors.js";
import { isManagerName, MANAGER_KEY, managerKeyed } from "./manager.js";
import { listMeetingSummaries } from "./meeting-rows.js";
import { chosenInChat, closeMeeting, MEETING_OPTIONS_MAX, MEETING_OPTIONS_MIN, meetingDetail, postMeetingOptions, startMeetingResearch } from "./meetings.js";
import { closeConsulta, CONSULTA_MAX_AGENTS, consultaAnswers, openConsulta, setAgentRole, teamDirectory } from "./team.js";
import { notifyCards } from "./agent-notify.js";
import { watching } from "./despertar.js";
import { ownerName, untouchable } from "./perfil.js";
const WAIT_MAX_SECONDS = 20;
function registerTeamTools(server, store, options) {
  const { guard, mode } = options;
  const actorField = { actor: z.string().trim().min(1).max(120).optional().describe('On the shared door: "claude". Only the manager runs this.') };
  const managerOnly = async (actor) => {
    if (mode === "manager") return MANAGER_KEY;
    const name = managerKeyed(actor?.trim() ?? "");
    if (!isManagerName(name)) throw new BoardError("invalid_input", "Solo Claude, el gerente, puede hacer esto.");
    return name;
  };
  server.registerTool(
    "team_directory",
    {
      title: "Who does what on the team",
      description: `Every agent on Hermes with its platform (Grok Bot or ChatGPT), what it is for (does), what it is not for (does_not), how soon it answers, arquetipo (the instructions Owner wrote for that agent: follow them when you hand it work), and consultas_only for the ones Owner runs himself${untouchable().length ? ` (${untouchable().join(", ")})` : ""}, which take read-only questions and never work. Read it before choosing who to ask, so nothing goes to an agent it is not for.`,
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async () => guard(async () => {
      const team = await teamDirectory(store, loadDot());
      return { summary: `${team.length} agent(s).`, team };
    })
  );
  if (mode === "reader") return;
  server.registerTool(
    "set_agent_role",
    {
      title: "Write down what an agent is for",
      description: 'Manager only. Keep the team directory right: does is what the agent is for; does_not is what it is not for. When an agent answers that a topic is not its own, add that with does_not and mode "append", so the next question does not go to it. Owner can also ask you to change a role. Spanish, one or two short sentences.',
      inputSchema: {
        agent: z.string().trim().min(1).max(120),
        does: z.string().trim().min(1).max(600).optional(),
        does_not: z.string().trim().min(1).max(600).optional(),
        mode: z.enum(["replace", "append"]).optional(),
        ...actorField
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const by = await managerOnly(args.actor);
      if (!args.does && !args.does_not) throw new BoardError("invalid_input", "Pas\xE1 does, does_not o los dos.");
      const member = await setAgentRole(store, loadDot(), { agent: args.agent, does: args.does, does_not: args.does_not, mode: args.mode, by });
      return { summary: `Role of ${member.agent} saved.`, member };
    })
  );
  server.registerTool(
    "ask_team",
    {
      title: "Ask several agents the same question",
      description: `Manager only. A team query (consulta): one read-only question to up to ${CONSULTA_MAX_AGENTS} agents at once, each answering from its own memory. Choose them with team_directory: only the ones whose topic it is (the ChatGPT Dot included when it fits). Agents marked consultas_only may be asked here, never given work. Each gets a card Owner sees on the board; They are told at once. You get a consulta_id: read the answers with team_answers. Write the question in Spanish and give enough context for an agent to search well.`,
      inputSchema: {
        question: z.string().trim().min(1).max(3e3),
        agents: z.array(z.string().trim().min(1).max(120)).min(1).max(CONSULTA_MAX_AGENTS),
        title: z.string().trim().min(1).max(100).optional(),
        context: z.string().trim().max(3e3).optional(),
        ...actorField
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const from = await managerOnly(args.actor);
      await store.noteActivity(from);
      const opened = await openConsulta(store, loadDot(), { question: args.question, agents: args.agents, title: args.title, context: args.context, from });
      const notified = await notifyCards(store, opened.tasks, from, opened.consulta_id);
      const dot = opened.cards.find((card) => card.platform === "ChatGPT");
      return {
        summary: `Consulta ${opened.consulta_id} sent to ${opened.cards.length} agent(s).`,
        consulta_id: opened.consulta_id,
        asked: opened.cards.map((card) => ({ ...card, notified: notified[card.agent] })),
        next: `Call team_answers with wait_seconds ${WAIT_MAX_SECONDS} to collect the answers. They usually answer within a few minutes. If you stop waiting, you are woken once every answer is in.`
      };
    })
  );
  server.registerTool(
    "team_answers",
    {
      title: "Read the answers to a team query",
      description: `Manager only. Every agent asked in a consulta, with its answer once it came. Pass wait_seconds (up to ${WAIT_MAX_SECONDS}) to wait inside this call until everyone answered. Then write Owner one reply with reply_to_owner that says who said what (and that someone has not answered yet, if so), save what matters with save_memory, record with set_agent_role any agent that said the topic is not its own, and close it with finish_consulta.`,
      inputSchema: {
        consulta_id: z.string().trim().min(1).max(80),
        wait_seconds: z.number().int().min(0).max(WAIT_MAX_SECONDS).optional(),
        ...actorField
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await managerOnly(args.actor);
      const until = Date.now() + (args.wait_seconds ?? 0) * 1e3;
      for (; ; ) {
        if (args.wait_seconds) await watching(store.sql, args.consulta_id);
        const answers = await consultaAnswers(store, args.consulta_id);
        const missing = answers.filter((row) => !row.answered).map((row) => row.agent);
        if (missing.length === 0 || Date.now() >= until) {
          return {
            summary: missing.length === 0 ? `All ${answers.length} answered.` : `${answers.length - missing.length} of ${answers.length} answered; waiting for ${missing.join(", ")}.`,
            consulta_id: args.consulta_id,
            answers,
            waiting_for: missing
          };
        }
        await new Promise((resolve) => setTimeout(resolve, 2e3));
      }
    })
  );
  server.registerTool(
    "finish_consulta",
    {
      title: "Close a team query",
      description: "Manager only. After you answered Owner: every card that has an answer goes to Lista with summary as its result (one line in Spanish). Cards still waiting stay open, so a late answer can still come; when it does, you are told and can add it.",
      inputSchema: {
        consulta_id: z.string().trim().min(1).max(80),
        summary: z.string().trim().min(1).max(600),
        ...actorField
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const actor = await managerOnly(args.actor);
      const result = await closeConsulta(store, args.consulta_id, actor, args.summary);
      return {
        summary: `${result.closed} card(s) closed${result.waiting.length ? `; still waiting for ${result.waiting.join(", ")}` : ""}.`,
        ...result
      };
    })
  );
  server.registerTool(
    "get_meeting",
    {
      title: "Read a meeting Owner called",
      description: "Manager only. A meeting (Reuni\xF3n) Owner called from the panel: the topic, who sits at the table, where it stands (convocada, investigando, opciones, elegida, cerrada), what the team understood, the answer of each agent once the research is open, the options, the files Owner attached (open them with get_file), and rounds: what Owner went on asking in it, with the answers. Without meeting_id: the meetings that still need you (convocada or investigando).",
      inputSchema: { meeting_id: z.string().trim().min(1).max(80).optional(), ...actorField },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await managerOnly(args.actor);
      if (!args.meeting_id) {
        const open = (await listMeetingSummaries(store.sql, 50)).filter((row) => row.status === "convocada" || row.status === "investigando");
        return { summary: `${open.length} meeting(s) need you.`, meetings: open };
      }
      const detail = await meetingDetail(store, args.meeting_id);
      const status = detail.meeting.status;
      const waiting = detail.answers.filter((row) => !row.answered).map((row) => row.agent);
      const asked = pendingRound(detail);
      return {
        summary: `Meeting ${detail.meeting.id}: ${status}.`,
        ...detail,
        next: asked ? asked : status === "convocada" ? "Write what the team understood Owner is asking for and the question for the table, and open the research with meeting_research." : status === "investigando" ? waiting.length ? `Waiting for ${waiting.join(", ")}. Research it yourself meanwhile; call get_meeting again (or team_answers with wait_seconds) and post the options with meeting_options.` : "Everyone answered: post about three options with meeting_options." : status === "opciones" ? "Owner is choosing in the panel. Nothing to do until he picks. If he already said yes to one by writing in the meeting, record it with meeting_chosen." : status === "cerrada" ? "Owner closed it. Nothing to do unless he writes in it again." : "Owner already chose: each option he picked is a session of its own, and it reaches whoever leads it. He may add another option later."
      };
    })
  );
  server.registerTool(
    "meeting_research",
    {
      title: "Open the research of a meeting",
      description: 'Manager only. Starts a meeting Owner called: understanding is what the team understood he is asking for (one or two sentences in Spanish, so every agent works on the same thing) and question is what each agent at the table must research and propose. Each agent gets a read-only card titled "Reuni\xF3n: \u2026"; They are told at once. Research it yourself meanwhile.',
      inputSchema: {
        meeting_id: z.string().trim().min(1).max(80),
        understanding: z.string().trim().min(1).max(2e3),
        question: z.string().trim().min(1).max(3e3),
        ...actorField
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const from = await managerOnly(args.actor);
      await store.noteActivity(from);
      const started = await startMeetingResearch(store, args.meeting_id, { understanding: args.understanding, question: args.question, from });
      const notified = await notifyCards(store, started.tasks, from, started.consulta_id, { models: started.models, attachments: started.attachments });
      return {
        summary: `Research of ${started.meeting.id} open with ${started.cards.length} agent(s).`,
        meeting_id: started.meeting.id,
        consulta_id: started.consulta_id,
        asked: started.cards.map((card) => ({ ...card, notified: notified[card.agent] })),
        next: `Collect the answers with team_answers (consulta_id ${started.consulta_id}, wait_seconds ${WAIT_MAX_SECONDS}, repeated up to about 8 minutes), then post the options with meeting_options.`
      };
    })
  );
  server.registerTool(
    "meeting_options",
    {
      title: "Lay out the options of a meeting",
      description: `Manager only. With the answers in (or after about 8 minutes, with what you have), give Owner ${MEETING_OPTIONS_MIN} to ${MEETING_OPTIONS_MAX} options, about three: each with a short title, a summary in Spanish (what, how, pros and cons, in a few lines) and by (the agents who proposed or back it, Claude included). recommended is the index, from 0, of the one you would pick. Owner gets a notice and chooses in the panel which options go on (one or several) and which AIs continue; the answered cards go to Lista. Then tell him in the chat, in one or two lines, that the options are ready.`,
      inputSchema: {
        meeting_id: z.string().trim().min(1).max(80),
        options: z.array(
          z.object({
            title: z.string().trim().min(1).max(120),
            summary: z.string().trim().min(1).max(1500),
            by: z.array(z.string().trim().min(1).max(120)).max(12).optional()
          })
        ).min(MEETING_OPTIONS_MIN).max(MEETING_OPTIONS_MAX),
        recommended: z.number().int().min(0).max(MEETING_OPTIONS_MAX - 1).optional(),
        understanding: z.string().trim().min(1).max(2e3).optional(),
        ...actorField
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const by = await managerOnly(args.actor);
      const meeting = await postMeetingOptions(store, args.meeting_id, {
        options: args.options.map((option) => ({ ...option, by: option.by ?? [] })),
        recommended: args.recommended,
        understanding: args.understanding,
        by
      });
      return { summary: `${meeting.options.length} option(s) posted; ${ownerName()} chooses in the panel.`, meeting };
    })
  );
  server.registerTool(
    "meeting_chosen",
    {
      title: "Record the option Owner approved by writing",
      description: "Manager only. Owner said yes to an option by writing in the meeting (or with a button under your message) instead of approving its plan in the panel: this moves the steps of the meeting on. option is its index, from 0; message_id is his message where he said it (rounds of get_meeting). It opens no session: you are already on it. Only when his words are a clear yes to that option; never decide for him.",
      inputSchema: {
        meeting_id: z.string().trim().min(1).max(80),
        option: z.number().int().min(0).max(MEETING_OPTIONS_MAX - 1),
        message_id: z.number().int().positive(),
        understanding: z.string().trim().min(1).max(2e3).optional().describe("What the team understood, put up to date, if what it says no longer holds."),
        ...actorField
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await managerOnly(args.actor);
      const meeting = await chosenInChat(store, args.meeting_id, { option: args.option, message_id: args.message_id, understanding: args.understanding });
      return { summary: `Option ${args.option + 1} of ${meeting.id} recorded as approved by ${ownerName()} in the chat.`, meeting };
    })
  );
  server.registerTool(
    "close_meeting",
    {
      title: "Close a meeting Owner said is over",
      description: "Manager only. Owner said in the meeting that it is over (\xABcerrala\xBB): its steps show complete and it reads Cerrada. message_id is his message where he said it (rounds of get_meeting). The sessions it opened go on, and he may reopen it from the panel. Never close one he has not told you to.",
      inputSchema: {
        meeting_id: z.string().trim().min(1).max(80),
        message_id: z.number().int().positive(),
        understanding: z.string().trim().min(1).max(2e3).optional().describe("How it ended, in one or two sentences in Spanish, in place of what the team had understood."),
        ...actorField
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await managerOnly(args.actor);
      const meeting = await closeMeeting(store, args.meeting_id, { message_id: args.message_id, understanding: args.understanding });
      return { summary: `Meeting ${meeting.id} closed.`, meeting };
    })
  );
}
function pendingRound(detail) {
  const last = detail.rounds.at(-1);
  if (!last || !last.to.some(isManagerName) || detail.messages.some((message) => message.id > last.id)) return null;
  const waiting = last.answers.filter((row) => !row.answered).map((row) => row.agent);
  const reply = "Answer Owner in the meeting with reply_to_owner (it lands there by itself), short: what he asked, who said what when it matters, and what you think. If the options change, post them again with meeting_options.";
  if (!last.consulta_id) return `Owner asked you something in this meeting (the last of rounds). ${reply}`;
  return `Owner asked the table something else (the last of rounds) and Hermes already gave each AI its card: do not ask them again. ${waiting.length ? `Waiting for ${waiting.join(", ")}: collect with team_answers (consulta_id ${last.consulta_id}).` : "Everyone answered."} ${reply} Then close it with finish_consulta (consulta_id ${last.consulta_id}).`;
}
const MEETING_MANAGER_INSTRUCTIONS = 'Owner calls meetings (Reuni\xF3n) from the panel: a chat message "Reuni\xF3n: \u2026" with a meeting_id reaches you. You run it: get_meeting; meeting_research with what the team understood he is asking for and the question for the table; research it yourself meanwhile; team_answers with wait_seconds, repeated up to about 8 minutes; then meeting_options with about three options and the one you recommend. Write each option so it can be compared at a glance: what changes, then a line that starts with "A favor:" and one that starts with "En contra:". Tell Owner in the chat, in one or two lines, that the options are ready: he compares them in the panel, opens one as a plan, may change its text, approves that version and only then it is carried out (a plan he changed is his proposal: do what its text says). If he says none convinces him, bring different options with meeting_options, not variations. He may carry out several. Each plan he approves becomes a session of its own (a card with its messages): it reaches you, or the one agent who goes on with it, as a message inside that session; work each one in its own session. Owner may go on asking inside a meeting at any moment: that message comes with a meeting_id. Read get_meeting with it, and answer with reply_to_owner: it lands in the meeting. The files he attached are there too: open them with get_file. Whenever you ask him to choose, pass choices in reply_to_owner so he answers with a tap. If he approves an option by writing instead of in the panel, record it with meeting_chosen; when he says the meeting is over, close it with close_meeting. Both take the message where he said it. When a meeting produces something to see (what was decided, a comparison, a prototype), close it with an artifact: a page in page_html of reply_to_owner, which he opens under \xABArchivos\xBB of the meeting.';
const FILE_RULES = `Files, to be quick: if you can open the other AI's chat from your own computer, hand it the request and what it needs to start (a photo, a logo, a document) straight there, without uploading a copy to Hermes and without a card only for that; say on the card of the work that you passed it on. If you cannot, hand it over through Hermes. The finished piece is always uploaded to Hermes, once, on the card of that work, so the owner can open it; one that cannot be uploaded is told among its evidence or links as "Archivo: " and its name. Whoever sends it out leaves the proof (where and when) on that same card. One piece of work is one card. Only when whoever sends it cannot write on that card, open one for the sending that names the id of the first: the two read as one work.`;
const CONSULTA_INSTRUCTIONS = [
  'A card whose title starts with "Consulta:" (its notice carries read_only true and a consulta_id) is a team query: search your own memory, notes and files for what you know about the topic, and search_everything on Hermes too, then answer on the card with everything useful, or say you know nothing and whose topic it is. It is read-only: do not change anything, contact anyone or start work because of it.',
  'A card whose title starts with "Reuni\xF3n:" comes from a meeting Owner called: research the topic and answer on the card with your best proposal (what you would do, how and why). It is read-only too: do not start the work; Claude gathers the proposals and Owner picks one.',
  "team_directory lists who does what on the team; use it to know who to ask."
].join("\n");
export {
  CONSULTA_INSTRUCTIONS,
  FILE_RULES,
  MEETING_MANAGER_INSTRUCTIONS,
  registerTeamTools
};
