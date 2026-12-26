const fs = require("fs-extra");
const path = require("node:path");
const nunjucks = require("nunjucks");
const matter = require("gray-matter");
const { marked } = require("marked");
const slugify = require("slugify");

const root = __dirname;
const srcDir = path.join(root, "src");
const distDir = path.join(root, "dist");

const includeDrafts =
  process.argv.includes("--drafts") ||
  process.env.BUILD_DRAFTS === "true";

const IS_PRODUCTION =
  !process.env.CONTEXT ||
  process.env.CONTEXT === "production";

const SKIP_DIRS = new Set([
  "templates",
  "includes",
  "layouts",
  "partials",
  "components",
  "data",
  "_data",
  "assets",
  "public",
  "root-static",
  "static",
  "node_modules",
  ".git"
]);

/* ============================
   Defaults
   ============================ */

const defaultSite = {
  name: "Sail Ranker",
  url: "https://seoagencyinlagos.com",
  defaultTitle:
    "SEO Agency in Lagos | Top SEO Company in Lagos, Nigeria - Sail Ranker",
  defaultDescription:
    "Sail Ranker is a results-driven SEO agency in Lagos helping businesses rank higher on Google and turn search traffic into calls, enquiries and sales.",
  blogUrl: "/blog/",
  blogBrowserTitle: "SEO Blog",
  blogDescription:
    "SEO insights, guides and updates from Sail Ranker.",
  postsPerPage: 10,
  recentPostsLimit: 6,
  relatedPostsLimit: 4,
  homePostsLimit: 4,
  stylesheet: "/assets/styles.css",
  categoryDescriptions: {}
};

const defaultMenu = {
  primary: [
    { text: "Why SEO", label: "Why SEO", url: "/#outcomes" },
    { text: "Process", label: "Process", url: "/#process" },
    { text: "Pricing", label: "Pricing", url: "/#pricing" },
    { text: "SEO Services", label: "SEO Services", url: "/seo-company-in-nigeria/" },
    { text: "SEO Blog", label: "SEO Blog", url: "/blog/" },
    { text: "FAQ", label: "FAQ", url: "/#faq" }
  ]
};

const defaultFooter = {
  tagline:
    "We get Lagos business websites to the top of Google, turning searches into calls, visits and sales.",
  services: [
    { text: "Keyword Research", url: "/#services" },
    { text: "On-Page & Content", url: "/#services" },
    { text: "Link Building", url: "/#services" },
    { text: "Technical SEO", url: "/#services" }
  ],
  company: [
    { text: "Who We Are", url: "/#who-we-are" },
    { text: "Why Us", url: "/#why-us" },
    { text: "SEO Process", url: "/#process" },
    { text: "Pricing", url: "/#pricing" },
    { text: "Industries", url: "/#industries" },
    { text: "SEO Blog", url: "/blog/" },
    { text: "FAQ", url: "/#faq" },
    { text: "Locations", url: "/#locations" }
  ],
  office: {
    address: "Alexander Avenue, Victoria Island, Lagos 101241",
    email: "hello@seoagencyinlagos.com",
    hours: "MON TO FRI · 08:00 TO 18:00 WAT"
  },
  copyright: "Sail Ranker · All rights reserved"
};

/* ============================
   Data loading
   ============================ */

function readJsonIfExists(candidates, fallback) {
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        return fs.readJsonSync(filePath);
      } catch (error) {
        throw new Error(`Failed to read JSON file: ${filePath}\n${error.message}`);
      }
    }
  }

  return fallback;
}

const site = {
  ...defaultSite,
  ...readJsonIfExists(
    [
      path.join(srcDir, "data", "site.json"),
      path.join(srcDir, "_data", "site.json"),
      path.join(srcDir, "site.json")
    ],
    {}
  )
};

const menu = readJsonIfExists(
  [
    path.join(srcDir, "data", "menu.json"),
    path.join(srcDir, "_data", "menu.json"),
    path.join(srcDir, "menu.json")
  ],
  defaultMenu
);

const footer = readJsonIfExists(
  [
    path.join(srcDir, "data", "footer.json"),
    path.join(srcDir, "_data", "footer.json"),
    path.join(srcDir, "footer.json")
  ],
  defaultFooter
);

site.url = String(
  process.env.SITE_URL ||
  site.url ||
  "https://seoagencyinlagos.com"
).replace(/\/$/, "");

site.blogUrl = withTrailingSlash(site.blogUrl || "/blog/");

