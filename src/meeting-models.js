import { BoardError } from "./errors.js";
import { MODELS } from "./sessions.js";
const CHATGPT = [
  { id: "gpt-6.3-astra", label: "GPT-6.3 Astra" },
  { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
  { id: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
  { id: "gpt-6-luna", label: "GPT-6 Luna" }
];
function modelsFor(platform, isDot = false) {
  if (platform === "Claude") return MODELS.map((row) => ({ ...row }));
  if (platform === "Codex" || platform === "ChatGPT" && !isDot) return CHATGPT.map((row) => ({ ...row }));
  return [];
}
function modelLabel(id) {
  return [...MODELS, ...CHATGPT].find((row) => row.id === id)?.label;
}
function pickModels(current, raw, seats) {
  const next = { ...current };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return next;
  for (const [name, value] of Object.entries(raw)) {
    const seat = seats.find((row) => row.agent === name);
    if (!seat) continue;
    const id = String(value ?? "").trim();
    if (!id) {
      delete next[name];
      continue;
    }
    if (!seat.models.some((row) => row.id === id)) throw new BoardError("invalid_input", `Ese modelo no se puede elegir para ${name}.`);
    next[name] = id;
  }
  return next;
}
export {
  modelLabel,
  modelsFor,
  pickModels
};
