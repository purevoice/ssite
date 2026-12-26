const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const SITE_URL = process.env.SITE_URL || "https://seoagencyinlagos.com";
const DIST_DIR = path.join(__dirname, "dist");
const ASSETS_DIR = path.join(__dirname, "src", "assets");

const IS_PRODUCTION =
  !process.env.CONTEXT || process.env.CONTEXT === "production";

let sitemapPages = [];

function toIsoDate(value) {
  if (!value) {
    return new Date().toISOString().split("T")[0];
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().split("T")[0];
  }

  return date.toISOString().split("T")[0];
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function isTrue(value) {
  return value === true || value === "true";
}

function isFalse(value) {
  return value === false || value === "false";
}

function shouldIncludeInSitemap(item) {
  if (!item || !item.url) {
    return false;
  }

  const data = item.data || {};

  if (isTrue(data.draft)) {
    return false;
  }

  if (isFalse(data.sitemap)) {
    return false;
  }

  if (isTrue(data.noindex)) {
    return false;
  }

  const inputPath = String(item.inputPath || "").split(path.sep).join("/");

  if (inputPath.includes("/templates/")) {
    return false;
  }

  if (inputPath.includes("/assets/")) {
    return false;
  }

  return true;
}

function writeSitemapAndRobots() {
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const robotsTxt = IS_PRODUCTION
    ? `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`
    : `User-agent: *
Disallow: /
`;

  fs.writeFileSync(path.join(DIST_DIR, "robots.txt"), robotsTxt);

  if (!IS_PRODUCTION) {
    return;
  }

  const uniquePages = [];
  const seen = new Set();

  for (const page of sitemapPages) {
    const loc = String(page.loc || "").trim();

    if (!loc || seen.has(loc)) {
      continue;
    }

    seen.add(loc);

    uniquePages.push({
      loc,
      lastmod: String(page.lastmod || toIsoDate()).trim(),
      changefreq: String(page.changefreq || "monthly").trim(),
      priority: String(page.priority || "0.7").trim(),
    });
  }

  uniquePages.sort((a, b) => a.loc.localeCompare(b.loc));

  const sitemapEntries = uniquePages
    .map(
      (page) => `  <url>
    <loc>${escapeXml(page.loc)}</loc>
    <lastmod>${escapeXml(page.lastmod)}</lastmod>
    <changefreq>${escapeXml(page.changefreq)}</changefreq>
    <priority>${escapeXml(page.priority)}</priority>
  </url>`
    )
    .join("\n");

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`;

  fs.writeFileSync(path.join(DIST_DIR, "sitemap.xml"), sitemapXml);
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

  /**
   * FIX 1:
   * Explicitly copy:
   *
   * src/assets/
   *
   * to:
   *
   * dist/assets/
   *
   * This ensures:
   *
   * /assets/styles.css
   * /assets/main.js
   *
   * exist in the built site.
   */
  if (fs.existsSync(ASSETS_DIR)) {
    eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  }

  /**
   * FIX 2:
   * Only publish files that have an explicit permalink.
   *
   * This prevents accidental core files inside src/ from becoming public pages.
   *
   * Example:
   * src/notes.md
   * src/todo.md
   * src/random-file.njk
   *
   * If they do not have:
   *
   * permalink: /something/
   *
   * they will not be written into dist/.
   *
   * Your pages/posts should therefore always include a manual permalink:
   *
   * permalink: /
   * permalink: /blog/
   * permalink: /link-building-strategies/
   * permalink: /seo-company-in-nigeria/
   */
  eleventyConfig.addGlobalData("eleventyComputed", {
    permalink: (data) => {
      const value =
        data && Object.prototype.hasOwnProperty.call(data, "permalink")
          ? data.permalink
          : undefined;

      if (value === undefined || value === null || value === "") {
        return false;
      }

      return value;
    },
  });

  // Posts collection used by blog list, sidebar, related posts, etc.
  eleventyConfig.addCollection("posts", function (collectionApi) {
    return collectionApi
      .getFilteredByTag("post")
      .filter((item) => item.url && !isTrue(item.data && item.data.draft))
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  });

  /**
   * FIX 3:
   * Sitemap collection.
   *
   * This uses Eleventy's final page URLs, so your custom permalinks are respected.
   * It no longer depends on matching filename to URL.
   */
  eleventyConfig.addCollection("sitemap", function (collectionApi) {
    const pages = collectionApi
      .getAll()
      .filter(shouldIncludeInSitemap)
      .map((item) => {
        const url = item.url;
        const data = item.data || {};

        let changefreq = "monthly";
        let priority = "0.7";

        if (url === "/") {
          changefreq = "weekly";
          priority = "1.0";
        } else if (url === "/blog/") {
          changefreq = "weekly";
          priority = "0.8";
        }

        return {
          loc: `${SITE_URL}${url}`,
          lastmod: toIsoDate(data.lastmod || data.date || item.date),
          changefreq,
          priority,
        };
      });

    sitemapPages = pages;

    return pages;
  });

  // Date filter: Nov 2, 2026
  eleventyConfig.addFilter("readableDate", (value) => {
    const date = value instanceof Date ? value : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  });

  // Month/year filter: November 2026
  eleventyConfig.addFilter("monthYear", (value) => {
    const date = value instanceof Date ? value : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return new Date().toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
    }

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
  eleventyConfig.on("eleventy.after", () => {
    try {
      writeSitemapAndRobots();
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
  // Clean previous build output so stale files do not remain in dist.
  fs.rmSync(DIST_DIR, { recursive: true, force: true });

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