const POSTS_PER_PAGE = Number(site.postsPerPage) || 10;
const RECENT_POSTS_LIMIT = Number(site.recentPostsLimit) || 6;
const RELATED_POSTS_LIMIT = Number(site.relatedPostsLimit) || 4;
const HOME_POSTS_LIMIT = Number(site.homePostsLimit) || 4;

/* ============================
   Helpers
   ============================ */

function withTrailingSlash(value) {
  const url = String(value || "/");
  return url.endsWith("/") ? url : `${url}/`;
}

function withoutTrailingSlash(value) {
  const url = String(value || "/");
  if (url === "/") return "";
  return url.replace(/\/+$/, "");
}

function cleanUrl(value) {
  if (value === false) return false;

  let url = String(value || "/").trim();

  if (!url.startsWith("/")) {
    url = `/${url}`;
  }

  return url;
}

function slugifyText(value) {
  return slugify(String(value || ""), {
    lower: true,
    strict: true
  });
}

function isTrue(value) {
  return value === true || value === "true";
}

function isFalse(value) {
  return value === false || value === "false";
}

function hasLayout(value) {
  return Boolean(value) && value !== false && value !== "false";
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function outputFromUrl(url) {
  const clean = withoutTrailingSlash(cleanUrl(url));

  if (!clean) {
    return "index.html";
  }

  if (clean.endsWith(".html")) {
    return clean.replace(/^\/+/, "");
  }

  return `${clean}/index.html`;
}

function urlFromOutput(outputRel) {
  const normalized = String(outputRel).replace(/\\/g, "/");

  if (normalized === "index.html") {
    return "/";
  }

  if (normalized === "404.html") {
    return "/404.html";
  }

  if (normalized.endsWith("/index.html")) {
    return `/${normalized.slice(0, -"/index.html".length)}/`;
  }

  return `/${normalized}`;
}

function outputFromPageFile(rel) {
  const normalized = rel.replace(/\\/g, "/");
  const parts = normalized.split("/");
  const file = parts.pop();
  const name = file.replace(/\.njk$/, "");

  if (name === "404") {
    return "404.html";
  }

  if (name === "index") {
    return parts.length ? `${parts.join("/")}/index.html` : "index.html";
  }

  return parts.length
    ? `${parts.join("/")}/${name}/index.html`
    : `${name}/index.html`;
}

function deriveSection(url) {
  const clean = withoutTrailingSlash(url);

  if (!clean) return "home";
  if (clean.startsWith("blog")) return "blog";
  if (clean.startsWith("category")) return "blog";

  return clean.split("/")[0] || "page";
}

function toArray(value) {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value;
  return [value];
}

function getCategory(data) {
  return (
    data.category ||
    (data.categories && data.categories[0]) ||
    ""
  );
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-NG", {
    year: "numeric",
    month: "long",
    day: "numeric"
  }).format(date);
}

function toIsoDate(value) {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().split("T")[0];
  }

  return date.toISOString().split("T")[0];
}

function createReadTime(content) {
  const text = String(content || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ");

  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const minutes = Math.max(1, Math.ceil(words / 200));

  return `${minutes} min read`;
}

function createExcerpt(content, fallback = "") {
  const text = String(content || "").replace(/<!--[\s\S]*?-->/g, "");
  const blocks = text.split(/\r?\n\r?\n/);

  const firstBlock = blocks.find((block) => {
    const clean = block.trim();

    return (
      clean &&
      !clean.startsWith("#") &&
      !clean.startsWith("![") &&
      !clean.startsWith("<")
    );
  });

  if (!firstBlock) {
    return String(fallback || "").trim();
  }

  const cleanExcerpt = firstBlock
    .replace(/!?\[.*?\]\(.*?\)/g, "")
    .replace(/[#>*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleanExcerpt.length > 160) {
    return `${cleanExcerpt.slice(0, 157).trimEnd()}...`;
  }

  return cleanExcerpt;
}

/* ============================
   File walking
   ============================ */

function walkNjk(dir, base = srcDir, files = []) {
  if (!fs.existsSync(dir)) return files;

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const rel = path.relative(base, fullPath).split(path.sep).join("/");

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walkNjk(fullPath, base, files);
      continue;
    }

    if (entry.name.endsWith(".njk")) {
      files.push(fullPath);
    }
  }

  return files;
}

