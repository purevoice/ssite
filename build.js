const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const SITE_URL = "https://seoagencyinlagos.com";
const SRC_DIR = path.join(__dirname, "src");
const DIST_DIR = path.join(__dirname, "dist");

/**
 * Parse very simple front matter.
 * This is only used for sitemap generation, not for rendering.
 */
function parseFrontmatter(raw) {
  const normalized = String(raw || "").replace(/^\uFEFF/, "");

  if (!normalized.startsWith("---")) {
    return {};
  }

  const endIndex = normalized.indexOf("\n---", 3);

  if (endIndex === -1) {
    return {};
  }

  const block = normalized.slice(3, endIndex).trim();
  const data = {};

  for (const line of block.split("\n")) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);

    if (!match) {
      continue;
    }

    const key = match[1].trim();
    let value = match[2].trim();

    // Remove surrounding quotes if present
    value = value.replace(/^["']|["']$/g, "");

    data[key] = value;
  }

  return data;
}

function getDateValue(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

function getLastModifiedDate(frontmatter, sourcePath, htmlPath) {
  const candidate = frontmatter.lastmod || frontmatter.date;
  const date = getDateValue(candidate);

  if (date) {
    return date.toISOString().split("T")[0];
  }

  const statPath = sourcePath && fs.existsSync(sourcePath)
    ? sourcePath
    : htmlPath;

  try {
    return fs.statSync(statPath).mtime.toISOString().split("T")[0];
  } catch {
    return new Date().toISOString().split("T")[0];
  }
}

function findSourceFile(urlPath) {
  if (urlPath === "/") {
    return path.join(SRC_DIR, "index.njk");
  }

  const slug = urlPath.replace(/^\/+|\/+$/g, "");

  const candidates = [
    `${slug}.md`,
    `${slug}.njk`,
    `${slug}.html`,
    path.join(slug, "index.md"),
    path.join(slug, "index.njk"),
    path.join(slug, "index.html"),
  ];

  for (const candidate of candidates) {
    const filePath = path.join(SRC_DIR, candidate);

    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }

  return null;
}

function shouldIncludeInSitemap(frontmatter) {
  if (frontmatter.sitemap === false || frontmatter.sitemap === "false") {
    return false;
  }

  if (frontmatter.noindex === true || frontmatter.noindex === "true") {
    return false;
  }

  return true;
}

function walkForIndexHtmlFiles(dir) {
  let results = [];

  if (!fs.existsSync(dir)) {
    return results;
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      results = results.concat(walkForIndexHtmlFiles(fullPath));
    } else if (entry.isFile() && entry.name === "index.html") {
      results.push(fullPath);
    }
  }

  return results;
}

function generateSitemapAndRobots() {
  if (!fs.existsSync(DIST_DIR)) {
    return;
  }

  const htmlFiles = walkForIndexHtmlFiles(DIST_DIR).sort();
  const urls = [];

  for (const htmlPath of htmlFiles) {
    const relDir = path.relative(DIST_DIR, path.dirname(htmlPath));

    // Skip assets folders if any index.html appears there
    if (relDir.startsWith("assets")) {
      continue;
    }

    const urlPath = relDir
      ? `/${relDir.split(path.sep).join("/")}/`
      : "/";

    const sourcePath = findSourceFile(urlPath);

    let frontmatter = {};

    if (sourcePath) {
      try {
        const raw = fs.readFileSync(sourcePath, "utf8");
        frontmatter = parseFrontmatter(raw);
      } catch {
        frontmatter = {};
      }
    }

    if (!shouldIncludeInSitemap(frontmatter)) {
      continue;
    }

    const lastmod = getLastModifiedDate(frontmatter, sourcePath, htmlPath);

    let changefreq = "monthly";
    let priority = "0.7";

    if (urlPath === "/") {
      changefreq = "weekly";
      priority = "1.0";
    } else if (urlPath === "/blog/") {
      changefreq = "weekly";
      priority = "0.8";
    }

    urls.push({
      loc: `${SITE_URL}${urlPath}`,
      lastmod,
      changefreq,
      priority,
    });
  }

  urls.sort((a, b) => a.loc.localeCompare(b.loc));

  const sitemapEntries = urls
    .map(
      (item) => `  <url>
    <loc>${item.loc}</loc>
    <lastmod>${item.lastmod}</lastmod>
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
  </url>`
    )
    .join("\n");

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`;

  const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`;

  fs.writeFileSync(path.join(DIST_DIR, "sitemap.xml"), sitemapXml);
  fs.writeFileSync(path.join(DIST_DIR, "robots.txt"), robotsTxt);
}

/**
 * Eleventy config
 */
module.exports = function (eleventyConfig) {
  // Global site data used by templates for canonical URLs, meta tags, etc.
  eleventyConfig.addGlobalData("site", {
    url: SITE_URL,
    name: "Sail Ranker",
    description:
      "Sail Ranker is a results-driven SEO agency in Lagos helping businesses rank higher on Google and turn search traffic into calls, enquiries and sales.",
  });

  // Copy assets folder if it exists.
  // Since input is src/, this copies src/assets/ to dist/assets/
  if (fs.existsSync(path.join(SRC_DIR, "assets"))) {
    eleventyConfig.addPassthroughCopy("assets");
  }

  // Posts collection
  eleventyConfig.addCollection("posts", function (collectionApi) {
    return collectionApi
      .getFilteredByTag("post")
      .filter((item) => !item.data.draft)
      .sort((a, b) => b.date - a.date);
  });

  // Date filter: Nov 2, 2026
  eleventyConfig.addFilter("readableDate", (value) => {
    const date = getDateValue(value) || new Date();

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  });

  // Month/year filter: November 2026
  eleventyConfig.addFilter("monthYear", (value) => {
    const date = getDateValue(value) || new Date();

    return date.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  });

  // Absolute URL filter
  eleventyConfig.addFilter("absoluteUrl", (value) => {
    if (!value) {
      return SITE_URL;
    }

    if (String(value).startsWith("http")) {
      return value;
    }

    return `${SITE_URL}${value}`;
  });

  // Limit filter
  eleventyConfig.addFilter("limit", (arr, limit) => {
    if (!Array.isArray(arr)) {
      return [];
    }

    return arr.slice(0, Number(limit));
  });

  // Generate sitemap.xml and robots.txt after build
  eleventyConfig.on("eleventy.after", async () => {
    try {
      generateSitemapAndRobots();
    } catch (error) {
      console.error("Failed to generate sitemap/robots:", error);
    }
  });

  return {
    dir: {
      input: "src",
      output: "dist",
      includes: "templates",
    },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
};

/**
 * Allow:
 * node build.js
 * node build.js --serve
 */
if (require.main === module) {
  const command = process.platform === "win32" ? "npx.cmd" : "npx";

  const args = [
    "--no-install",
    "@11ty/eleventy",
    "--config=build.js",
    ...process.argv.slice(2),
  ];

  const result = spawnSync(command, args, {
    stdio: "inherit",
  });

  process.exit(result.status === null ? 1 : result.status);
}