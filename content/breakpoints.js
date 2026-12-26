/*
 * Runs in the page's own world, before Bluesky's code, to move the window
 * widths at which it collapses its sidebars. content.js then makes the full
 * sidebars fit by sliding the column into spare space.
 */
;(() => {
  /*
   * Widths include a scrollbar. 1195px is the narrowest that fits the full left
   * menu, the column and a 280px sidebar; 1016px fits the icon-only menu instead.
   */
  const QUERIES = {
    '(max-width: 1300px)': '(max-width: 1195px)',
    '(min-width: 1100px)': '(min-width: 1016px)',
    /* Bluesky's own fixed column offset, replaced by content.js. */
    '(min-width: 1100px) and (max-width: 1300px)': 'not all',
  }
  const matchMedia = window.matchMedia
  window.matchMedia = function (query) {
    return matchMedia.call(window, QUERIES[query] ?? query)
  }
})()
