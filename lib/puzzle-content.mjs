const divider = '<div class="site-divider puzzle-divider" aria-hidden="true"><img src="https://jehlp.net/site-theme/v2/ornaments/puzzle-transition.png" width="28" height="28" alt=""></div>\n';

// Only the leading, solver-only run is a toolbar. The imported empty anchors
// and paragraphs survive verbatim; prose and post-grid links keep their order.
const emptyAnchor = String.raw`<a>\s*<\/a>`;
const solveAnchor = String.raw`<a\b[^>]*\bhref="[^"]+"[^>]*>(?:SudokuPad|penpa\+)<\/a>`;
const solveParagraph = String.raw`<p\b[^>]*>(?:\s|${emptyAnchor})*${solveAnchor}(?:\s|${emptyAnchor})*<\/p>`;
const solveRun = new RegExp(String.raw`^(?:\s|${emptyAnchor}|${solveParagraph}|${solveAnchor})+`, 'i');

function puzzleActions(html) {
  const run = html.match(solveRun)?.[0];
  if (!run || !new RegExp(solveAnchor, 'i').test(run)) return html;
  return '<nav class="puzzle-actions" aria-label="Solve this puzzle">' + run + '</nav><!-- /puzzle-actions -->' + html.slice(run.length);
}

// These articles introduce the main grid in prose or put its solve link after
// the grids. Keep the complete introduction / paired puzzle below the boundary.
const mainPuzzleStarts = {
  "loop-with-a-coral-infestation-000evd": '<a>\n\nAnd here is the main puzzle:',
  "roller-coaster-mit-myxo-000etp": '<div style="clear:both;text-align:center">\n<img src="/puzzles/000etp/asset-01-13597adbca.png"',
};

// The imported diagrams have no alternative text. Name each one by its puzzle and its role.
const escapeAttribute = value => String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const withAlt = (html, alt) => html.replace(/<img\b(?![^>]*\balt=)/gi, `<img alt="${escapeAttribute(alt)}"`);

export function puzzleContent({ slug, title = "Puzzle", contentHtml: html }) {
  let boundary;
  if (Object.hasOwn(mainPuzzleStarts, slug)) {
    const anchor = mainPuzzleStarts[slug];
    boundary = html.indexOf(anchor);
    if (boundary < 0 || html.indexOf(anchor, boundary + 1) !== -1) {
      throw new Error(`${slug}: review the main-puzzle boundary; its source anchor changed`);
    }
  } else {
    // The imported archive gives the main puzzle one named SudokuPad link (or
    // penpa+ when that is its only solver). Example links use descriptive text.
    // Do not infer sections from image order, a colon, or a short prose excerpt.
    const sudokuPad = [...html.matchAll(/<a\b[^>]*\bhref="[^"]+"[^>]*>SudokuPad<\/a>/gi)];
    const links = sudokuPad.length ? sudokuPad : [...html.matchAll(/<a\b[^>]*\bhref="[^"]+"[^>]*>penpa\+<\/a>/gi)];
    if (links.length !== 1) {
      throw new Error(`${slug}: identify one main-puzzle link or add a reviewed boundary`);
    }
    boundary = links[0].index;
    // A block divider must precede the link's paragraph, not split it. Preserve
    // the importer's empty anchor wrappers and all original source bytes.
    const paragraph = html.slice(0, boundary).match(/<p\b[^>]*>(?:\s|<a>\s*<\/a>)*$/i);
    if (paragraph) boundary = paragraph.index;
  }
  if (!/<img\b/i.test(html.slice(boundary))) {
    throw new Error(`${slug}: the main-puzzle boundary has no following diagram`);
  }
  return ('<div class="puzzle-rules">\n' + withAlt(html.slice(0, boundary), `${title}: example diagram`) +
    '</div><!-- /puzzle-rules -->\n<div class="puzzle-sheet">\n' + divider +
    '<div class="puzzle-sheet-body">' + puzzleActions(withAlt(html.slice(boundary), `${title}: puzzle diagram`)) +
    '</div><!-- /puzzle-sheet-body -->\n</div><!-- /puzzle-sheet -->')
    .replace(/(<img\b[^>]*\bsrc=["'])\/puzzles\//gi, "$1../puzzles/");
}
