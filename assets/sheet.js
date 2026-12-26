// Keep the diagram in view alongside long examples, or the instructions
// alongside a pair of grids. Both columns remain ordinary reading order.
(() => {
  if (!('ResizeObserver' in window)) return;
  const columns = document.querySelectorAll('.puzzle-content > .puzzle-rules, .puzzle-content > .puzzle-sheet');
  function measure() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const column of columns) {
      column.toggleAttribute('data-fits', column.offsetHeight + 2.5 * rem <= document.documentElement.clientHeight);
    }
  }
  const observer = new ResizeObserver(measure);
  for (const column of columns) observer.observe(column);
  window.addEventListener('resize', measure);
  measure();
})();
