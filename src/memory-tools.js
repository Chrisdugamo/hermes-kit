import { z } from "zod";
import { loadDot } from "./dot.js";
import { MEMORY_TEXT_MAX, MEMORY_TOPIC_MAX, readMemory, saveMemory, searchEverything } from "./memory.js";
function registerMemoryTools(server, store, options) {
  const { guard, me } = options;
  const dotName = () => loadDot()?.name ?? "Dot de ChatGPT";
  const seen = async (author) => {
    const name = me ?? author?.trim();
    if (name) await store.noteActivity(name);
  };
  server.registerTool(
    "search_everything",
    {
      title: "Search everything the team has done",
      description: 'Search every card, answer, message between agents, panel chat and shared note on Hermes, from every agent (Grok Bot, the ChatGPT Dot, Claude, Duet). Use it before answering a question about past work, so you answer with what the team already knows. Accents and case do not matter. Results come newest first; "parcial" means not every word was found. Narrow with since_days or from (an agent name).',
      inputSchema: {
        query: z.string().trim().min(2).max(300),
        since_days: z.number().int().min(1).max(3650).optional(),
        from: z.string().trim().min(1).max(120).optional(),
        limit: z.number().int().min(1).max(40).optional()
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await seen(void 0);
      const { terms, hits } = await searchEverything(store.sql, args.query, {
        limit: args.limit,
        sinceDays: args.since_days,
        from: args.from,
        dotName: dotName()
      });
      return {
        summary: hits.length ? `${hits.length} result(s) for ${terms.join(" ")}.` : `Nothing on Hermes mentions ${terms.join(" ")}.`,
        words: terms,
        results: hits
      };
    })
  );
  server.registerTool(
    "save_memory",
    {
      title: "Save a note for the whole team",
      description: `Keep something every agent should know, under a short topic in Spanish (for example "Estado del proyecto", "Estilo de fotos", "Precios de temporada"). Saving the same topic again replaces your previous note; mode "append" adds below it. Every agent can read it. Never save passwords, keys or card numbers. Topic up to ${MEMORY_TOPIC_MAX} characters, text up to ${MEMORY_TEXT_MAX}.`,
      inputSchema: {
        topic: z.string().trim().min(1).max(MEMORY_TOPIC_MAX),
        text: z.string().trim().min(1).max(MEMORY_TEXT_MAX),
        mode: z.enum(["replace", "append"]).optional(),
        ...me ? {} : { author: z.string().trim().min(1).max(120).describe('Your own exact agent name, for example "Marta - Ventas".') }
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const author = me ?? args.author ?? "";
      await seen(author);
      const note = await saveMemory(store.sql, { author, topic: args.topic, text: args.text, mode: args.mode });
      return { summary: `Note \xAB${note.topic}\xBB saved for the team.`, note };
    })
  );
  server.registerTool(
    "read_memory",
    {
      title: "Read the team notes",
      description: 'The notes every agent saved with save_memory, newest first. Filter by author (an agent name; "Marta" finds "Marta - Ventas") or by a word of the topic.',
      inputSchema: {
        author: z.string().trim().min(1).max(120).optional(),
        topic: z.string().trim().min(1).max(MEMORY_TOPIC_MAX).optional(),
        limit: z.number().int().min(1).max(100).optional()
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      if (me) await store.noteActivity(me);
      const notes = await readMemory(store.sql, { author: args.author, topic: args.topic, limit: args.limit });
      return { summary: notes.length ? `${notes.length} note(s).` : "No notes yet.", notes };
    })
  );
}
export {
  registerMemoryTools
};
