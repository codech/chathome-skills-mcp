import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it, vi } from "vitest";

import { ChatHomeSkillsClient } from "../src/client.js";
import {
  createServer,
  handleGetItemDetails,
  handleListBestGuides,
  handleSearchCatalog,
} from "../src/tools.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("tool handlers validation and error formatting", () => {
  const dummyClient = new ChatHomeSkillsClient({
    fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ total: 0, page: 1, pageSize: 10, totalPages: 0, items: [] }),
    ),
  });

  it("rejects invalid search_catalog parameters", async () => {
    const badLimitHigh = await handleSearchCatalog(dummyClient, { limit: 26 });
    expect(badLimitHigh.isError).toBe(true);

    const badLimitZero = await handleSearchCatalog(dummyClient, { limit: 0 });
    expect(badLimitZero.isError).toBe(true);

    const badLimitFloat = await handleSearchCatalog(dummyClient, { limit: 2.5 });
    expect(badLimitFloat.isError).toBe(true);

    const badType = await handleSearchCatalog(dummyClient, { type: "invalid-type" });
    expect(badType.isError).toBe(true);
  });

  it("rejects empty or path-traversal slugs in get_item_details", async () => {
    for (const slug of ["", "   ", "../items", "foo/bar", "foo\\bar", "bad?x=1"]) {
      const result = await handleGetItemDetails(dummyClient, { slug });
      expect(result.isError).toBe(true);
      const text = (result.content[0] as { type: "text"; text: string }).text;
      expect(JSON.parse(text).error).toBe("INVALID_INPUT");
    }
  });

  it("returns all 8 free comparison guides and supports category filtering", () => {
    const all = handleListBestGuides(dummyClient, {});
    expect(all.isError).toBeUndefined();
    const parsedAll = JSON.parse((all.content[0] as { type: "text"; text: string }).text);
    expect(parsedAll.total).toBe(8);
    expect(parsedAll.indexUrl).toBe("https://skill.chathome.org/en/best");
    expect(parsedAll.guides[0].canonicalUrl).toBe(
      "https://skill.chathome.org/en/best/best-coding-agent-skills",
    );

    const dbOnly = handleListBestGuides(dummyClient, { category: "databases" });
    const parsedDb = JSON.parse((dbOnly.content[0] as { type: "text"; text: string }).text);
    expect(parsedDb.total).toBe(1);
    expect(parsedDb.guides[0].slug).toBe("best-database-mcp-servers");
    expect(parsedDb.guides[0].parentCategoryUrl).toBe(
      "https://skill.chathome.org/en/category/databases",
    );

    const skillsOnly = handleListBestGuides(dummyClient, { category: "skill" });
    const parsedSkills = JSON.parse((skillsOnly.content[0] as { type: "text"; text: string }).text);
    expect(parsedSkills.total).toBe(6);

    const none = handleListBestGuides(dummyClient, { category: "nonexistent-xyz" });
    const parsedNone = JSON.parse((none.content[0] as { type: "text"; text: string }).text);
    expect(parsedNone.total).toBe(0);
  });
});

describe("MCP server protocol integration (InMemoryTransport)", () => {
  it("lists all 3 tools and serves tool calls end-to-end", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/items") {
        return jsonResponse({
          total: 1,
          page: 1,
          pageSize: 10,
          totalPages: 1,
          items: [
            {
              id: "1",
              slug: "fastmcp-a8c98037",
              type: "mcp_server",
              name: "fastmcp",
              description: "Fast MCP framework",
              repositoryFullName: "PrefectHQ/fastmcp",
              installMethod: "source",
              installCommand: "git clone https://github.com/PrefectHQ/fastmcp.git",
              official: false,
              probeStatus: null,
              securitySeverity: "none",
              stars: 29123,
              qualityScore: 62,
            },
          ],
        });
      }
      if (url.pathname === "/api/items/fastmcp-a8c98037") {
        return jsonResponse({
          id: "1",
          slug: "fastmcp-a8c98037",
          type: "mcp_server",
          name: "fastmcp",
          description: "Fast MCP framework",
          repositoryFullName: "PrefectHQ/fastmcp",
          installMethod: "source",
          installCommand: "git clone https://github.com/PrefectHQ/fastmcp.git",
          official: false,
          probeStatus: null,
          securitySeverity: "none",
          securityFlags: [],
          tags: ["mcp", "python"],
          stars: 29123,
          qualityScore: 62,
          license: "Apache-2.0",
        });
      }
      return jsonResponse({ error: "Not found" }, 404);
    });

    const server = createServer(new ChatHomeSkillsClient({ fetchImpl: fetchMock }));
    const mcpClient = new Client({ name: "test-client", version: "0.0.1" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      mcpClient.connect(clientTransport),
    ]);

    try {
      const { tools } = await mcpClient.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        "get_item_details",
        "list_best_guides",
        "search_catalog",
      ]);

      const searchRes = await mcpClient.callTool({
        name: "search_catalog",
        arguments: { q: "fastmcp", limit: 3 },
      });
      expect(searchRes.isError).toBeFalsy();
      const searchPayload = JSON.parse(
        ((searchRes.content as Array<{ type: string; text: string }>)[0]!).text,
      );
      expect(searchPayload.returned).toBe(1);
      expect(searchPayload.items[0].slug).toBe("fastmcp-a8c98037");

      const detailRes = await mcpClient.callTool({
        name: "get_item_details",
        arguments: { slug: "fastmcp-a8c98037" },
      });
      expect(detailRes.isError).toBeFalsy();
      const detailPayload = JSON.parse(
        ((detailRes.content as Array<{ type: string; text: string }>)[0]!).text,
      );
      expect(detailPayload.license).toBe("Apache-2.0");

      const guidesRes = await mcpClient.callTool({
        name: "list_best_guides",
        arguments: {},
      });
      expect(guidesRes.isError).toBeFalsy();
      const guidesPayload = JSON.parse(
        ((guidesRes.content as Array<{ type: string; text: string }>)[0]!).text,
      );
      expect(guidesPayload.total).toBe(8);
    } finally {
      await Promise.all([mcpClient.close(), server.close()]);
    }
  });
});
