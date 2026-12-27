import { describe, expect, it, vi } from "vitest";

import {
  CatalogClientError,
  ChatHomeSkillsClient,
  DEFAULT_BASE_URL,
  USER_AGENT,
  normalizeBaseUrl,
  validateSlug,
} from "../src/client.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("normalizeBaseUrl", () => {
  it("defaults to skill.chathome.org and strips trailing slashes", () => {
    expect(normalizeBaseUrl()).toBe(DEFAULT_BASE_URL);
    expect(normalizeBaseUrl("https://skill.chathome.org///")).toBe("https://skill.chathome.org");
    expect(normalizeBaseUrl("http://localhost:3000/sub/")).toBe("http://localhost:3000/sub");
  });

  it("rejects invalid URLs and unsupported protocols", () => {
    expect(() => normalizeBaseUrl("not-a-url")).toThrow(CatalogClientError);
    expect(() => normalizeBaseUrl("file:///etc/passwd")).toThrow(CatalogClientError);
  });
});

describe("validateSlug", () => {
  it("accepts valid catalog slugs", () => {
    expect(validateSlug("fastmcp-a8c98037")).toBe("fastmcp-a8c98037");
    expect(validateSlug("  node_mcp.v1  ")).toBe("node_mcp.v1");
  });

  it("rejects empty strings and path traversal attempts", () => {
    for (const bad of ["", "   ", "../secret", "a/b", "a\\b", "foo?bar=1", "foo#hash", ".."]) {
      expect(() => validateSlug(bad)).toThrow(CatalogClientError);
    }
  });
});

describe("ChatHomeSkillsClient.searchCatalog", () => {
  it("maps query params, sets User-Agent, and normalizes response fields", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        total: 42,
        page: 1,
        pageSize: 5,
        totalPages: 9,
        items: [
          {
            id: "1",
            slug: "postgres-mcp-123",
            type: "mcp_server",
            name: "postgres-mcp",
            title: "Postgres MCP",
            description: "Read-only PostgreSQL schema and query server.",
            repositoryFullName: "acme/postgres-mcp",
            installMethod: "npx",
            installCommand: "npx -y @acme/postgres-mcp",
            official: true,
            probeStatus: "reachable",
            probeToolCount: 4,
            securitySeverity: "none",
            stars: 1200,
            qualityScore: 95,
            lastPushedAt: "2026-12-20T00:00:00.000Z",
          },
        ],
      }),
    );

    const client = new ChatHomeSkillsClient({
      baseUrl: "https://skill.chathome.org/",
      fetchImpl: fetchMock,
    });

    const result = await client.searchCatalog({
      q: "postgres",
      category: "databases",
      type: "mcp-server",
      liveOnly: true,
      directInstallOnly: true,
      limit: 5,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0]!;
    const parsedUrl = new URL(String(calledUrl));
    expect(parsedUrl.pathname).toBe("/api/items");
    expect(parsedUrl.searchParams.get("q")).toBe("postgres database");
    expect(parsedUrl.searchParams.get("type")).toBe("mcp_server");
    expect(parsedUrl.searchParams.get("verified")).toBe("true");
    expect(parsedUrl.searchParams.get("installReady")).toBe("true");
    expect(parsedUrl.searchParams.get("pageSize")).toBe("5");
    expect((init?.headers as Record<string, string>)["User-Agent"]).toBe(USER_AGENT);

    expect(result).toEqual({
      total: 42,
      returned: 1,
      items: [
        {
          slug: "postgres-mcp-123",
          name: "Postgres MCP",
          type: "mcp-server",
          summary: "Read-only PostgreSQL schema and query server.",
          canonicalUrl: "https://skill.chathome.org/en/items/postgres-mcp-123",
          sourceRepo: "acme/postgres-mcp",
          installMethod: "npx",
          installCommand: "npx -y @acme/postgres-mcp",
          trustTier: "official",
          probeStatus: "reachable",
          probeToolCount: 4,
          securitySeverity: "none",
          securityNote: "No automated security flags detected.",
          stars: 1200,
          qualityScore: 95,
          updatedAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    });
  });

  it("maps skill type and enforces client-side liveOnly and directInstallOnly guards", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        total: 3,
        page: 1,
        pageSize: 10,
        totalPages: 1,
        items: [
          {
            id: "1",
            slug: "good-skill",
            type: "agent_skill",
            name: "good-skill",
            description: "Direct installable and live.",
            installMethod: "skills-cli",
            installCommand: "npx skills add org/repo --skill good-skill",
            official: false,
            probeStatus: "reachable",
            securitySeverity: "medium",
            stars: 50,
            qualityScore: 80,
          },
          {
            id: "2",
            slug: "source-only",
            type: "agent_skill",
            name: "source-only",
            description: "Only git clone.",
            installMethod: "source",
            installCommand: "git clone https://github.com/org/repo.git",
            official: false,
            probeStatus: "reachable",
            securitySeverity: "none",
            stars: 10,
            qualityScore: 70,
          },
          {
            id: "3",
            slug: "unprobed-skill",
            type: "agent_skill",
            name: "unprobed-skill",
            description: "Not probed.",
            installMethod: "skills-cli",
            installCommand: "npx skills add org/repo --skill unprobed",
            official: false,
            probeStatus: null,
            securitySeverity: "none",
            stars: 10,
            qualityScore: 70,
          },
        ],
      }),
    );

    const client = new ChatHomeSkillsClient({ fetchImpl: fetchMock });
    const result = await client.searchCatalog({
      type: "skill",
      liveOnly: true,
      directInstallOnly: true,
    });

    const calledUrl = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(calledUrl.searchParams.get("type")).toBe("agent_skill");
    expect(result.returned).toBe(1);
    expect(result.items[0]?.slug).toBe("good-skill");
    expect(result.items[0]?.type).toBe("skill");
    expect(result.items[0]?.trustTier).toBe("community");
    expect(result.items[0]?.securityNote).toContain("medium severity");
  });
});

