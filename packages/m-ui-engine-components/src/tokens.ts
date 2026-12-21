/**
 * Design tokens: every component styles itself from `--mu-*` CSS variables
 * with sensible defaults, so a host app themes all components by setting a
 * handful of variables on a parent element (they inherit through shadow DOM).
 *
 *   :root { --mu-brand: #6d28d9; --mu-radius: 8px; }
 */
export const MU_TOKEN_DEFAULTS: Record<string, string> = {
  "--mu-brand": "#0c6b6b",
  "--mu-brand-dark": "#084f4f",
  "--mu-brand-soft": "#e8f2f2",
  "--mu-bg": "#f4f7f7",
  "--mu-surface": "#ffffff",
  "--mu-text": "#1d2a2a",
  "--mu-muted": "#5b6b6b",
  "--mu-border": "#d7e2e2",
  "--mu-ok": "#137333",
  "--mu-warn": "#b06000",
  "--mu-bad": "#b3261e",
  "--mu-radius": "12px",
  "--mu-font": "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  "--mu-sidebar-width": "244px",
  "--mu-sidebar-bg": "#0b3d3d",
  "--mu-sidebar-text": "#e6f2f2"
};

/** `:host` block declaring token fallbacks + base typography for a component. */
export const MU_HOST_CSS = `
:host {
  --_brand: var(--mu-brand, ${MU_TOKEN_DEFAULTS["--mu-brand"]});
  --_brand-dark: var(--mu-brand-dark, ${MU_TOKEN_DEFAULTS["--mu-brand-dark"]});
  --_brand-soft: var(--mu-brand-soft, ${MU_TOKEN_DEFAULTS["--mu-brand-soft"]});
  --_bg: var(--mu-bg, ${MU_TOKEN_DEFAULTS["--mu-bg"]});
  --_surface: var(--mu-surface, ${MU_TOKEN_DEFAULTS["--mu-surface"]});
  --_text: var(--mu-text, ${MU_TOKEN_DEFAULTS["--mu-text"]});
  --_muted: var(--mu-muted, ${MU_TOKEN_DEFAULTS["--mu-muted"]});
  --_border: var(--mu-border, ${MU_TOKEN_DEFAULTS["--mu-border"]});
  --_ok: var(--mu-ok, ${MU_TOKEN_DEFAULTS["--mu-ok"]});
  --_warn: var(--mu-warn, ${MU_TOKEN_DEFAULTS["--mu-warn"]});
  --_bad: var(--mu-bad, ${MU_TOKEN_DEFAULTS["--mu-bad"]});
  --_radius: var(--mu-radius, ${MU_TOKEN_DEFAULTS["--mu-radius"]});
  display: block;
  font-family: var(--mu-font, ${MU_TOKEN_DEFAULTS["--mu-font"]});
  color: var(--_text);
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
}
*, *::before, *::after { box-sizing: border-box; }
button { font: inherit; cursor: pointer; }
input, select, textarea {
  font: inherit; color: inherit; background: var(--_surface);
  border: 1px solid var(--_border); border-radius: 9px; padding: 9px 11px;
  min-width: 0; max-width: 100%; box-sizing: border-box;
}
input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible {
  outline: 3px solid color-mix(in srgb, var(--_brand) 45%, transparent);
  outline-offset: 1px;
}
`;
