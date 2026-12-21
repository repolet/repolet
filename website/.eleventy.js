import { syncDocs } from "./scripts/sync-docs-lib.mjs";

export default function (eleventyConfig) {
  eleventyConfig.on("eleventy.before", async () => {
    const result = await syncDocs();
    if (result.changed > 0) {
      console.log(
        `[octoforge-site] Synced ${result.count} canonical docs (${result.changed} changed).`
      );
    }
  });

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/site.webmanifest": "site.webmanifest" });
  eleventyConfig.addPassthroughCopy({ "src/robots.txt": "robots.txt" });
  eleventyConfig.addWatchTarget("../docs/");
  eleventyConfig.addWatchTarget("../plugins/");

  eleventyConfig.addCollection("docs", (collectionApi) =>
    collectionApi
      .getFilteredByGlob("src/docs/*.md")
      .sort((a, b) => (a.data.title || "").localeCompare(b.data.title || ""))
  );

  eleventyConfig.addFilter("dateLabel", (value) => {
    if (!value) return "";
    return new Intl.DateTimeFormat("en", { year: "numeric", month: "long", day: "numeric" }).format(
      new Date(value)
    );
  });
  eleventyConfig.addFilter("startsWith", (value, prefix) => String(value || "").startsWith(prefix));

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site"
    },
    templateFormats: ["md", "njk", "11ty.js", "html"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dataTemplateEngine: "njk"
  };
}
