# mind-palace MCP

Run `npm install` in this directory with Node.js 20 or newer. The client launches
`node /home/gus/mind-palace/mcp/server.js` over stdio. A silent terminal while
stdin stays open is expected. The app must be reachable over Tailscale at
`http://100.120.215.62:3000` or the origin specified by `MIND_PALACE_URL`.
No token is needed. Use a local absolute script path on the machine running
the client and an absolute Node executable path if its PATH lacks Node.

## Claude Desktop and Cursor

Merge this JSON into [Claude Desktop](https://modelcontextprotocol.io/docs/develop/connect-local-servers)
under Settings → Developer → Edit Config (`claude_desktop_config.json`).
Quit and reopen Claude Desktop.

For [Cursor](https://cursor.com/docs/context/mcp), use the same JSON in
`.cursor/mcp.json` in the project or `~/.cursor/mcp.json` globally.
If you keep a shared `.mcp.json`, copy its entry into Cursor's settings file.
Enable mind-palace in Cursor's MCP settings.

```json
{
  "mcpServers": {
    "mind-palace": {
      "command": "node",
      "args": ["/home/gus/mind-palace/mcp/server.js"],
      "env": { "MIND_PALACE_URL": "http://100.120.215.62:3000" }
    }
  }
}
```

## Codex

Add to [Codex](https://developers.openai.com/codex/mcp/) in `~/.codex/config.toml`,
restart Codex and check `codex mcp list`.

```toml
[mcp_servers.mind-palace]
command = "node"
args = ["/home/gus/mind-palace/mcp/server.js"]

[mcp_servers.mind-palace.env]
MIND_PALACE_URL = "http://100.120.215.62:3000"
```

## Tools

- `list_boards()` returns IDs and titles.
- `get_active_state()` returns activeBoardId, cards, connections and shapes.
- `create_card(title, body, x, y, type?)` returns the new card. Type defaults to note.
- `update_card(id, title?, body?, x?, y?)` returns the edited card.
- `delete_cards(ids)` takes a nonempty array of card IDs and removes related connections.
  Unknown IDs abort the operation. Saves include removeIds. The app rejects deleting
  every card with HTTP 409. This server never overrides protection with force.
- `switch_board(boardId)` changes the active board globally.

Check the active board before editing. Calls are serialized within one process.
Other clients can switch boards or overwrite changes between a read and a save.
Avoid simultaneous edits and refresh state after a conflict.
