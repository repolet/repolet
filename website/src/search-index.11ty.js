export default class SearchIndex {
  data() {
    return {
      permalink: "/search-index.json",
      eleventyExcludeFromCollections: true
    };
  }

  render(data) {
    const prefix = String(data.site?.pathPrefix || "/").replace(/\/?$/, "/");
    const withPrefix = (url) => `${prefix}${String(url).replace(/^\/+/, "")}`;
    const docs = (data.collections.docs || []).map((item) => ({
      title: item.data.title,
      description: item.data.description,
      category: item.data.category,
      url: withPrefix(item.url),
      type: "Documentation"
    }));
    const apps = (data.apps || []).map((item) => ({
      title: item.name,
      description: item.summary,
      category: item.category,
      url: withPrefix(`/apps/${item.slug}/`),
      type: "App"
    }));
    return JSON.stringify([...docs, ...apps]);
  }
}
