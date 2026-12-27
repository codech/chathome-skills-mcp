import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import {
  CAPABILITY_QUERY_MAP,
  CatalogClientError,
  ChatHomeSkillsClient,
  SERVER_VERSION,
  validateSlug,
} from "./client.js";
import { listBestGuides } from "./guides.js";

const SUPPORTED_CATEGORIES = Object.keys(CAPABILITY_QUERY_MAP).join(", ");

export const searchCatalogInputShape = {
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .describe("Free-text search query (e.g. 'postgres', 'playwright', 'github')."),
  category: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(`Capability or category slug (e.g. ${SUPPORTED_CATEGORIES}).`),
  type: z
    .enum(["mcp-server", "skill"])
    .optional()
    .describe("Filter by item type: 'mcp-server' or 'skill'."),
  liveOnly: z
    .boolean()
    .optional()
    .describe("When true, return only entries verified reachable by live endpoint probes."),
  directInstallOnly: z
    .boolean()
    .optional()
    .describe("When true, return only entries with a direct executable install command."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(25)
    .default(10)
    .optional()
    .describe("Maximum number of results to return (integer 1-25, default 10)."),
};

export const searchCatalogSchema = z.object(searchCatalogInputShape);

export const getItemDetailsInputShape = {
  slug: z
    .string()
    .trim()
    .min(1, "slug must be non-empty")
    .max(200)
    .refine(
      (value) => !value.includes("..") && !value.includes("/") && !value.includes("\\") && /^[a-z0-9][a-z0-9._-]*$/i.test(value),
      "slug contains invalid characters",
    )
    .describe("Catalog item slug returned by search_catalog (e.g. 'fastmcp-a8c98037')."),
};

export const getItemDetailsSchema = z.object(getItemDetailsInputShape);

export const listBestGuidesInputShape = {
  category: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("Optional filter by category slug or type (e.g. 'databases', 'security', 'mcp-server', 'skill')."),
};

export const listBestGuidesSchema = z.object(listBestGuidesInputShape);

function okResult(payload: Record<string, unknown>): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
  };
}

function errorResult(error: unknown): CallToolResult {
  if (error instanceof CatalogClientError) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              error: error.code,
              message: error.message,
              ...(error.status !== undefined ? { status: error.status } : {}),
            },
            null,
            2,
          ),
        },
      ],
    };
  }
  if (error instanceof z.ZodError) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              error: "INVALID_INPUT",
              message: error.issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`).join("; "),
            },
            null,
            2,
          ),
        },
      ],
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            error: "INTERNAL_ERROR",
            message,
          },
          null,
          2,
        ),
      },
    ],
  };
}

export async function handleSearchCatalog(
  client: ChatHomeSkillsClient,
  rawArgs: unknown,
): Promise<CallToolResult> {
  try {
    const args = searchCatalogSchema.parse(rawArgs ?? {});
    const result = await client.searchCatalog({
      q: args.q,
      category: args.category,
      type: args.type,
      liveOnly: args.liveOnly,
      directInstallOnly: args.directInstallOnly,
      limit: args.limit ?? 10,
    });
    return okResult(result as unknown as Record<string, unknown>);
  } catch (error) {
    return errorResult(error);
  }
}

export async function handleGetItemDetails(
  client: ChatHomeSkillsClient,
  rawArgs: unknown,
): Promise<CallToolResult> {
  try {
    const args = getItemDetailsSchema.parse(rawArgs ?? {});
    const slug = validateSlug(args.slug);
    const result = await client.getItemDetails(slug);
    return okResult(result as unknown as Record<string, unknown>);
  } catch (error) {
    return errorResult(error);
  }
}

export function handleListBestGuides(
  client: ChatHomeSkillsClient,
  rawArgs: unknown,
): CallToolResult {
  try {
    const args = listBestGuidesSchema.parse(rawArgs ?? {});
    const result = listBestGuides(client.baseUrl, args.category);
    return okResult(result as unknown as Record<string, unknown>);
  } catch (error) {
    return errorResult(error);
  }
}

export function createServer(client: ChatHomeSkillsClient = new ChatHomeSkillsClient()): McpServer {
  const server = new McpServer({
    name: "chathome-skills-mcp",
    version: SERVER_VERSION,
  });

  server.registerTool(
    "search_catalog",
    {
      title: "Search ChatHome Skills Catalog",
      description:
        "Search the public ChatHome Skills catalog (skill.chathome.org) for open-source MCP servers and agent skills with live liveness probes, install readiness, quality scores, and security signals.",
      inputSchema: searchCatalogInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args) => handleSearchCatalog(client, args),
  );

  server.registerTool(
    "get_item_details",
    {
      title: "Get Catalog Item Details",
      description:
        "Fetch full metadata, install command, repository provenance, liveness probe status, and automated security scan findings for a single MCP server or agent skill by slug.",
      inputSchema: getItemDetailsInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args) => handleGetItemDetails(client, args),
  );

  server.registerTool(
    "list_best_guides",
    {
      title: "List Comparison Guides",
      description:
        "List the 8 free, editorially independent Top 5 comparison guides on ChatHome Skills (coding skills, databases, browser automation, GitHub/Git, search, filesystem, productivity, and security/DevOps).",
      inputSchema: listBestGuidesInputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => handleListBestGuides(client, args),
  );

  return server;
}