function walkFiles(dir, extensions, base = dir, files = []) {
  if (!fs.existsSync(dir)) return files;

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walkFiles(fullPath, extensions, base, files);
      continue;
    }

    if (extensions.some((ext) => entry.name.toLowerCase().endsWith(ext))) {
      files.push(fullPath);
    }
  }

  return files;
}

function findPostsDir() {
  const candidates = [
    path.join(srcDir, "posts"),
    path.join(srcDir, "blog", "posts"),
    path.join(srcDir, "content", "posts"),
    path.join(srcDir, "_posts")
  ];

  return candidates.find((dir) => fs.existsSync(dir)) || null;
}

/* ============================
   Nunjucks setup
   ============================ */

const templateDirs = [
  srcDir,
  path.join(srcDir, "templates"),
  path.join(srcDir, "includes"),
  path.join(srcDir, "layouts"),
  path.join(srcDir, "partials")
].filter((dir) => fs.existsSync(dir));

if (!templateDirs.length) {
  throw new Error("No template directories found. Expected src/, src/templates/, src/includes/, src/layouts/ or src/partials/.");
}

const env = nunjucks.configure(templateDirs, {
  autoescape: false,
  trimBlocks: true,
  lstripBlocks: true,
  noCache: true
});

function templateExists(name) {
  return templateDirs.some((dir) =>
    fs.existsSync(path.join(dir, name))
  );
}

function firstExistingTemplate(names) {
  for (const name of names) {
    if (templateExists(name)) {
      return name;
    }
  }

  return null;
}

function layoutCandidates(layout) {
  if (!hasLayout(layout)) return [];

  const raw = String(layout).replace(/^\/+/, "");
  const base = path.basename(raw);

  return Array.from(
    new Set([
      raw,
      base,
      `templates/${base}`,
      `includes/${base}`,
      `layouts/${base}`,
      `partials/${base}`,
      `templates/${raw}`,
      `includes/${raw}`,
      `layouts/${raw}`,
      `partials/${raw}`
    ])
  );
}

function renderTemplate(names, data) {
  const list = Array.isArray(names) ? names : [names];
  const name = firstExistingTemplate(list);

  if (!name) {
    throw new Error(`Template not found: ${list.join(", ")}`);
  }

  return env.render(name, data);
}

function renderStringSafe(source, data, label) {
  try {
    return env.renderString(source, data);
  } catch (error) {
    error.message = `Nunjucks error in ${label}: ${error.message}`;
    throw error;
  }
}

function renderParsedTemplate(parsed, data, label) {
  const body = parsed.content || "";
  const frontMatter = parsed.data || {};

  const hasExtends = /\{%\s*extends\b/.test(body);
  const isFullHtml = /<!doctype\s+html|<html\b/i.test(body);

  if (
    hasLayout(frontMatter.layout) &&
    !hasExtends &&
    !isFullHtml
  ) {
    const inner = renderStringSafe(body, data, label);

    return renderTemplate(
      layoutCandidates(frontMatter.layout),
      {
        ...data,
        content: inner
      }
    );
  }

  return renderStringSafe(body, data, label);
}

/* ============================
   Filters
   ============================ */

env.addFilter("date", (value, options) => {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-NG", options || {
    year: "numeric",
    month: "long",
    day: "numeric"
  }).format(date);
});

env.addFilter("readableDate", (value) => {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
});

env.addFilter("monthYear", (value) => {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString("en-US", {
      month: "long",
      year: "numeric"
    });
  }

  return date.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric"
  });
});

env.addFilter("isoDate", (value) => toIsoDate(value));

env.addFilter("absoluteUrl", (value) => {
  if (!value) return site.url;

  const url = String(value);

  if (url.startsWith("http")) return url;

  return `${site.url}${url.startsWith("/") ? url : `/${url}`}`;
});

env.addFilter("limit", (arr, limit) => {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, Number(limit));
});

env.addFilter("excludePage", (arr, currentPage) => {
  if (!Array.isArray(arr)) return [];

  const currentUrl =
    currentPage?.url ||
    currentPage?.page?.url ||
    "";

  return arr.filter((item) => item.url !== currentUrl);
});

