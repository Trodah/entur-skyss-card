# CLAUDE.md

## What this is

A Home Assistant Lovelace card (`custom:entur-skyss-card`), distributed via HACS as a **Dashboard/plugin** repo. It renders a full-screen departure board from sensors created by the companion integration [ha-entur-skyss](https://github.com/Trodah/ha-entur-skyss) (sensor attribute `departures`: list of `{line, mode, destination, departure_time, minutes}`).

## Structure

- `entur-skyss-card.js` — the whole card: plain Web Component, no build step, no dependencies. HACS serves this file (`hacs.json` → `filename`)
- `docs/*.png` — theme screenshots for the README

## Notes

- Minutes are recomputed client-side from `departure_time` every 5 s; `walk_minutes` is subtracted to get "leave in"
- Sizing uses container query units (`cqmin`, `cqh`, `cqw`) on the `ha-card` (`container-type: size`) so it scales to any screen
- Themes are CSS only (`.theme-<name>`); theme variable overrides must use `ha-card.theme-<name>` to beat the base `ha-card.board` specificity. The retro theme renders all text as inline SVG LCD glyphs: 7-segment digits, 14-segment letters (`segText` for the big countdown/clock, `lcd()` for inline text; unknown characters fall back to plain text). Title colour per theme via `--title`
- No emojis in themes — style with colors, borders and gradients
- Bump `CARD_VERSION` when releasing
- Validation: HACS action on push (`.github/workflows/validate.yml`, category `plugin`). To preview without HA, load the file in a page with a mock `hass` object (`{states: {...}}`) and call `setConfig` + set `hass`
