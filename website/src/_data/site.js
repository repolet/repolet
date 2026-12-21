export default {
  name: "OctoForge",
  shortName: "Forge",
  description: "Build GitHub Apps and automate the work around your code.",
  tagline: "The open-source toolkit for GitHub automation.",
  version: "1.2.0",
  pathPrefix: process.env.SITE_PATH_PREFIX || "/",
  status: "Release candidate",
  url: process.env.SITE_URL || "",
  repoUrl: process.env.OCTOFORGE_REPO_URL || "",
  npmUrl: "https://www.npmjs.com/search?q=%40octoforge",
  githubDocsUrl: "https://docs.github.com/en/apps",
  node: "24+",
  copyrightYear: new Date().getFullYear()
};
