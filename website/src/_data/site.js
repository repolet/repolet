export default {
  name: "ProHook",
  shortName: "Forge",
  description: "Build GitHub Apps and automate the work around your code.",
  tagline: "The open-source toolkit for GitHub automation.",
  version: "1.2.0",
  pathPrefix: process.env.SITE_PATH_PREFIX || "/",
  status: "Release candidate",
  url: process.env.SITE_URL || "",
  repoUrl: process.env.PROHOOK_REPO_URL || "",
  npmUrl: "https://www.npmjs.com/search?q=%40prohook",
  githubDocsUrl: "https://docs.github.com/en/apps",
  node: "24+",
  copyrightYear: new Date().getFullYear()
};
