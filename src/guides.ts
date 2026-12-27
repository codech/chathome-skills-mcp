export type GuideCategoryType = "mcp_server" | "agent_skill" | "mixed";

export interface BestGuideDefinition {
  slug: string;
  title: string;
  description: string;
  categoryType: GuideCategoryType;
  categorySlug: string;
  updatedAt: string;
}

export interface BestGuideEntry extends BestGuideDefinition {
  parentCategoryUrl: string;
  canonicalUrl: string;
  zhUrl: string;
  indexUrl: string;
}

const RAW_BEST_GUIDES: readonly BestGuideDefinition[] = [
  {
    slug: "best-coding-agent-skills",
    title: "Best Open-Source Coding Agent Skills Compared (2026)",
    description:
      "Compare the top 5 open-source coding agent skills for Codex and Claude Code using live GitHub stars, quality scores, install readiness, and maintenance freshness.",
    categoryType: "agent_skill",
    categorySlug: "agent_skill",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
  {
    slug: "best-database-mcp-servers",
    title: "Best Database MCP Servers Compared (Postgres, SQL & Analytics)",
    description:
      "Compare the top 5 open-source database MCP servers by quality score, GitHub stars, install readiness, security signals, and recent maintenance.",
    categoryType: "mcp_server",
    categorySlug: "databases",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
  {
    slug: "best-browser-automation-mcp",
    title: "Best Browser Automation MCP Servers & Playwright Skills (2026)",
    description:
      "Side-by-side comparison of top open-source browser automation MCP servers and Playwright skills with live stars, quality scores, and install commands.",
    categoryType: "mixed",
    categorySlug: "browser-automation",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
  {
    slug: "best-github-git-mcp-servers",
    title: "Best GitHub & Git Workflow MCP Servers and Skills (2026)",
    description:
      "Compare the top 5 open-source GitHub and Git MCP servers and skills for PR reviews, CI debugging, and repository automation with live catalog metrics.",
    categoryType: "mixed",
    categorySlug: "api-integration",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
  {
    slug: "best-search-research-mcp",
    title: "Best Search & Research MCP Servers Compared (2026)",
    description:
      "Compare the top 5 open-source search, retrieval, and deep-research MCP servers and skills using live GitHub stars, quality scores, and freshness signals.",
    categoryType: "mixed",
    categorySlug: "search",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
  {
    slug: "best-filesystem-local-mcp",
    title: "Best Local Filesystem MCP Servers Compared (2026)",
    description:
      "Compare the top 5 open-source local filesystem MCP servers by directory sandboxing, performance, quality score, stars, and install method.",
    categoryType: "mcp_server",
    categorySlug: "files",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
  {
    slug: "best-productivity-notes-mcp",
    title: "Best Productivity, Notion & Docs MCP Servers and Skills (2026)",
    description:
      "Compare the top 5 open-source Notion, documentation, and productivity MCP servers and skills with live stars, quality scores, and setup details.",
    categoryType: "mixed",
    categorySlug: "automation",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
  {
    slug: "best-security-devops-mcp",
    title: "Best Security & DevOps MCP Servers and Skills Compared (2026)",
    description:
      "Compare the top 5 open-source security auditing, threat modeling, and DevOps MCP servers and skills with live stars, quality scores, and freshness data.",
    categoryType: "mixed",
    categorySlug: "security",
    updatedAt: "2026-12-27T00:00:00.000Z",
  },
] as const;

export function listBestGuides(
  baseUrl: string,
  category?: string,
): {
  total: number;
  indexUrl: string;
  zhIndexUrl: string;
  guides: BestGuideEntry[];
} {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const indexUrl = `${normalizedBase}/en/best`;
  const zhIndexUrl = `${normalizedBase}/zh/best`;

  const filterTerm = category?.trim().toLowerCase();

  const matches = RAW_BEST_GUIDES.filter((guide) => {
    if (!filterTerm) return true;
    if (filterTerm === "mcp-server" || filterTerm === "mcp_server") {
      return guide.categoryType === "mcp_server" || guide.categoryType === "mixed";
    }
    if (filterTerm === "skill" || filterTerm === "agent_skill") {
      return guide.categoryType === "agent_skill" || guide.categoryType === "mixed";
    }
    return (
      guide.categorySlug.toLowerCase() === filterTerm ||
      guide.categoryType.toLowerCase() === filterTerm ||
      guide.slug.toLowerCase().includes(filterTerm) ||
      guide.title.toLowerCase().includes(filterTerm)
    );
  });

  const guides: BestGuideEntry[] = matches.map((guide) => ({
    ...guide,
    parentCategoryUrl: `${normalizedBase}/en/category/${guide.categorySlug}`,
    canonicalUrl: `${normalizedBase}/en/best/${guide.slug}`,
    zhUrl: `${normalizedBase}/zh/best/${guide.slug}`,
    indexUrl,
  }));

  return {
    total: guides.length,
    indexUrl,
    zhIndexUrl,
    guides,
  };
}