env.addFilter("relatedPosts", (allPosts, currentPage, limit = 4) => {
  if (!Array.isArray(allPosts) || !currentPage) return [];

  const currentUrl =
    currentPage.url ||
    currentPage.page?.url ||
    "";

  const currentData =
    currentPage.data ||
    currentPage.post ||
    currentPage ||
    {};

  const category = getCategory(currentData);
  const currentTags = toArray(currentData.tags).map((tag) =>
    String(tag).toLowerCase()
  );

  const pool = allPosts.filter((item) => item.url !== currentUrl);

  if (!category && !currentTags.length) {
    return pool.slice(0, Number(limit));
  }

  const sameCategory = category
    ? pool.filter((item) => getCategory(item) === category)
    : [];

  const sameTags = pool.filter((item) => {
    if (sameCategory.includes(item)) return false;

    const itemTags = toArray(item.tags).map((tag) =>
      String(tag).toLowerCase()
    );

    return itemTags.some((tag) => currentTags.includes(tag));
  });

  const remaining = pool.filter((item) => {
    return (
      !sameCategory.includes(item) &&
      !sameTags.includes(item)
    );
  });

  return sameCategory
    .concat(sameTags)
    .concat(remaining)
    .slice(0, Number(limit));
});

env.addFilter("breadcrumbs", (url, title, tags) => {
  const crumbs = [
    {
      name: "Home",
      url: "/",
      current: false
    }
  ];

  const tagArray = toArray(tags);
  const isPost = tagArray.includes("post") || tagArray.includes("blog");

  const clean = withoutTrailingSlash(url || "");

  if (clean === "blog") {
    crumbs.push({
      name: "Blog",
      url: "/blog/",
      current: true
    });

    return crumbs;
  }

  if (isPost || clean.startsWith("blog/")) {
    crumbs.push({
      name: "Blog",
      url: "/blog/",
      current: false
    });
  }

  if (title) {
    crumbs.push({
      name: title,
      url: url,
      current: true
    });
  }

  return crumbs;
});

env.addFilter("readingTime", (content) => createReadTime(content));

env.addFilter("slugify", (value) => slugifyText(value));

env.addFilter("reverse", (value) => {
  if (!Array.isArray(value)) return value;
  return value.slice().reverse();
});

env.addFilter("where", (arr, key, value) => {
  if (!Array.isArray(arr)) return [];

  return arr.filter((item) => {
    const itemValue = key
      .split(".")
      .reduce((acc, part) => (acc == null ? undefined : acc[part]), item);

    return itemValue === value;
  });
});

/* ============================
   Posts
   ============================ */

function loadPosts() {
  const postsDir = findPostsDir();

  if (!postsDir) {
    console.warn("No posts directory found. Skipping blog posts.");
    return [];
  }

  const files = walkFiles(postsDir, [".md"], postsDir);

  if (!files.length) {
    console.warn("No .md files found in posts directory.");
    return [];
  }

  const collected = [];

  for (const file of files) {
    try {
      const raw = fs.readFileSync(file, "utf-8");
      const parsed = matter(raw);
      const data = parsed.data || {};

      if (isTrue(data.draft) && !includeDrafts) {
        continue;
      }

      const baseName = path.basename(file, ".md");
      const cleanedBaseName = baseName.replace(/^\d{4}-\d{2}-\d{2}-/, "");

      const slug =
        slugifyText(data.slug || cleanedBaseName) ||
        slugifyText(cleanedBaseName) ||
        "post";

      const dateValue = data.date ? new Date(data.date) : fs.statSync(file).mtime;
      const date = Number.isNaN(dateValue.getTime()) ? new Date() : dateValue;

      const modifiedValue = data.dateModified
        ? new Date(data.dateModified)
        : date;

      const modified = Number.isNaN(modifiedValue.getTime())
        ? date
        : modifiedValue;

      const rawCategories = Array.isArray(data.categories)
        ? data.categories
        : data.category
          ? [data.category]
          : [];

      const categories = rawCategories
        .map((item) => String(item).trim())
        .filter(Boolean);

      const primaryCategory = categories.length ? categories[0] : "Article";

      const primaryCategorySlug = primaryCategory
        ? slugifyText(primaryCategory)
        : "";

      const tags = Array.isArray(data.tags)
        ? data.tags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean)
        : [];

      const html = marked.parse(parsed.content || "");

      const excerpt = data.excerpt
        ? String(data.excerpt).trim()
        : createExcerpt(parsed.content, data.description);

      const description = data.description
        ? String(data.description).trim()
        : excerpt;

      const readTime = data.readTime
        ? String(data.readTime).trim()
        : createReadTime(parsed.content);

      const url = data.permalink
        ? cleanUrl(data.permalink)
        : `/blog/${slug}/`;

      const outputRel = outputFromUrl(url);

      collected.push({
        ...data,
        title: String(data.title || cleanedBaseName),
        description,
        excerpt,
        slug,
        url,
        outputRel,
        date,
        modified,
        dateISO: date.toISOString(),
        modifiedISO: modified.toISOString(),
        dateFormatted: formatDate(date),
        categories,
        category: primaryCategory,
        categorySlug: primaryCategorySlug,
        categoryUrl: primaryCategorySlug
          ? `/category/${primaryCategorySlug}/`
          : "#",
        tags,
        html,
        content: html,
        readTime,
        inputPath: path.relative(srcDir, file).split(path.sep).join("/")
      });
    } catch (error) {
      console.error(`Error processing post file: ${file}`);
      throw error;
    }
  }

  return collected.sort((a, b) => b.date - a.date);
}

