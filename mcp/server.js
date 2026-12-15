import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const base = new URL(process.env.MIND_PALACE_URL || "http://100.120.215.62:3000");
const server = new McpServer({ name: "mind-palace", version: "1.0.0" });

async function api(path, body) {
  const response = await fetch(new URL(path, base), {
    signal: AbortSignal.timeout(15000),
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(`${path} HTTP ${response.status}: ${data?.error || response.statusText}`);
  }
  return response.json();
}

// Keep read-modify-write operations and board switches ordered within this process.
let pending = Promise.resolve();
function tool(name, description, inputSchema, run) {
  server.registerTool(name, { description, inputSchema }, (args) => {
    const work = pending.then(() => run(args));
    pending = work.catch(() => {});
    return work.then(
      value => ({ content: [{ type: "text", text: JSON.stringify(value) }] }),
      error => ({ isError: true, content: [{ type: "text", text: error.message }] }),
    );
  });
}

const state = () => api("/api/state");
function save({ board, cards, connections, viewport }, removeIds) {
  return api("/api/state", {
    board: { title: board.title, folderId: board.folderId },
    cards, connections, viewport, removeIds,
  });
}

tool("list_boards", "List board IDs and titles.", {}, async () => {
  const data = await api("/api/boards");
  return (data.boards ?? data).map(({ id, title }) => ({ id, title }));
});

tool("get_active_state", "Read the active board ID, cards, connections and shapes.", {}, async () => {
  const { activeBoardId, cards, connections, shapes } = await state();
  return { activeBoardId, cards, connections, shapes };
});

const id = z.string().min(1);
const fields = z.object({ title: z.string(), body: z.string(), x: z.number(), y: z.number() });

tool("create_card", "Append a card to the active board.", {
  ...fields.shape, type: z.string().min(1).default("note"),
}, async args => {
  const current = await state();
  const card = { id: "c" + randomUUID(), tags: [], todos: [], ...args };
  current.cards.push(card);
  await save(current);
  return card;
});

tool("update_card", "Edit only the supplied fields on an active board card.", {
  id, ...fields.partial().shape,
}, async ({ id, ...changes }) => {
  const current = await state();
  const card = current.cards.find(card => card.id === id);
  if (!card) throw new Error("Unknown card: " + id);
  Object.assign(card, changes);
  await save(current);
  return card;
});

tool("delete_cards", "Delete active board cards and their connections. The server may reject clearing the board.", {
  ids: z.array(id).min(1),
}, async ({ ids }) => {
  const current = await state();
  const existing = new Set(current.cards.map(card => card.id));
  const missing = ids.filter(id => !existing.has(id));
  if (missing.length) throw new Error("Unknown cards: " + missing.join(", "));
  const deleted = new Set(ids);
  current.cards = current.cards.filter(card => !deleted.has(card.id));
  current.connections = current.connections.filter(c => !deleted.has(c.from) && !deleted.has(c.to));
  await save(current, ids);
  return { deletedIds: ids };
});

tool("switch_board", "Change the active board for all connected clients.", { boardId: id }, async args => {
  const { activeBoardId } = await api("/api/boards/switch", args);
  return { activeBoardId };
});

await server.connect(new StdioServerTransport());
