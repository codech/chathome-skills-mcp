export const DEFAULT_BASE_URL = "https://skill.chathome.org";
export const DEFAULT_TIMEOUT_MS = 10_000;
export const SERVER_VERSION = "0.1.0";
export const USER_AGENT = `chathome-skills-mcp/${SERVER_VERSION}`;

export const CAPABILITY_QUERY_MAP: Readonly<Record<string, string>> = {
  databases: "database",
  "browser-automation": "browser",
  files: "file",
  search: "search",
  "api-integration": "api",
  cloud: "cloud",
  security: "security",
  automation: "automation",
  testing: "testing",
  "design-tools": "figma",
  "claude-code": "claude-code",
  codex: "codex",
};

const VALID_SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,199}$/i;

export class CatalogClientError extends Error {
  readonly code: "INVALID_INPUT" | "NOT_FOUND" | "RATE_LIMITED" | "TIMEOUT" | "UPSTREAM_ERROR" | "NETWORK_ERROR";
  readonly status?: number;

  constructor(
    code: CatalogClientError["code"],
    message: string,
    status?: number,
  ) {
    super(message);
    this.name = "CatalogClientError";
    this.code = code;
    this.status = status;
  }
}

export interface ApiCatalogCard {
  id: string;
  slug: string;
  type: "mcp_server" | "agent_skill";
  name: string;
  title?: string | null;
  description: string;
  sourceLabel?: string;
  sourceId?: string;
  sourceUrl?: string;
  homepageUrl?: string | null;
  installCommand?: string | null;
  installMethod?: string | null;
  qualityScore: number;
  official: boolean;
  archived?: boolean;
  stars: number;
  lastPushedAt?: string | null;
  lastSeenAt?: string | null;
  firstSeenAt?: string | null;
  repositoryFullName?: string | null;
  license?: string | null;
  tags?: string[];
  securitySeverity?: string | null;
  probeStatus?: string | null;
  probeToolCount?: number | null;
  probedAt?: string | null;
}

