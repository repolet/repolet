(() => {
  const menuButton = document.querySelector(".mobile-nav-toggle");
  const nav = document.querySelector("#primary-nav");
  if (menuButton && nav) {
    menuButton.addEventListener("click", () => {
      const open = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!open));
      menuButton.setAttribute("aria-label", open ? "Open navigation" : "Close navigation");
      nav.classList.toggle("is-open", !open);
      document.body.classList.toggle("nav-open", !open);
    });
  }

  const dialog = document.querySelector("[data-search-dialog]");
  const searchInput = document.querySelector("[data-search-input]");
  const results = document.querySelector("[data-search-results]");
  let indexPromise;
  let activeIndex = -1;

  function loadIndex() {
    if (!indexPromise) {
      const base = document.querySelector('meta[name="site-base"]')?.content || "/";
      const path = new URL("search-index.json", new URL(base, window.location.origin)).href;
      indexPromise = fetch(path, { headers: { Accept: "application/json" } }).then((response) => {
        if (!response.ok) throw new Error("Search index unavailable");
        return response.json();
      });
    }
    return indexPromise;
  }

  function renderResults(items, query) {
    results.replaceChildren();
    activeIndex = -1;
    if (!query.trim()) {
      const hint = document.createElement("p");
      hint.className = "search-hint";
      hint.textContent = "Start typing to search the OctoForge handbook.";
      results.append(hint);
      return;
    }
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "search-hint";
      empty.textContent = "No matches yet. Try a different keyword.";
      results.append(empty);
      return;
    }
    for (const [index, item] of items.slice(0, 12).entries()) {
      const link = document.createElement("a");
      link.className = "search-result";
      link.href = item.url;
      link.dataset.resultIndex = String(index);
      const meta = document.createElement("span");
      meta.className = "search-result-type";
      meta.textContent = `${item.type} · ${item.category || "OctoForge"}`;
      const title = document.createElement("strong");
      title.textContent = item.title;
      const description = document.createElement("span");
      description.className = "search-result-description";
      description.textContent = item.description || "";
      link.append(meta, title, description);
      results.append(link);
    }
  }

  async function search(query) {
    if (!query.trim()) return renderResults([], query);
    try {
      const items = await loadIndex();
      const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
      const ranked = items
        .map((item) => {
          const title = item.title.toLocaleLowerCase();
          const text =
            `${item.title} ${item.description || ""} ${item.category || ""} ${item.type}`.toLocaleLowerCase();
          const score = terms.reduce(
            (sum, term) => sum + (title.includes(term) ? 4 : 0) + (text.includes(term) ? 1 : 0),
            0
          );
          return { item, score };
        })
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);
      renderResults(
        ranked.map((entry) => entry.item),
        query
      );
    } catch {
      renderResults([], query);
      const message = document.createElement("p");
      message.className = "search-hint";
      message.textContent = "Search is unavailable. Browse the documentation instead.";
      results.replaceChildren(message);
    }
  }

  function openSearch() {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    setTimeout(() => searchInput?.focus(), 20);
  }
  function closeSearch() {
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  document
    .querySelectorAll("[data-search-open]")
    .forEach((button) => button.addEventListener("click", openSearch));
  document.querySelector("[data-search-close]")?.addEventListener("click", closeSearch);
  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) closeSearch();
  });
  searchInput?.addEventListener("input", () => search(searchInput.value));
  searchInput?.addEventListener("keydown", (event) => {
    if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) return;
    const links = [...results.querySelectorAll(".search-result")];
    if (!links.length) return;
    event.preventDefault();
    if (event.key === "ArrowDown") activeIndex = (activeIndex + 1) % links.length;
    if (event.key === "ArrowUp") activeIndex = (activeIndex - 1 + links.length) % links.length;
    if (event.key === "Enter" && activeIndex >= 0) links[activeIndex].click();
    links.forEach((link, index) => link.classList.toggle("is-active", index === activeIndex));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
      event.preventDefault();
      openSearch();
    }
    if (event.key === "Escape" && dialog?.open) closeSearch();
  });

  document.querySelectorAll("[data-copy-code]").forEach((button) => {
    button.addEventListener("click", async () => {
      const code = button.closest(".code-window")?.querySelector("pre code")?.innerText;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        button.textContent = "Copied ✓";
        setTimeout(() => {
          button.textContent = "Copy ↗";
        }, 1600);
      } catch {
        button.textContent = "Select code to copy";
      }
    });
  });

  document.querySelectorAll("a[href^='#']").forEach((link) => {
    link.addEventListener("click", () => {
      const target = document.querySelector(link.getAttribute("href"));
      target?.focus({ preventScroll: true });
    });
  });
})();
