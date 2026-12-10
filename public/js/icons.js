// Inline SVG icons (stroke style) used by pages that build markup in JavaScript.
// Kept inline so no icon font or extra request is needed and the CSP stays 'self'-only.
const PATHS = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  alertTriangle: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  alertCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5h.01"/>',
  shieldCheck: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  cloudRain: '<path d="M7 15a5 5 0 1 1 1.5-9.8A6 6 0 0 1 19 9a4 4 0 0 1-1 6H7z"/><path d="M8 19l-1 2M12 19l-1 2M16 19l-1 2"/>',
  waves: '<path d="M2 8c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 13c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 18c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4.5L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14 4.5L20 15"/><path d="M20 20v-5h-5"/>'
};

export const icon = (name, className = 'icon') =>
  `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name] ?? ''}</svg>`;

// Icon shown in each advisory-level tile.
export const LEVEL_ICONS = { RED: 'alertTriangle', ORANGE: 'alertCircle', YELLOW: 'alertTriangle', NORMAL: 'shieldCheck' };
