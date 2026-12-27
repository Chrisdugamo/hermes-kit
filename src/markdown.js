import { STATUSES } from "./types.js";
const SECTION_TITLE = {
  open: "Abiertas",
  claimed: "Reclamadas",
  in_progress: "En progreso",
  blocked: "Bloqueadas",
  needs_review: "En revisi\xF3n",
  done: "Hechas"
};
function renderBoard(tasks, meta) {
  const lines = [
    "# Tablero",
    "",
    `Actualizado: ${meta.generatedAt.toISOString()}`,
    `Una tarea reclamada, en progreso o bloqueada queda stale a los ${meta.staleMinutes} minutos sin actividad.`,
    `Tareas: ${tasks.length}`,
    ""
  ];
  for (const status of STATUSES) {
    const group = tasks.filter((task) => task.status === status);
    lines.push(`## ${SECTION_TITLE[status]} (\`${status}\`)`, "");
    if (group.length === 0) {
      lines.push("_Ninguna._", "");
      continue;
    }
    for (const task of group) {
      lines.push(...renderTask(task), "");
    }
  }
  return `${lines.join("\n").replace(/\n+$/u, "")}
`;
}
function renderTask(task) {
  const stale = task.stale ? " \u2014 STALE" : "";
  const lines = [`### ${oneLine(task.title)} (\`${task.id}\`)${stale}`, ""];
  if (task.read_first) {
    lines.push(`> **Leer primero** \u2014 ${oneLine(task.read_first.author)}, ${task.read_first.at}`);
    for (const line of task.read_first.handoff_note.split("\n")) {
      lines.push(`> ${line}`);
    }
    lines.push("");
  }
  lines.push(`- Asignado: ${task.assignee}`);
  lines.push(`- Prioridad: ${task.priority}`);
  lines.push(`- Estado: ${task.status}`);
  if (task.stale) lines.push(`- Stale: s\xED, sin actividad desde ${task.last_activity_at}`);
  if (task.due) lines.push(`- Vence: ${task.due}`);
  lines.push(`- No tocar: ${task.do_not_touch.length ? task.do_not_touch.join(", ") : "\u2014"}`);
  if (task.claimed_by) lines.push(`- Reclamada por: ${task.claimed_by}`);
  if (task.close_reason) {
    lines.push(`- \xDAltimo cierre: ${task.close_decision ?? "\u2014"} \u2014 ${oneLine(task.close_reason)}`);
  }
  lines.push("", "**Objetivo**", "", task.objective.trim(), "", "**Criterio de done**", "", task.done_criteria.trim());
  if (task.context.trim()) {
    lines.push("", "**Contexto**", "", task.context.trim());
  }
  return lines;
}
function oneLine(value) {
  return value.replace(/\s+/gu, " ").trim();
}
export {
  renderBoard
};
