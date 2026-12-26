import { readFileSync } from "node:fs";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { puzzleContent } from "./lib/puzzle-content.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const puzzles = JSON.parse(await readFile(join(root, "data/puzzles.json"), "utf8"));

const escapeHtml = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

function displayTags(puzzle) {
  const tags = puzzle.tags.map((tag) => tag.replace(/\s+\(Variant\)$/, ""));
  const underground = tags.indexOf("Underground");
  if (underground !== -1) tags.splice(underground, 1, "U-Bahn");
  if (/\b(?:u-bahn|subway)\b/i.test(puzzle.title) && !tags.includes("U-Bahn")) tags.unshift("U-Bahn");
  return [...new Set(tags)];
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

// The link preview that Discord, Slack, Teams and other apps show for a shared link. A puzzle page
// shows its main puzzle diagram; the catalogue shows the Puzzles symbol card of the site theme.
const CARD = { src: "https://jehlp.net/site-theme/v2/cards/puzzles.png", width: 600, height: 600, alt: "The Puzzles symbol" };

function previewTags(title, description, canonical, image) {
  const url = `https://jehlp.net/puzzles/${canonical}`;
  return [
    ["property", "og:type", "website"],
    ["property", "og:site_name", "jehlp.net"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["property", "og:image", image.src],
    ["property", "og:image:width", image.width],
    ["property", "og:image:height", image.height],
    ["property", "og:image:alt", image.alt],
    ["name", "twitter:card", image.width / image.height >= 1.3 ? "summary_large_image" : "summary"],
  ].map(([kind, key, value]) => `    <meta ${kind}="${key}" content="${escapeHtml(value)}">\n`).join("");
}

// The main puzzle diagram: the first picture inside the puzzle sheet, with its size from the PNG header.
function mainDiagram(puzzle, html) {
  const src = (html.split('<div class="puzzle-sheet-body">')[1] || "").match(/<img\b[^>]*\bsrc="\.\.\/(puzzles\/[^"]+\.png)"/);
  if (!src) return CARD;
  const png = readFileSync(join(root, src[1]));
  return { file: src[1], src: `https://jehlp.net/puzzles/${src[1]}`, width: png.readUInt32BE(16), height: png.readUInt32BE(20), alt: `${puzzle.title}: puzzle diagram` };
}

// The first sentence of the rules, for search results and link previews.
function firstSentence(html) {
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  const sentence = (text.match(/^.{20,200}?[.!?](?=\s|$)/) || [text])[0];
  return sentence.length <= 200 ? sentence : sentence.slice(0, 197).replace(/\s+\S*$/, "") + "…";
}

function pageShell({ title, description, canonical, assetPrefix = "", body, bodyClass = "", image = CARD }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="theme-color" content="#ffffff">
    <title>${escapeHtml(title)} · jehlp.net</title>
${canonical !== undefined ? `    <link rel="canonical" href="https://jehlp.net/puzzles/${escapeHtml(canonical)}">
${previewTags(title, description, canonical, image)}` : ""}    <link rel="icon" href="https://jehlp.net/site-theme/v2/favicons/puzzles.png" type="image/png">
    <script src="https://jehlp.net/site-theme/v2/theme.js?v=20261009-reading-folio"></script>
    <link rel="stylesheet" href="https://jehlp.net/site-theme/v2/base.css?v=20261009-reading-folio">
    <link rel="stylesheet" href="https://jehlp.net/site-theme/v2/components.css">
    <script src="https://jehlp.net/site-theme/v2/components.js" defer></script>
    <link rel="stylesheet" href="${assetPrefix}assets/styles.css?v=${bodyClass === "catalogue-page" ? "20261226-tags" : "20261226-sheet"}">
  </head>
  <body class="${bodyClass}" data-site-tone="ochre">
    <header class="site-header site-header--identity">
      <div class="site-brand"><img class="site-mark" src="https://jehlp.net/site-theme/v2/marks/puzzles.png" width="32" height="32" alt=""><span class="site-title">Puzzles</span></div>
      <nav aria-label="Page navigation">${assetPrefix ? `<a href="${assetPrefix}">All puzzles</a>` : ""}<span class="site-utility-pair"><a class="site-home" href="https://jehlp.net/" aria-label="Home — jehlp.net" title="Home — jehlp.net"><span aria-hidden="true">✳</span></a><button class="theme-toggle" type="button" data-theme-toggle aria-label="Use dark theme" aria-pressed="false">◐</button></span></nav>
    </header>
${body}
  </body>
</html>
`;
}

function cataloguePage() {
  return pageShell({
    title: "Puzzles",
    description: "A searchable list of original logic puzzles.",
    canonical: "",
    bodyClass: "catalogue-page",
    body: `    <a class="skip-link" href="#puzzle-list">Skip to puzzle list</a>
    <main class="page-shell">
      <h1 class="sr-only">Puzzles</h1>
      <section class="toolbar ui-toolbar" aria-label="Search and sorting controls">
        <label class="search-control ui-field ui-field--search" for="puzzle-search">
          <span class="sr-only">Search</span>
          <input id="puzzle-search" type="search" autocomplete="off" placeholder="Title or puzzle type">
          <kbd>⌘K</kbd>
        </label>
        <label class="sort-control ui-field" for="sort-select">
          <span class="sr-only">Sort</span>
          <select id="sort-select" data-ui-select>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">A–Z</option>
          </select>
        </label>
        <label class="grid-toggle"><input type="checkbox" id="show-grids"> Show grids</label>
        <button class="filter-toggle" id="filter-toggle" type="button" data-disclosure="(max-width: 780px)" aria-controls="filters" aria-expanded="false" hidden>Tags <span id="active-filter-count">0</span></button>
        <button class="text-button toolbar-reset" id="reset-filters" type="button">Reset</button>
      </section>

      <section class="archive" aria-label="Puzzle archive">
        <aside class="filters" id="filters" aria-label="Puzzle type filters">
          <div class="filter-heading">
            <h2>Tags</h2>
            <span class="count-heading">Matches</span>
            <button class="drawer-close" type="button" data-disclosure-close="puzzle-list" aria-label="Close tags" hidden>×</button>
          </div>
          <div id="filter-groups"></div>
        </aside>

        <section class="results" id="puzzle-list" tabindex="-1">
          <div class="filter-summary">
            <div class="active-chips" id="active-chips" aria-label="Active filters"></div>
            <p class="result-status" id="result-status" role="status" aria-live="polite"></p>
          </div>
          <div class="puzzle-table-wrap">
            <table class="puzzle-table ui-table">
              <thead>
                <tr><th>Puzzle</th><th>Types</th><th>Published</th><th><span class="sr-only">Open</span></th></tr>
              </thead>
              <tbody id="puzzle-rows"></tbody>
            </table>
          </div>
          <div class="puzzle-cards" id="puzzle-cards"></div>
          <div class="empty-state" id="empty-state" hidden>
            <p>No puzzles match those filters.</p>
            <button type="button" id="empty-reset">Clear filters</button>
          </div>
        </section>
      </section>
    </main>
    <script src="data/puzzles.js?v=20261225b"></script>
    <script src="assets/app.js?v=20261226-tags"></script>`,
  });
}

function tagMarkup(tags) {
  return tags.map((tag) => `<a class="type-tag" href="../?tag=${encodeURIComponent(tag)}">${escapeHtml(tag)}</a>`).join("");
}

function puzzlePage(puzzle, index) {
  const tags = displayTags(puzzle);
  const newer = index > 0 ? puzzles[index - 1] : null;
  const older = index < puzzles.length - 1 ? puzzles[index + 1] : null;
  const adjacent = (item, label) => item
    ? `<a href="../${escapeHtml(item.slug)}/"><span>${label}</span>${escapeHtml(item.title)}</a>`
    : "<span></span>";

  const { content, diagram } = sheets[index];
  return pageShell({
    title: `${puzzle.title} · Puzzles`,
    description: firstSentence(puzzle.contentHtml) || `Rules and puzzle for ${puzzle.title}.`,
    canonical: `${puzzle.slug}/`,
    image: diagram,
    assetPrefix: "../",
    bodyClass: "detail-page",
    body: `    <main class="detail-shell">
      <header class="puzzle-header">
        <h1>${escapeHtml(puzzle.title)}</h1>
        <div class="detail-tags" aria-label="Puzzle types">${tagMarkup(tags)}</div>
        <time datetime="${escapeHtml(puzzle.published)}">${escapeHtml(formatDate(puzzle.published))}</time>
        ${diagram === CARD ? "" : `<a class="grid-link" href="../${escapeHtml(diagram.file)}">Full grid</a>`}
        <a class="source-link" href="${escapeHtml(puzzle.sourceUrl)}" target="_blank" rel="noreferrer">Original <span class="ui-link-arrow" aria-hidden="true"></span></a>
      </header>
      <article class="puzzle-content">
${content}
      </article>
      <nav class="puzzle-pagination" aria-label="Adjacent puzzles">
        ${adjacent(newer, "Newer")}
        ${adjacent(older, "Older")}
      </nav>
    </main>
    <script src="../assets/sheet.js?v=20261226-sheet"></script>`,
  });
}

// Use the same curated main diagram on the index and the detail page.
// A reference chart or a worked example can also be present in the source.
const sheets = puzzles.map((puzzle) => {
  const content = puzzleContent(puzzle);
  return { content, diagram: mainDiagram(puzzle, content) };
});

const summaries = puzzles.map((puzzle, index) => ({
  slug: puzzle.slug,
  title: puzzle.title,
  published: puzzle.published,
  year: Number(puzzle.published.slice(0, 4)),
  tags: displayTags(puzzle),
  diagram: sheets[index].diagram.file || "",
}));

await mkdir(join(root, "assets"), { recursive: true });
await mkdir(join(root, "data"), { recursive: true });
await writeFile(join(root, "index.html"), cataloguePage());
await writeFile(join(root, "data/puzzles.js"), `window.PUZZLES = ${JSON.stringify(summaries)};\n`);
await writeFile(join(root, ".nojekyll"), "");

for (const [index, puzzle] of puzzles.entries()) {
  const directory = join(root, puzzle.slug);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), puzzlePage(puzzle, index));
}

await writeFile(join(root, "generated-pages.json"), `${JSON.stringify(puzzles.map(({ slug }) => slug), null, 2)}\n`);
await writeFile(join(root, "404.html"), pageShell({
  title: "Not found · Puzzles",
  description: "The requested puzzle page was not found.",
  bodyClass: "detail-page",
  body: `    <main class="detail-shell not-found"><p>That puzzle page does not exist.</p><a href="./">Return to the puzzle list</a></main>`,
}));

const dist = join(root, "dist");
await rm(dist, { recursive: true, force: true });
await mkdir(join(dist, "client"), { recursive: true });
await mkdir(join(dist, "server"), { recursive: true });
await mkdir(join(dist, ".openai"), { recursive: true });
for (const entry of ["index.html", "404.html", ".nojekyll", "assets", "data", "puzzles", ...puzzles.map(({ slug }) => slug)]) {
  await cp(join(root, entry), join(dist, "client", entry), { recursive: true });
}
await cp(join(root, ".openai/hosting.json"), join(dist, ".openai/hosting.json"));
await writeFile(join(dist, "server/index.js"), "export default { fetch(request, env) { return env.ASSETS.fetch(request); } };\n");

console.log(`Built ${puzzles.length} puzzle pages with ${summaries.flatMap(({ tags }) => tags).length} tag assignments.`);