describe("ChatHomeSkillsClient.getItemDetails and error handling", () => {
  it("parses full item details and builds canonical EN and ZH URLs", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        id: "id-1",
        slug: "fastmcp-a8c98037",
        type: "mcp_server",
        name: "fastmcp",
        description: "Pythonic MCP framework.",
        sourceUrl: "https://github.com/PrefectHQ/fastmcp",
        homepageUrl: "https://gofastmcp.com",
        installMethod: "source",
        installCommand: "git clone https://github.com/PrefectHQ/fastmcp.git",
        qualityScore: 62,
        official: false,
        stars: 29123,
        license: "Apache-2.0",
        tags: ["mcp", "python"],
        securitySeverity: "none",
        securityFlags: [],
        probeStatus: null,
        probeToolCount: null,
        probedAt: null,
        lastPushedAt: "2026-12-26T04:42:47.000Z",
        repositoryFullName: "PrefectHQ/fastmcp",
        repository: {
          fullName: "PrefectHQ/fastmcp",
          url: "https://github.com/PrefectHQ/fastmcp",
          topics: ["python", "mcp-servers"],
        },
      }),
    );

    const client = new ChatHomeSkillsClient({ fetchImpl: fetchMock });
    const detail = await client.getItemDetails("fastmcp-a8c98037");

    expect(detail.canonicalUrl).toBe("https://skill.chathome.org/en/items/fastmcp-a8c98037");
    expect(detail.zhUrl).toBe("https://skill.chathome.org/zh/items/fastmcp-a8c98037");
    expect(detail.repositoryUrl).toBe("https://github.com/PrefectHQ/fastmcp");
    expect(detail.capabilities).toEqual(["mcp", "python", "mcp-servers"]);
    expect(detail.probeStatus).toBe("unprobed");
    expect(detail.license).toBe("Apache-2.0");
  });

  it("maps 404, 429, 500, timeout, and network errors cleanly", async () => {
    const notFoundClient = new ChatHomeSkillsClient({
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ error: "Not found" }, 404)),
    });
    await expect(notFoundClient.getItemDetails("missing-item")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });

    const rateLimitedClient = new ChatHomeSkillsClient({
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 429)),
    });
    await expect(rateLimitedClient.searchCatalog({ q: "test" })).rejects.toMatchObject({
      code: "RATE_LIMITED",
      status: 429,
    });

    const serverErrClient = new ChatHomeSkillsClient({
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 503)),
    });
    await expect(serverErrClient.searchCatalog({ q: "test" })).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
      status: 503,
    });

    const timeoutErr = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    const timeoutClient = new ChatHomeSkillsClient({
      timeoutMs: 2500,
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(timeoutErr),
    });
    await expect(timeoutClient.searchCatalog({ q: "test" })).rejects.toMatchObject({
      code: "TIMEOUT",
    });

    const networkClient = new ChatHomeSkillsClient({
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")),
    });
    await expect(networkClient.searchCatalog({ q: "test" })).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
  });
});
