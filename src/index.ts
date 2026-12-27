#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { ChatHomeSkillsClient, DEFAULT_TIMEOUT_MS } from "./client.js";
import { createServer } from "./tools.js";

function parseTimeoutMs(raw?: string): number {
  if (!raw?.trim()) return DEFAULT_TIMEOUT_MS;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1_000 || parsed > 60_000) {
    return DEFAULT_TIMEOUT_MS;
  }
  return parsed;
}

async function main(): Promise<void> {
  const client = new ChatHomeSkillsClient({
    baseUrl: process.env.CHATHOME_SKILLS_BASE_URL,
    timeoutMs: parseTimeoutMs(process.env.CHATHOME_SKILLS_TIMEOUT_MS),
  });

  const server = createServer(client);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`[chathome-skills-mcp] fatal error: ${message}\n`);
  process.exit(1);
});
