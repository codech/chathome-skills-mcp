# chathome-skills-mcp

[![Glama MCP Server](https://glama.ai/mcp/servers/codech/chathome-skills-mcp/badge)](https://glama.ai/mcp/servers/codech/chathome-skills-mcp)

A thin, read-only, zero-API-key Model Context Protocol (MCP) server for searching the public [ChatHome Skills](https://skill.chathome.org/en) catalog of open-source MCP servers and agent skills.

This server wraps ChatHome Skills' public read-only JSON API over `stdio`, returning structured search results, direct install commands, live endpoint probe status, automated security scan signals, and links to editorially independent comparison guides.

Listed on Glama: https://glama.ai/mcp/servers/codech/chathome-skills-mcp

## Features

- **Zero API keys required** — queries public, unauthenticated read-only endpoints on `skill.chathome.org`.
- **Read-only by design** — all tools are annotated `readOnlyHint: true` and `destructiveHint: false`.
- **Live catalog signals** — filter for live-probed (`liveOnly`) and directly installable (`directInstallOnly`) MCP servers and agent skills.
- **Minimal footprint** — built on `@modelcontextprotocol/sdk` and `zod` with Node.js built-in `fetch` and `AbortSignal.timeout`.

## Tools

| Tool | Description | Key Parameters |
| :--- | :--- | :--- |
| `search_catalog` | Search open-source MCP servers and agent skills in the ChatHome Skills catalog. | `q`, `category`, `type` (`mcp-server` \| `skill`), `liveOnly`, `directInstallOnly`, `limit` (`1`–`25`, default `10`) |
| `get_item_details` | Fetch full metadata, install command, repository provenance, liveness probe status, and security scan findings for one item. | `slug` (required) |
| `list_best_guides` | List the 8 free, live-data Top 5 comparison guides (coding skills, databases, browser automation, GitHub/Git, search, filesystem, productivity, security/DevOps). | `category` (optional) |

### Example Prompts

- *"Search ChatHome Skills for live-verified PostgreSQL MCP servers with a direct install command."*
- *"Get full details, license, and security findings for `fastmcp-a8c98037`."*
- *"List the ChatHome Skills comparison guides for browser automation and databases."*

## Installation & Client Configuration

Requires **Node.js 20+** (or Docker). No environment variables or API keys are required.

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "chathome-skills": {
      "command": "npx",
      "args": ["-y", "github:codech/chathome-skills-mcp"]
    }
  }
}
```

### Claude Code

```bash
claude mcp add chathome-skills -- npx -y github:codech/chathome-skills-mcp
```

### Cursor

Add to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global):

```json
{
  "mcpServers": {
    "chathome-skills": {
      "command": "npx",
      "args": ["-y", "github:codech/chathome-skills-mcp"]
    }
  }
}
```

### Codex CLI

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.chathome-skills]
command = "npx"
args = ["-y", "github:codech/chathome-skills-mcp"]
```

Or via CLI:

```bash
codex mcp add chathome-skills -- npx -y github:codech/chathome-skills-mcp
```

### Docker

```bash
docker build -t chathome-skills-mcp .
docker run -i --rm chathome-skills-mcp
```

### Optional Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `CHATHOME_SKILLS_BASE_URL` | `https://skill.chathome.org` | Override the upstream ChatHome Skills API base URL (e.g. for local staging). |
| `CHATHOME_SKILLS_TIMEOUT_MS` | `10000` | Upstream HTTP request timeout in milliseconds (`1000`–`60000`). |

## Local Development

```bash
git clone https://github.com/codech/chathome-skills-mcp.git
cd chathome-skills-mcp
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
```

Run the compiled server directly over stdio:

```bash
node dist/index.js
```

## Data Attribution & License

- **Source code**: licensed under the [MIT License](./LICENSE).
- **Catalog metadata**: served from [ChatHome Skills](https://skill.chathome.org/en) and attributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). All catalog listings and comparison guides are 100% free and editorially independent.
