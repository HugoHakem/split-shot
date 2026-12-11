---
name: Use CSS variables for all colors — never hardcode hex in inline styles
description: All color values in .astro and .tsx inline styles must use var(--c-*) tokens, not hex codes
type: feedback
---

Never write hardcoded hex colors (e.g. `#C47820`, `#1C0F05`) in `style=` attributes — always use `var(--c-*)` CSS custom properties.

**Why:** The app has a light/dark theme toggle. CSS variable overrides in `html[data-theme="dark"]` only affect CSS class declarations, not inline `style` attributes with hardcoded values. If you hardcode hex, the theme toggle silently breaks those elements.

**How to apply:**

- Solid colors → `var(--c-accent)`, `var(--c-ink)`, `var(--c-border)`, etc.
- Semi-transparent → `rgba(var(--c-accent-rgb), 0.1)` using the RGB-channel variants (`--c-accent-rgb`, `--c-ink-rgb`, `--c-ok-rgb`, `--c-err-rgb`)
- Only `#FFFFFF` on the primary accent button text is acceptable (contrast is fixed regardless of theme)
- When adding a new component, audit every `style=` attribute before finishing
