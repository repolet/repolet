import docs from "../_data/docs.js";

export default {
  layout: "layouts/doc.njk",
  eleventyComputed: {
    title: (data) =>
      docs.find((item) => item.slug === data.page.fileSlug)?.title || data.title || "Documentation",
    description: (data) =>
      docs.find((item) => item.slug === data.page.fileSlug)?.description ||
      data.description ||
      "OctoForge documentation.",
    category: (data) =>
      docs.find((item) => item.slug === data.page.fileSlug)?.category || "Documentation",
    permalink: (data) =>
      data.page.fileSlug === "index" ? "docs/index.html" : `docs/${data.page.fileSlug}/index.html`
  }
};
