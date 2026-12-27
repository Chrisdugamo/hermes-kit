const STATUSES = ["open", "claimed", "in_progress", "blocked", "needs_review", "done"];
const PRIORITIES = ["low", "normal", "high", "urgent"];
const UPDATE_STATUSES = ["in_progress", "blocked", "needs_review"];
const EVENT_TYPES = [
  "task.created",
  "task.claimed",
  "task.updated",
  "task.closed",
  "task.rejected",
  "task.reassigned",
  "task.handoff_note",
  "task.review_asked",
  "task.reviewed"
];
const HELD_STATUSES = ["claimed", "in_progress", "blocked"];
const DEFAULT_ASSIGNEE = "grok";
const HANDOFF_NOTE_MAX = 2e3;
const STALE_MINUTES_DEFAULT = 30;
const SLEEP_MINUTES_DEFAULT = 10;
const ACTOR_STATUSES = ["active", "working", "blocked"];
const CHAT_CHOICES_MAX = 6;
const CHAT_CHOICE_LABEL_MAX = 80;
export {
  ACTOR_STATUSES,
  CHAT_CHOICES_MAX,
  CHAT_CHOICE_LABEL_MAX,
  DEFAULT_ASSIGNEE,
  EVENT_TYPES,
  HANDOFF_NOTE_MAX,
  HELD_STATUSES,
  PRIORITIES,
  SLEEP_MINUTES_DEFAULT,
  STALE_MINUTES_DEFAULT,
  STATUSES,
  UPDATE_STATUSES
};
