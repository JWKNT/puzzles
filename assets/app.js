(() => {
  "use strict";

  const puzzles = Array.isArray(window.PUZZLES) ? window.PUZZLES : [];
  const state = { query: "", sort: "newest", tags: new Set() };
  const elements = {
    search: document.querySelector("#puzzle-search"),
    sort: document.querySelector("#sort-select"),
    grids: document.querySelector("#show-grids"),
    filterGroups: document.querySelector("#filter-groups"),
    rows: document.querySelector("#puzzle-rows"),
    cards: document.querySelector("#puzzle-cards"),
    table: document.querySelector(".puzzle-table-wrap"),
    chips: document.querySelector("#active-chips"),
    status: document.querySelector("#result-status"),
    empty: document.querySelector("#empty-state"),
    reset: document.querySelector("#reset-filters"),
    emptyReset: document.querySelector("#empty-reset"),
    filters: document.querySelector("#filters"),
    activeFilterCount: document.querySelector("#active-filter-count"),
  };

  const escapeHtml = (value) => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  const formatDate = (date) => new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));

  function tagCounts(items) {
    const counts = new Map();
    for (const puzzle of items) {
      for (const tag of puzzle.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return counts;
  }

  // Count only the puzzles still in view. Keep checked tags at the top,
  // even if a search leaves no matches, so they are easy to remove.
  function refreshTags(current) {
    const counts = tagCounts(current);
    const largest = Math.max(1, ...counts.values());
    const group = elements.filterGroups;
    const options = [...group.children].map(label => {
      const input = label.querySelector("input");
      const count = counts.get(input.value) || 0;
      label.querySelector(".option-count").textContent = String(count);
      label.style.setProperty("--share", (100 * count / largest) + "%");
      label.toggleAttribute("data-empty", count === 0);
      return { label, input, count };
    });
    options.sort((a, b) => Number(b.input.checked) - Number(a.input.checked) ||
      b.count - a.count || a.input.value.localeCompare(b.input.value));
    if (options.every(({ label }, i) => label === group.children[i])) return;

    const focus = group.contains(document.activeElement) ? document.activeElement : null;
    group.replaceChildren(...options.map(({ label }) => label));
    if (focus) {
      focus.focus({ preventScroll: true });
      focus.closest("label").scrollIntoView({ block: "nearest" });
    } else {
      elements.filters.scrollTop = 0;
    }
  }

  function renderFilters() {
    elements.filterGroups.innerHTML = [...tagCounts(puzzles).keys()].map(tag => `
      <label class="filter-option">
        <input type="checkbox" value="${escapeHtml(tag)}">
        <span class="fake-check" aria-hidden="true"></span>
        <span>${escapeHtml(tag)}</span>
        <span class="option-count"></span>
      </label>`).join("");

    elements.filterGroups.addEventListener("change", (event) => {
      const input = event.target.closest("input[type=checkbox]");
      if (!input) return;
      input.checked ? state.tags.add(input.value) : state.tags.delete(input.value);
      render();
    });
  }

  function filteredPuzzles() {
    const tokens = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return puzzles.filter((puzzle) => {
      const searchable = `${puzzle.title} ${puzzle.tags.join(" ")}`.toLowerCase();
      return tokens.every((token) => searchable.includes(token)) && [...state.tags].every((tag) => puzzle.tags.includes(tag));
    }).sort((a, b) => {
      if (state.sort === "oldest") return a.published.localeCompare(b.published) || a.title.localeCompare(b.title);
      if (state.sort === "title") return a.title.localeCompare(b.title);
      return b.published.localeCompare(a.published) || a.title.localeCompare(b.title);
    });
  }

  const tagsMarkup = (tags) => tags.map((tag) => `<button class="type-tag" type="button" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join("");

  function rowMarkup(puzzle, index, results) {
    const startsYear = state.sort !== "title" && index > 0 && puzzle.year !== results[index - 1].year;
    return `<tr${startsYear ? ' class="year-start"' : ''}>
      <td><a class="puzzle-name" href="${escapeHtml(puzzle.slug)}/">${escapeHtml(puzzle.title)}</a></td>
      <td><div class="row-tags">${tagsMarkup(puzzle.tags)}</div></td>
      <td><time datetime="${escapeHtml(puzzle.published)}">${escapeHtml(formatDate(puzzle.published))}</time></td>
      <td><a class="row-arrow" href="${escapeHtml(puzzle.slug)}/" aria-label="Open ${escapeHtml(puzzle.title)}">→</a></td>
    </tr>`;
  }

  function cardMarkup(puzzle) {
    if (elements.grids.checked) {
      return `<article class="puzzle-card">
        <a class="puzzle-name" href="${escapeHtml(puzzle.slug)}/">
          ${puzzle.diagram ? `<img src="${escapeHtml(puzzle.diagram)}" loading="lazy" alt="">` : ""}
          ${escapeHtml(puzzle.title)}
        </a>
        <div class="row-tags">${tagsMarkup(puzzle.tags)}</div>
        <time datetime="${escapeHtml(puzzle.published)}">${escapeHtml(formatDate(puzzle.published))}</time>
      </article>`;
    }
    return `<article class="puzzle-card">
      <a class="puzzle-name" href="${escapeHtml(puzzle.slug)}/">${escapeHtml(puzzle.title)}</a>
      <a class="row-arrow" href="${escapeHtml(puzzle.slug)}/" aria-label="Open ${escapeHtml(puzzle.title)}">→</a>
      <div class="row-tags">${tagsMarkup(puzzle.tags)}</div>
      <time datetime="${escapeHtml(puzzle.published)}">${escapeHtml(formatDate(puzzle.published))}</time>
    </article>`;
  }

  function renderChips() {
    elements.chips.innerHTML = [...state.tags]
      .map((tag) => `<button class="chip" type="button" data-remove-tag="${escapeHtml(tag)}" aria-label="Remove ${escapeHtml(tag)} filter">${escapeHtml(tag)} ×</button>`)
      .join("");
    elements.activeFilterCount.textContent = String(state.tags.size);
  }

  function syncUrl() {
    const params = new URLSearchParams();
    if (state.query) params.set("q", state.query);
    if (elements.grids.checked) params.set("view", "grids");
    if (state.sort !== "newest") params.set("sort", state.sort);
    if (state.tags.size) params.set("tag", [...state.tags].join(","));
    history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
  }

  function render() {
    const current = filteredPuzzles();
    refreshTags(current);
    elements.rows.innerHTML = current.map(rowMarkup).join("");
    elements.cards.innerHTML = current.map(cardMarkup).join("");
    elements.cards.className = elements.grids.checked ? "puzzle-cards with-grids" : "puzzle-cards";
    elements.table.hidden = current.length === 0 || elements.grids.checked;
    elements.cards.hidden = current.length === 0;
    elements.empty.hidden = current.length !== 0;
    elements.status.className = state.tags.size || state.query.trim() ? "result-status" : "sr-only";
    elements.status.textContent = `${current.length} puzzle${current.length === 1 ? "" : "s"} shown`;
    renderChips();
    syncUrl();
    window.JehlpUI?.enhance(elements.sort);
  }

  function syncChecks() {
    elements.filterGroups.querySelectorAll("input[type=checkbox]").forEach((input) => {
      input.checked = state.tags.has(input.value);
    });
  }

  function selectTag(tag) {
    state.tags.add(tag);
    syncChecks();
    render();
    focusActiveTag(tag);
  }

  function focusActiveTag(tag) {
    const chips = [...elements.chips.querySelectorAll("[data-remove-tag]")];
    (chips.find((chip) => chip.dataset.removeTag === tag) || chips[0] || elements.search).focus();
  }

  function reset() {
    state.query = "";
    state.sort = "newest";
    state.tags.clear();
    elements.search.value = "";
    elements.sort.value = "newest";
    syncChecks();
    render();
    elements.search.focus();
  }

  function restoreState() {
    const params = new URLSearchParams(location.search);
    state.query = params.get("q") || "";
    elements.grids.checked = params.get("view") === "grids";
    state.sort = ["newest", "oldest", "title"].includes(params.get("sort")) ? params.get("sort") : "newest";
    (params.get("tag") || "").split(",").filter(Boolean).forEach((tag) => state.tags.add(tag));
    elements.search.value = state.query;
    elements.sort.value = state.sort;
    syncChecks();
  }

  document.addEventListener("click", (event) => {
    const tag = event.target.closest("[data-tag]")?.dataset.tag;
    const removeTag = event.target.closest("[data-remove-tag]")?.dataset.removeTag;
    if (tag) selectTag(tag);
    if (removeTag) {
      state.tags.delete(removeTag);
      syncChecks();
      render();
      focusActiveTag();
    }
  });
  elements.search.addEventListener("input", () => { state.query = elements.search.value; render(); });
  elements.sort.addEventListener("change", () => { state.sort = elements.sort.value; render(); });
  elements.grids.addEventListener("change", render);
  elements.reset.addEventListener("click", reset);
  elements.emptyReset.addEventListener("click", reset);
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      elements.search.focus();
    }
  });

  if (typeof ResizeObserver === "function") {
    const toolbar = document.querySelector(".toolbar");
    const headings = document.querySelector(".puzzle-table thead");
    const positionControls = () => {
      const height = toolbar.offsetHeight;
      const pin = window.innerWidth > 780 && window.innerHeight >= 640 && height < window.innerHeight / 4;
      toolbar.classList.toggle("is-pinned", pin);
      const style = document.documentElement.style;
      style.setProperty("--search-height", (pin ? height : 0) + "px");
      style.setProperty("--heading-height", headings.offsetHeight + "px");
    };
    const observer = new ResizeObserver(positionControls);
    observer.observe(toolbar);
    observer.observe(headings);
    window.addEventListener("resize", positionControls);
  }

  renderFilters();
  restoreState();
  render();
})();
