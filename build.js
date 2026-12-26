const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const SITE_URL = process.env.SITE_URL || "https://seoagencyinlagos.com";
const DIST_DIR = path.join(__dirname, "dist");
const ASSETS_DIR = path.join(__dirname, "src", "assets");
const ROOT_STATIC_DIR = path.join(__dirname, "src", "root-static");

const IS_PRODUCTION =
  !process.env.CONTEXT || process.env.CONTEXT === "production";

let sitemapPages = [];

/* ============================
   Helpers
   ============================ */

function toArray(value) {
  if (value === null || value === undefined) {
    return [];
  }

  if (Array.isArray(value)) {
    return value;
  }

  return [value];
}

function cleanSlug(value) {
  return String(value || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/\s+/g, "-")
    .toLowerCase();
}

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

function toIsoDateTime(value) {
  if (!value) {
    return new Date().toISOString();
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }

  return date.toISOString();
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

function isPostData(data) {
  if (!data) {
    return false;
  }

  if (data.type === "post") {
    return true;
  }

  if (data.slug) {
    return true;
  }

  if (data.layout === "post.njk") {
    return true;
  }

  if (toArray(data.tags).includes("post")) {
    return true;
  }

  return false;
}

function getPostSlug(data) {
  const explicitSlug = cleanSlug(data.slug);

  if (explicitSlug) {
    return explicitSlug;
  }

  const pageSlug = cleanSlug(
    data.page?.fileSlug ||
    data.fileSlug ||
    ""
  );

  if (pageSlug && (data.layout === "post.njk" || data.type === "post")) {
    return pageSlug;
  }

  return "";
}

function getPostPermalink(data) {
  if (data.permalink) {
    return data.permalink;
  }

  const slug = getPostSlug(data);

  if (slug) {
    return `/${slug}/`;
  }

  return false;
}

function ensurePostTags(data) {
  const tags = toArray(data.tags);

  if (!tags.includes("post")) {
    tags.push("post");
  }

  return tags;
}

function getCategory(data) {
  return (
    data.category ||
    (data.categories && data.categories[0]) ||
    ""
  );
}

/* ============================
   Sitemap + robots.txt
   ============================ */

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

/* ============================
   Eleventy config
   ============================ */

module.exports = function (eleventyConfig) {
  eleventyConfig.addGlobalData("site", {
    url: SITE_URL,
    name: "Sail Ranker",
    description:
      "Sail Ranker is a results-driven SEO agency in Lagos helping businesses rank higher on Google and turn search traffic into calls, enquiries and sales.",
  });

  /*
    Copy:

    src/assets/

    to:

    dist/assets/
  */
  if (fs.existsSync(ASSETS_DIR)) {
    eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  }

  /*
    Optional root static files.

    If you want files like:

    /logo.png
    /favicon-32x32.png
    /apple-touch-icon.png
    /site.webmanifest

    put them inside:

    src/root-static/

    They will be copied to the root of dist/.
  */
  if (fs.existsSync(ROOT_STATIC_DIR)) {
    eleventyConfig.addPassthroughCopy({ "src/root-static": "." });
  }

  /*
    Auto-generate required post data from simple Markdown front matter.

    Minimum Markdown front matter:

    title
    description
    date
    category
    tags
    slug

    The build adds:

    layout
    permalink
    canonical
    bodyClass
    ogType
    author
    post tag
  */
  eleventyConfig.addGlobalData("eleventyComputed", {
    layout: (data) => {
      if (data.layout) {
        return data.layout;
      }

      if (isPostData(data)) {
        return "post.njk";
      }

      return data.layout;
    },

    permalink: (data) => {
      const permalink = getPostPermalink(data);

      if (permalink) {
        return permalink;
      }

      /*
        Only publish files with:

        - explicit permalink
        - slug
        - type: post
        - layout: post.njk

        This prevents random core files inside src/ from becoming public pages.
      */
      return false;
    },

    canonical: (data) => {
      if (data.canonical) {
        return data.canonical;
      }

      const permalink = getPostPermalink(data);

      if (permalink) {
        return `${SITE_URL}${permalink}`;
      }

      return data.canonical;
    },

    tags: (data) => {
      if (isPostData(data)) {
        return ensurePostTags(data);
      }

      return data.tags;
    },

    bodyClass: (data) => {
      if (data.bodyClass) {
        return data.bodyClass;
      }

      if (isPostData(data)) {
        return "bp-page";
      }

      return data.bodyClass;
    },

    ogType: (data) => {
      if (data.ogType) {
        return data.ogType;
      }

      if (isPostData(data)) {
        return "article";
      }

      return data.ogType;
    },

    author: (data) => {
      if (data.author) {
        return data.author;
      }

      if (isPostData(data)) {
        return "Sail Ranker Editorial";
      }

      return data.author;
    },

    category: (data) => {
      return data.category || (data.categories && data.categories[0]) || "";
    },
  });

  /*
    Posts collection.

    Powered by automatic "post" tag.
  */
  eleventyConfig.addCollection("posts", function (collectionApi) {
    return collectionApi
      .getFilteredByTag("post")
      .filter((item) => item.url && !isTrue(item.data?.draft))
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  });

  /*
    Sitemap collection.

    Uses final Eleventy URLs, so custom permalinks and generated slugs both work.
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

  /* ============================
     Filters
     ============================ */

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

  eleventyConfig.addFilter("isoDate", (value) => toIsoDate(value));

  eleventyConfig.addFilter("isoDateTime", (value) => toIsoDateTime(value));

  eleventyConfig.addFilter("absoluteUrl", (value) => {
    if (!value) {
      return SITE_URL;
    }

    if (String(value).startsWith("http")) {
      return value;
    }

    return `${SITE_URL}${value}`;
  });

  eleventyConfig.addFilter("limit", (arr, limit) => {
    if (!Array.isArray(arr)) {
      return [];
    }

    return arr.slice(0, Number(limit));
  });

  eleventyConfig.addFilter("excludePage", (arr, currentPage) => {
    if (!Array.isArray(arr)) {
      return [];
    }

    return arr.filter((item) => item.url !== currentPage.url);
  });

  /*
    Automatic related posts.

    Usage in post.njk:

    {% set relatedPosts = collections.posts | relatedPosts(page, 4) %}
  */
  eleventyConfig.addFilter("relatedPosts", (allPosts, currentPage, limit = 4) => {
    if (!Array.isArray(allPosts) || !currentPage) {
      return [];
    }

    const currentUrl = currentPage.url;
    const category = getCategory(currentPage.data || {});

    const pool = allPosts.filter((item) => item.url !== currentUrl);

    if (!category) {
      return pool.slice(0, limit);
    }

    const sameCategory = pool.filter(
      (item) => getCategory(item.data || {}) === category
    );

    if (sameCategory.length >= limit) {
      return sameCategory.slice(0, limit);
    }

    const remaining = pool.filter(
      (item) => !sameCategory.some((same) => same.url === item.url)
    );

    return sameCategory.concat(remaining).slice(0, limit);
  });

  /*
    Automatic breadcrumbs.

    Usage in post.njk:

    {% set crumbs = page.url | breadcrumbs(breadcrumbTitle or title, tags) %}

    Usage in blog.njk:

    {% set crumbs = page.url | breadcrumbs(title, tags) %}
  */
  eleventyConfig.addFilter("breadcrumbs", (url, title, tags) => {
    const crumbs = [
      {
        name: "Home",
        url: "/",
        current: false,
      },
    ];

    const tagArray = toArray(tags);
    const isPost = tagArray.includes("post");

    if (url === "/blog/") {
      crumbs.push({
        name: "Blog",
        url: "/blog/",
        current: true,
      });

      return crumbs;
    }

    if (isPost) {
      crumbs.push({
        name: "Blog",
        url: "/blog/",
        current: false,
      });
    }

    if (title) {
      crumbs.push({
        name: title,
        url: url,
        current: true,
      });
    }

    return crumbs;
  });

  /*
    Optional automatic reading time.

    Usage in post.njk:

    {% set displayReadTime = readTime or (content | readingTime) %}
  */
  eleventyConfig.addFilter("readingTime", (content) => {
    const text = String(content || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]*>/g, " ");

    const words = text
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

    const minutes = Math.max(1, Math.round(words / 200));

    return `${minutes} min read`;
  });

  /*
    Generate sitemap.xml and robots.txt after Eleventy build.
  */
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

/* ============================
   CLI runner
   ============================ */

if (require.main === module) {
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