export interface ApiCatalogPage {
  items: ApiCatalogCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiCatalogDetail extends ApiCatalogCard {
  securityFlags?: unknown[];
  repository?: {
    fullName?: string;
    url?: string;
    description?: string | null;
    topics?: string[];
    defaultBranch?: string | null;
  } | null;
}

export type ToolItemType = "mcp-server" | "skill";

export interface SearchCatalogParams {
  q?: string;
  category?: string;
  type?: ToolItemType;
  liveOnly?: boolean;
  directInstallOnly?: boolean;
  limit?: number;
}

export interface SearchCatalogItem {
  slug: string;
  name: string;
  type: ToolItemType;
  summary: string;
  canonicalUrl: string;
  sourceRepo: string | null;
  installMethod: string | null;
  installCommand: string | null;
  trustTier: "official" | "community";
  probeStatus: string;
  probeToolCount: number | null;
  securitySeverity: string;
  securityNote: string;
  stars: number;
  qualityScore: number;
  updatedAt: string | null;
}

export interface SearchCatalogResult {
  total: number;
  returned: number;
  items: SearchCatalogItem[];
}

export interface ItemDetailsResult {
  slug: string;
  name: string;
  type: ToolItemType;
  description: string;
  canonicalUrl: string;
  zhUrl: string;
  repositoryUrl: string | null;
  homepageUrl: string | null;
  installMethod: string | null;
  installCommand: string | null;
  capabilities: string[];
  tags: string[];
  license: string | null;
  stars: number;
  qualityScore: number;
  trustTier: "official" | "community";
  probeStatus: string;
  probeToolCount: number | null;
  probeCheckedAt: string | null;
  securitySeverity: string;
  securityFindings: unknown[];
  updatedAt: string | null;
}

export interface CatalogClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function normalizeBaseUrl(raw?: string): string {
  const candidate = (raw ?? DEFAULT_BASE_URL).trim();
  if (!candidate) {
    return DEFAULT_BASE_URL;
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new CatalogClientError(
      "INVALID_INPUT",
      `Invalid CHATHOME_SKILLS_BASE_URL: "${candidate}"`,
    );
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new CatalogClientError(
      "INVALID_INPUT",
      `Unsupported URL protocol in CHATHOME_SKILLS_BASE_URL: "${parsed.protocol}"`,
    );
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

export function validateSlug(raw: string): string {
  const slug = raw.trim();
  if (!slug) {
    throw new CatalogClientError("INVALID_INPUT", "Item slug must be a non-empty string.");
  }
  if (
    slug.includes("..") ||
    slug.includes("/") ||
    slug.includes("\\") ||
    !VALID_SLUG_RE.test(slug)
  ) {
    throw new CatalogClientError(
      "INVALID_INPUT",
      `Invalid item slug "${raw}". Expected lowercase letters, numbers, dots, underscores, or hyphens.`,
    );
  }
  return slug;
}

function mapItemType(apiType: "mcp_server" | "agent_skill"): ToolItemType {
  return apiType === "agent_skill" ? "skill" : "mcp-server";
}

function formatSecurityNote(severity?: string | null): string {
  const normalized = (severity ?? "none").toLowerCase();
  if (normalized === "none" || normalized === "clean") {
    return "No automated security flags detected.";
  }
  return `Automated scan reported ${normalized} severity findings; review upstream source before running.`;
}

function hasDirectInstall(item: ApiCatalogCard): boolean {
  const cmd = item.installCommand?.trim();
  const method = item.installMethod?.trim().toLowerCase();
  return Boolean(cmd && method && method !== "source");
}

function buildSearchQuery(q?: string, category?: string): string | undefined {
  const trimmedQ = q?.trim();
  const trimmedCategory = category?.trim().toLowerCase();
  const categoryTerm = trimmedCategory
    ? (CAPABILITY_QUERY_MAP[trimmedCategory] ?? trimmedCategory)
    : undefined;

  if (trimmedQ && categoryTerm) {
    if (trimmedQ.toLowerCase().includes(categoryTerm.toLowerCase())) {
      return trimmedQ;
    }
    return `${trimmedQ} ${categoryTerm}`;
  }
  return trimmedQ || categoryTerm || undefined;
}

export class ChatHomeSkillsClient {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: CatalogClientOptions = {}) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async requestJson<T>(pathAndQuery: string, notFoundLabel?: string): Promise<T> {
    const url = `${this.baseUrl}${pathAndQuery}`;
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": USER_AGENT,
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError")
      ) {
        throw new CatalogClientError(
          "TIMEOUT",
          `Request to ChatHome Skills API timed out after ${this.timeoutMs}ms.`,
        );
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new CatalogClientError(
        "NETWORK_ERROR",
        `Failed to reach ChatHome Skills API: ${detail}`,
      );
    }

    if (response.status === 404) {
      throw new CatalogClientError(
        "NOT_FOUND",
        notFoundLabel ?? "Requested resource was not found in ChatHome Skills catalog.",
        404,
      );
    }

    if (response.status === 429) {
      throw new CatalogClientError(
        "RATE_LIMITED",
        "ChatHome Skills API rate limit exceeded (HTTP 429). Please retry shortly.",
        429,
      );
    }

    if (!response.ok) {
      throw new CatalogClientError(
        "UPSTREAM_ERROR",
        `ChatHome Skills API returned HTTP ${response.status}.`,
        response.status,
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new CatalogClientError(
        "UPSTREAM_ERROR",
        "ChatHome Skills API returned invalid JSON.",
        response.status,
      );
    }
  }

  async searchCatalog(params: SearchCatalogParams = {}): Promise<SearchCatalogResult> {
    const limit = params.limit ?? 10;
    const query = new URLSearchParams();
    query.set("locale", "en");
    query.set("page", "1");
    query.set("pageSize", String(limit));

    const combinedQuery = buildSearchQuery(params.q, params.category);
    if (combinedQuery) {
      query.set("q", combinedQuery);
    }
    if (params.type === "mcp-server") {
      query.set("type", "mcp_server");
    } else if (params.type === "skill") {
      query.set("type", "agent_skill");
    }
    if (params.liveOnly) {
      query.set("verified", "true");
    }
    if (params.directInstallOnly) {
      query.set("installReady", "true");
    }

    const page = await this.requestJson<ApiCatalogPage>(`/api/items?${query.toString()}`);
    const rawItems = Array.isArray(page.items) ? page.items : [];

    // Defense-in-depth client-side guard matching API filters
    const filtered = rawItems.filter((item) => {
      if (params.liveOnly && item.probeStatus !== "reachable") {
        return false;
      }
      if (params.directInstallOnly && !hasDirectInstall(item)) {
        return false;
      }
      return true;
    });

    const sliced = filtered.slice(0, limit);

    return {
      total: typeof page.total === "number" ? page.total : sliced.length,
      returned: sliced.length,
      items: sliced.map((item) => {
        const severity = item.securitySeverity ?? "none";
        return {
          slug: item.slug,
          name: item.title?.trim() || item.name,
          type: mapItemType(item.type),
          summary: item.description,
          canonicalUrl: `${this.baseUrl}/en/items/${encodeURIComponent(item.slug)}`,
          sourceRepo: item.repositoryFullName ?? null,
          installMethod: item.installMethod ?? null,
          installCommand: item.installCommand ?? null,
          trustTier: item.official ? "official" : "community",
          probeStatus: item.probeStatus ?? "unprobed",
          probeToolCount: item.probeToolCount ?? null,
          securitySeverity: severity,
          securityNote: formatSecurityNote(severity),
          stars: item.stars ?? 0,
          qualityScore: item.qualityScore ?? 0,
          updatedAt: item.lastPushedAt ?? item.lastSeenAt ?? null,
        };
      }),
    };
  }

  async getItemDetails(rawSlug: string): Promise<ItemDetailsResult> {
    const slug = validateSlug(rawSlug);
    const item = await this.requestJson<ApiCatalogDetail>(
      `/api/items/${encodeURIComponent(slug)}?locale=en`,
      `Catalog item not found: "${slug}".`,
    );

    const tags = Array.isArray(item.tags) ? item.tags : [];
    const topics = Array.isArray(item.repository?.topics) ? item.repository.topics : [];
    const capabilities = Array.from(new Set([...tags, ...topics]));
    const repositoryUrl =
      item.repository?.url ??
      (item.repositoryFullName ? `https://github.com/${item.repositoryFullName}` : item.sourceUrl ?? null);

    return {
      slug: item.slug,
      name: item.title?.trim() || item.name,
      type: mapItemType(item.type),
      description: item.description,
      canonicalUrl: `${this.baseUrl}/en/items/${encodeURIComponent(item.slug)}`,
      zhUrl: `${this.baseUrl}/zh/items/${encodeURIComponent(item.slug)}`,
      repositoryUrl,
      homepageUrl: item.homepageUrl ?? null,
      installMethod: item.installMethod ?? null,
      installCommand: item.installCommand ?? null,
      capabilities,
      tags,
      license: item.license ?? null,
      stars: item.stars ?? 0,
      qualityScore: item.qualityScore ?? 0,
      trustTier: item.official ? "official" : "community",
      probeStatus: item.probeStatus ?? "unprobed",
      probeToolCount: item.probeToolCount ?? null,
      probeCheckedAt: item.probedAt ?? null,
      securitySeverity: item.securitySeverity ?? "none",
      securityFindings: Array.isArray(item.securityFlags) ? item.securityFlags : [],
      updatedAt: item.lastPushedAt ?? item.lastSeenAt ?? null,
    };
  }
}
