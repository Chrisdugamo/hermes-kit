import { isManagerName, MANAGER_LABEL } from "./manager.js";
const STAGE_WINDOW_MS = 6e4;
const ELON_NAMES = /* @__PURE__ */ new Set(["grok", "elon", "elon bot"]);
function key(name) {
  return name.trim().toLowerCase();
}
function isClaude(name) {
  return isManagerName(name);
}
function isOwner(name) {
  return key(name) === "owner";
}
function isElon(name) {
  return ELON_NAMES.has(key(name));
}
function same(a, b) {
  return key(display(a)) === key(display(b));
}
function display(name) {
  if (isClaude(name)) return MANAGER_LABEL;
  if (isElon(name)) return "Elon Bot";
  const short = name.split(/\s+-\s+/)[0]?.trim() ?? "";
  return short || name.trim();
}
function onStage(actors, name) {
  return actors.some((actor) => same(actor, name));
}
function otherName(name) {
  if (!name.trim() || isClaude(name) || isElon(name) || isOwner(name)) return null;
  return display(name);
}
function firstOther(messages, presence, openIds) {
  for (const message of messages) {
    const from = otherName(message.from);
    if (from) return from;
    const to = otherName(message.to);
    if (to) return to;
  }
  for (const row of presence) {
    const tied = Boolean(row.task_id && openIds.has(row.task_id));
    const name = otherName(row.name);
    if (tied && name) return name;
  }
  return null;
}
function deriveStage(input) {
  const now = Date.parse(input.now);
  const openTasks = (input.tasks ?? []).filter((task) => task.status !== "done");
  const openIds = new Set(openTasks.map((task) => task.id).filter((id) => Boolean(id)));
  const talks = input.talks.filter((talk) => {
    const at = Date.parse(talk.created_at);
    if (Number.isNaN(at)) return false;
    if (now - at < STAGE_WINDOW_MS) return true;
    return Boolean(talk.task_id && openIds.has(talk.task_id));
  });
  const tasks = openTasks;
  const presence = input.presence ?? [];
  const messages = [
    ...talks,
    ...tasks.map((task) => ({
      from: task.parent && !isClaude(task.parent) && !isOwner(task.parent) ? task.parent : "claude",
      to: task.assignee,
      note: task.title,
      parent: task.parent ?? null,
      task_id: task.id ?? null,
      created_at: task.updated_at
    }))
  ].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.note.localeCompare(b.note));
  let primary = "Elon Bot";
  for (const message of messages) {
    if (isClaude(message.to) || isElon(message.to)) continue;
    const parent = message.parent?.trim() ?? "";
    const originated = isClaude(message.from) || isElon(message.from);
    if (originated && (!parent || isClaude(parent))) primary = display(message.to);
  }
  if (isElon(primary)) {
    const first = firstOther(messages, presence, openIds);
    if (first) primary = first;
  }
  const names = [MANAGER_LABEL, primary];
  let grew = true;
  while (grew) {
    grew = false;
    for (const message of messages) {
      const from = display(message.from);
      const to = display(message.to);
      if (from === to) continue;
      if (onStage(names, from) && !onStage(names, to) && !isClaude(to) && !(isElon(to) && !isElon(primary))) {
        names.push(to);
        grew = true;
      } else if (onStage(names, to) && !onStage(names, from) && !isClaude(from) && !isElon(from)) {
        names.push(from);
        grew = true;
      }
    }
    for (const row of presence) {
      const tied = Boolean(row.task_id && openIds.has(row.task_id)) || Boolean(row.talking_to && (onStage(names, row.talking_to) || isClaude(row.talking_to)) && (messages.length > 0 || openIds.size > 0));
      const name = otherName(row.name);
      if (tied && name && !onStage(names, name)) {
        names.push(name);
        grew = true;
      }
    }
  }
  let line = null;
  let lastTalk = null;
  for (const message of messages) {
    const from = display(message.from);
    const to = display(message.to);
    if (from === to || !onStage(names, from) || !onStage(names, to)) continue;
    lastTalk = { from, to };
    const fromIndex = names.findIndex((name) => same(name, from));
    const toIndex = names.findIndex((name) => same(name, to));
    if (Math.abs(fromIndex - toIndex) === 1) line = { from, to };
  }
  if (!line && lastTalk) {
    const speaker = lastTalk.from;
    const index = names.findIndex((name) => same(name, speaker));
    if (index > 0) line = { from: names[index - 1], to: names[index] };
    else if (index >= 0 && index < names.length - 1) line = { from: names[index], to: names[index + 1] };
    else line = lastTalk;
  }
  if (!line && names.length >= 2 && messages.length > 0) {
    line = { from: names[names.length - 2], to: names[names.length - 1] };
  }
  const links = names.slice(0, -1).map((from, index) => {
    const to = names[index + 1];
    const active = Boolean(line && (same(line.from, from) && same(line.to, to) || same(line.from, to) && same(line.to, from)));
    return { from, to, active };
  });
  const actors = names.map((name) => {
    const involved = messages.some((message) => same(message.to, name) || same(message.from, name)) || presence.some((row) => same(row.name, name) && (row.task_id && openIds.has(row.task_id) || Boolean(row.talking_to)));
    return {
      name,
      doing: doingOf(name, messages, presence),
      kind: isClaude(name) ? "claude" : isElon(name) ? "elon" : "agent",
      // A handoff or open task wakes the assignee immediately, without waiting for a heartbeat.
      asleep: involved ? false : presence.some((row) => same(row.name, name) && row.asleep === true)
    };
  });
  return { actors, line, links, quiet: messages.length === 0 };
}
function doingOf(name, messages, presence) {
  let note = "";
  for (const message of messages) {
    if (same(message.to, name) || same(message.from, name)) note = message.note;
  }
  if (note) return note;
  const row = presence.find((item) => same(item.name, name));
  if (row?.note?.trim()) return row.note.trim();
  if (isClaude(name)) return "Presente.";
  if (isElon(name)) return "Presente.";
  return "En espera";
}
export {
  STAGE_WINDOW_MS,
  deriveStage
};