function buildCategories(allPosts) {
  const map = new Map();

  for (const post of allPosts) {
    for (const categoryName of post.categories) {
      const slug = slugifyText(categoryName);

      if (!slug) continue;

      if (!map.has(slug)) {
        map.set(slug, {
          name: categoryName,
          slug,
          url: `/category/${slug}/`,
          posts: []
        });
      }

      map.get(slug).posts.push(post);
    }
  }

  return Array.from(map.values())
    .map((category) => ({
      ...category,
      count: category.posts.length,
      description:
        (site.categoryDescriptions && site.categoryDescriptions[category.name]) ||
        `Articles and guides about ${category.name}.`
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function getRelatedPosts(currentPost, allPosts, limit) {
  const otherPosts = allPosts.filter((post) => post.slug !== currentPost.slug);

  const sameCategory = otherPosts.filter((post) =>
    post.categories.some((category) => currentPost.categories.includes(category))
  );

  const sameTags = otherPosts.filter((post) => {
    if (sameCategory.includes(post)) return false;

    return post.tags.some((tag) => currentPost.tags.includes(tag));
  });

  const latestPosts = otherPosts.filter((post) => {
    return (
      !sameCategory.includes(post) &&
      !sameTags.includes(post)
    );
  });

  return [...sameCategory, ...sameTags, ...latestPosts].slice(0, limit);
}

function paginate(items, perPage) {
  if (!items.length) return [[]];

  const pages = [];

  for (let i = 0; i < items.length; i += perPage) {
    pages.push(items.slice(i, i + perPage));
  }

  return pages;
}

function buildPagination(currentPage, totalPages, baseUrl, itemsForPage) {
  const normalizedBase = withTrailingSlash(baseUrl);

  const urlForPage = (pageNumber) => {
    if (pageNumber === 1) return normalizedBase;
    return `${normalizedBase}page/${pageNumber}/`;
  };

  return {
    page: currentPage,
    perPage: POSTS_PER_PAGE,
    totalPages,
    baseUrl: normalizedBase,
    prevUrl: currentPage > 1 ? urlForPage(currentPage - 1) : null,
    nextUrl: currentPage < totalPages ? urlForPage(currentPage + 1) : null,
    items: itemsForPage || [],
    pages: Array.from({ length: totalPages }, (_, index) => {
      const pageNumber = index + 1;

      return {
        number: pageNumber,
        url: urlForPage(pageNumber),
        current: pageNumber === currentPage
      };
    })
  };
}

/* ============================
   Fallback templates
   ============================ */

function fallbackShell(title, description, bodyHtml, bodyClass = "") {
  return `<!DOCTYPE html>
<html lang="en-NG">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="stylesheet" href="${escapeHtml(site.stylesheet || "/assets/styles.css")}" />
</head>
<body class="${escapeHtml(bodyClass)}">
${bodyHtml}
<script src="/assets/main.js" defer></script>
</body>
</html>`;
}

function renderFallbackPost(data) {
  const post = data.post;

  const body = `
<main class="bp-shell">
  <article class="bp-article">
    <h1 class="bp-title">${escapeHtml(post.title)}</h1>
    <div class="bp-meta">
      <span>${escapeHtml(post.dateFormatted)}</span>
      <span class="bp-meta-dot"></span>
      <span>${escapeHtml(post.readTime)}</span>
    </div>
    <div class="bp-body">
      ${post.html}
    </div>
  </article>
</main>
`.trim();

  return fallbackShell(
    `${post.title} - ${site.name}`,
    post.description,
    body,
    "bp-page"
  );
}

function renderFallbackBlogList(data) {
  const items = (data.posts || [])
    .map((post) => {
      return `
<article class="bp-post-item">
  <div class="bp-post-top">
    <a class="bp-post-cat" href="${escapeHtml(post.categoryUrl)}">${escapeHtml(post.category)}</a>
    <div class="bp-post-meta">
      <span>${escapeHtml(post.dateFormatted)}</span>
      <span class="bp-meta-dot"></span>
      <span>${escapeHtml(post.readTime)}</span>
    </div>
  </div>

  <h2 class="bp-post-title">
    <a href="${escapeHtml(post.url)}">${escapeHtml(post.title)}</a>
  </h2>

  <p class="bp-post-excerpt">${escapeHtml(post.excerpt)}</p>

  <div class="bp-post-footer">
    <span class="bp-post-author">${escapeHtml(post.author || "Sail Ranker Editorial")}</span>
    <a class="bp-read-more" href="${escapeHtml(post.url)}">
      Read article
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
        <path d="M5 12h14M13 6l6 6-6 6"/>
      </svg>
    </a>
  </div>
</article>
`.trim();
    })
    .join("\n");

  const body = `
<main class="bp-shell">
  <header class="bp-list-header">
    <p class="bp-list-kicker">Sail Ranker Insights</p>
    <h1 class="bp-list-title">${escapeHtml(site.blogBrowserTitle || "SEO Blog")}</h1>
    <p class="bp-list-dek">${escapeHtml(site.blogDescription || site.defaultDescription)}</p>
  </header>

  <div class="bp-post-list">
    ${items || "<p>No blog posts found yet.</p>"}
  </div>
</main>
`.trim();

  return fallbackShell(
    `${site.blogBrowserTitle || "SEO Blog"} - ${site.name}`,
    site.blogDescription || site.defaultDescription,
    body,
    "bp-page"
  );
}

/* ============================
   Sitemap
   ============================ */

const sitemapMap = new Map();

function addSitemapUrl(url, options = {}) {
  if (!IS_PRODUCTION) return;
  if (!url) return;
  if (url === "/404.html") return;

  if (isTrue(options.noindex) || isTrue(options.draft)) return;

  const normalizedUrl = url.startsWith("/") ? url : `/${url}`;
  const loc = `${site.url}${normalizedUrl}`;

  if (sitemapMap.has(loc)) return;

  sitemapMap.set(loc, {
    loc,
    lastmod: options.lastmod
      ? toIsoDate(options.lastmod)
      : new Date().toISOString().split("T")[0],
    changefreq: options.changefreq || "monthly",
    priority: options.priority || "0.7"
  });
}

function writeSitemapAndRobots() {
  fs.ensureDirSync(distDir);

  const robotsTxt = IS_PRODUCTION
    ? `User-agent: *
Allow: /

Sitemap: ${site.url}/sitemap.xml
`
    : `User-agent: *
Disallow: /
`;

  fs.writeFileSync(path.join(distDir, "robots.txt"), robotsTxt);

  if (!IS_PRODUCTION) {
    console.log("Built: robots.txt (non-production, sitemap skipped)");
    return;
  }

  const entries = Array.from(sitemapMap.values()).sort((a, b) =>
    a.loc.localeCompare(b.loc)
  );

  const xmlEntries = entries
    .map(
      (entry) => `  <url>
    <loc>${escapeHtml(entry.loc)}</loc>
    <lastmod>${escapeHtml(entry.lastmod)}</lastmod>
    <changefreq>${escapeHtml(entry.changefreq)}</changefreq>
    <priority>${escapeHtml(entry.priority)}</priority>
  </url>`
    )
    .join("\n");

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlEntries}
</urlset>
`;

  fs.writeFileSync(path.join(distDir, "sitemap.xml"), sitemapXml);

  console.log(`Built: sitemap.xml (${entries.length} URLs)`);
  console.log("Built: robots.txt");
}

/* ============================
   Copy static files
   ============================ */

function copyIfExists(from, to, label) {
  if (!fs.existsSync(from)) return;

  fs.copySync(from, to);
  console.log(`Copied: ${label}`);
}

function copyStatic() {
  copyIfExists(
    path.join(srcDir, "public"),
    distDir,
    "src/public → dist"
  );

  copyIfExists(
    path.join(srcDir, "assets"),
    path.join(distDir, "assets"),
    "src/assets → dist/assets"
  );

  copyIfExists(
    path.join(srcDir, "root-static"),
    distDir,
    "src/root-static → dist"
  );

  copyIfExists(
    path.join(srcDir, "static"),
    distDir,
    "src/static → dist"
  );
}

/* ============================
   Main build
   ============================ */

function build() {
  fs.emptyDirSync(distDir);

  copyStatic();

  const posts = loadPosts();
  const categories = buildCategories(posts);
  const recentPosts = posts.slice(0, RECENT_POSTS_LIMIT);

  env.addGlobal("site", site);
  env.addGlobal("menu", menu);
  env.addGlobal("footer", footer);
  env.addGlobal("collections", { posts });

  console.log(`Posts found: ${posts.length}`);
  console.log(`Categories generated: ${categories.length}`);

  /* ----------------------------
     Collect .njk pages
     ---------------------------- */

  const pageFiles = walkNjk(srcDir);
  const pageMap = new Map();

  for (const file of pageFiles) {
    const raw = fs.readFileSync(file, "utf-8");
    const parsed = matter(raw);
    const data = parsed.data || {};

    if (isTrue(data.draft) && !includeDrafts) {
      continue;
    }

    if (data.permalink === false) {
      continue;
    }

    const rel = path.relative(srcDir, file).split(path.sep).join("/");

    const outputRel = data.permalink
      ? outputFromUrl(cleanUrl(data.permalink))
      : outputFromPageFile(rel);

    if (!outputRel) {
      continue;
    }

    if (pageMap.has(outputRel)) {
      console.warn(`Duplicate output skipped: ${rel} → ${outputRel}`);
      continue;
    }

    pageMap.set(outputRel, {
      file,
      rel,
      data,
      content: parsed.content,
      outputRel,
      url: urlFromOutput(outputRel)
    });
  }

  /* ----------------------------
     Render .njk pages
     ---------------------------- */

  for (const [outputRel, entry] of pageMap) {
    try {
      const front = entry.data || {};

      const title = front.title || site.defaultTitle;
      const description = front.description || site.defaultDescription;

      const page = {
        url: entry.url,
        title,
        description,
        ogType: front.ogType || "website",
        section: front.section || deriveSection(entry.url),
        inputPath: entry.rel,
        outputPath: outputRel,
        fileSlug: path.basename(entry.rel).replace(/\.njk$/, ""),
        permalink: entry.url,
        ...(front.page || {})
      };

      const data = {
        site,
        menu,
        footer,
        ...front,
        page,
        collections: { posts },
        posts,
        allPosts: posts,
        recentPosts,
        categories,
        latestPosts: posts.slice(0, HOME_POSTS_LIMIT),
        pagination:
          entry.url === site.blogUrl
            ? buildPagination(
                1,
                Math.max(1, Math.ceil(posts.length / POSTS_PER_PAGE)),
                site.blogUrl,
                posts
              )
            : undefined
      };

      const html = renderParsedTemplate(entry, data, entry.rel);

      fs.outputFileSync(path.join(distDir, outputRel), html);

      addSitemapUrl(entry.url, {
        lastmod: front.lastmod || front.date,
        priority:
          entry.url === "/"
            ? "1.0"
            : entry.url === site.blogUrl
              ? "0.9"
              : "0.7",
        changefreq:
          entry.url === "/" || entry.url === site.blogUrl
            ? "weekly"
            : "monthly",
        noindex: front.noindex,
        draft: front.draft
      });

      console.log(`Built: ${outputRel}`);
    } catch (error) {
      console.error(`Failed to render page: ${entry.rel}`);
      throw error;
    }
  }

  /* ----------------------------
     Blog listing pages
     ---------------------------- */

  const blogOutput = outputFromUrl(site.blogUrl);
  const blogTemplate = firstExistingTemplate(layoutCandidates("blog.njk"));

  if (!pageMap.has(blogOutput)) {
    if (blogTemplate) {
      const blogPages = paginate(posts, POSTS_PER_PAGE);

      blogPages.forEach((pagePosts, index) => {
        const pageNumber = index + 1;

        const outputRel =
          pageNumber === 1
            ? blogOutput
            : `blog/page/${pageNumber}/index.html`;

        const url = urlFromOutput(outputRel);

        const pagination = buildPagination(
          pageNumber,
          blogPages.length,
          site.blogUrl,
          pagePosts
        );

        const title =
          pageNumber === 1
            ? `${site.blogBrowserTitle || "SEO Blog"} - ${site.name}`
            : `${site.blogBrowserTitle || "SEO Blog"} - Page ${pageNumber} - ${site.name}`;

        const data = {
          site,
          menu,
          footer,
          page: {
            title,
            description: site.blogDescription || site.defaultDescription,
            url,
            section: "blog",
            ogType: "website"
          },
          posts: pagePosts,
          allPosts: posts,
          categories,
          recentPosts,
          pagination,
          collections: { posts }
        };

        const html = renderTemplate(blogTemplate, data);

        fs.outputFileSync(path.join(distDir, outputRel), html);

        if (pageNumber === 1) {
          addSitemapUrl(url, {
            priority: "0.9",
            changefreq: "weekly"
          });
        }

        console.log(`Built: ${outputRel}`);
      });
    } else {
      const data = {
        site,
        menu,
        footer,
        page: {
          title: `${site.blogBrowserTitle || "SEO Blog"} - ${site.name}`,
          description: site.blogDescription || site.defaultDescription,
          url: site.blogUrl,
          section: "blog",
          ogType: "website"
        },
        posts,
        allPosts: posts,
        categories,
        recentPosts,
        collections: { posts }
      };

      const html = renderFallbackBlogList(data);

      fs.outputFileSync(path.join(distDir, blogOutput), html);

      addSitemapUrl(site.blogUrl, {
        priority: "0.9",
        changefreq: "weekly"
      });

      console.log(`Built: ${blogOutput} (fallback)`);
    }
  }

  /* ----------------------------
     Category pages
     ---------------------------- */

  const categoryTemplate = firstExistingTemplate(
    layoutCandidates("category.njk")
  );

  if (categoryTemplate && categories.length) {
    for (const category of categories) {
      const categoryPages = paginate(category.posts, POSTS_PER_PAGE);

      categoryPages.forEach((pagePosts, index) => {
        const pageNumber = index + 1;

        const outputRel =
          pageNumber === 1
            ? outputFromUrl(category.url)
            : outputFromUrl(`${category.url}page/${pageNumber}/`);

        if (pageMap.has(outputRel)) {
          return;
        }

        const url = urlFromOutput(outputRel);

        const pagination = buildPagination(
          pageNumber,
          categoryPages.length,
          category.url,
          pagePosts
        );

        const data = {
          site,
          menu,
          footer,
          page: {
            title:
              pageNumber === 1
                ? `${category.name} Articles - ${site.name}`
                : `${category.name} Articles - Page ${pageNumber} - ${site.name}`,
            description: category.description,
            url,
            section: "blog",
            ogType: "website"
          },
          category,
          posts: pagePosts,
          allPosts: posts,
          categories,
          recentPosts,
          pagination,
          collections: { posts }
        };

        const html = renderTemplate(categoryTemplate, data);

        fs.outputFileSync(path.join(distDir, outputRel), html);

        if (pageNumber === 1) {
          addSitemapUrl(url, {
            priority: "0.7",
            changefreq: "monthly"
          });
        }

        console.log(`Built: ${outputRel}`);
      });
    }
  }

  /* ----------------------------
     Individual posts
     ---------------------------- */

  const postTemplate = firstExistingTemplate(layoutCandidates("post.njk"));

  for (const post of posts) {
    try {
      const relatedPosts = getRelatedPosts(
        post,
        posts,
        RELATED_POSTS_LIMIT
      );

      const page = {
        title: `${post.title} - ${site.name}`,
        description: post.description,
        url: post.url,
        section: "blog",
        ogType: "article",
        inputPath: post.inputPath,
        outputPath: post.outputRel,
        fileSlug: post.slug,
        permalink: post.url,
        category: post.category,
        categories: post.categories,
        tags: post.tags
      };

      const data = {
        site,
        menu,
        footer,
        post,
        ...post,
        content: post.html,
        page,
        categories,
        recentPosts,
        relatedPosts,
        collections: { posts }
      };

      const html = postTemplate
        ? renderTemplate(postTemplate, data)
        : renderFallbackPost(data);

      fs.outputFileSync(path.join(distDir, post.outputRel), html);

      addSitemapUrl(post.url, {
        lastmod: post.modifiedISO || post.dateISO,
        priority: "0.8",
        changefreq: "monthly",
        noindex: post.noindex,
        draft: post.draft
      });

      console.log(`Built: ${post.outputRel}`);
    } catch (error) {
      console.error(`Failed to render post: ${post.inputPath}`);
      throw error;
    }
  }

  writeSitemapAndRobots();

  console.log("Build complete.");
}

try {
  build();
} catch (error) {
  console.error(error);
  process.exit(1);
}
