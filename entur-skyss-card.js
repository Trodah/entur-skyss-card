/*
 * Entur Skyss Card — full-screen departure board for Home Assistant.
 *
 * Works with sensors from the ha-entur-skyss integration (or any sensor with a
 * `departures` attribute: [{line, destination, departure_time, ...}]).
 * Minutes are recalculated in the browser every few seconds from each
 * departure's `departure_time`, so the countdown stays accurate between
 * sensor updates.
 */

const CARD_VERSION = "1.1.1";

const THEMES = ["modern", "minimal", "retro", "disco", "rock"];
const THEME_LABELS = {
  modern: "Moderne",
  minimal: "Minimal",
  retro: "Retro (digitalklokke)",
  disco: "Disco",
  rock: "Rock (Elvis)",
};

const STRINGS = {
  nb: {
    leave_in: "Gå om",
    departs_in: "Avgang om",
    go_now: "GÅ NÅ!",
    now: "Nå",
    min: "min",
    departs: "Avgang",
    walk: "min gange",
    none: "Ingen avganger du rekker akkurat nå",
    unavailable: "Venter på data fra Entur …",
    missing: "Fant ikke entiteten",
    row_departs: "avgang om",
  },
  en: {
    leave_in: "Leave in",
    departs_in: "Departs in",
    go_now: "GO NOW!",
    now: "Now",
    min: "min",
    departs: "Departs",
    walk: "min walk",
    none: "No departures you can catch right now",
    unavailable: "Waiting for data from Entur …",
    missing: "Entity not found",
    row_departs: "departs in",
  },
};

function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

function hhmm(date, language) {
  return date.toLocaleTimeString(language === "en" ? "en-GB" : "nb-NO", { hour: "2-digit", minute: "2-digit" });
}

/* ---------- LCD segment font (retro theme) ----------
 * Digits use a classic 7-segment glyph, letters a 14-segment glyph drawn on the
 * same outline, so all text on the watch face shares one look. */

const SEG_OUTER = {
  a: "11,3 49,3 42,10 18,10",
  b: "56,8 49,15 49,43 56,47",
  c: "56,53 49,57 49,85 56,92",
  d: "18,90 42,90 49,97 11,97",
  e: "4,53 11,57 11,85 4,92",
  f: "4,8 11,15 11,43 4,47",
};
const SEG7 = { ...SEG_OUTER, g: "12,50 18,45.5 42,45.5 48,50 42,54.5 18,54.5" };
const SEG14 = {
  ...SEG_OUTER,
  g: "12,50 16,45.5 27,45.5 29.5,50 27,54.5 16,54.5",
  G: "30.5,50 33,45.5 44,45.5 48,50 44,54.5 33,54.5",
  h: "13,13 18,13 27,38 27,43 23,43 13,19",
  i: "27,13 33,13 33,43 27,43",
  j: "47,13 42,13 33,38 33,43 37,43 47,19",
  k: "13,87 18,87 27,62 27,57 23,57 13,81",
  l: "27,57 33,57 33,87 27,87",
  m: "47,87 42,87 33,62 33,57 37,57 47,81",
};
const DIGITS = {
  0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc",
  5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g",
};
// g = left half of the middle bar, G = right half
const LETTERS = {
  A: "abcefgG", B: "abcdilG", C: "adef", D: "abcdil", E: "adefg", F: "aefg",
  G: "acdefG", H: "bcefgG", I: "adil", J: "bcde", K: "efgjm", L: "def",
  M: "bcefhj", N: "bcefhm", O: "abcdef", P: "abefgG", Q: "abcdefm", R: "abefgGm",
  S: "acdfgG", T: "ail", U: "bcdef", V: "efjk", W: "bcefkm", X: "hjkm",
  Y: "hjl", Z: "adjk", "Æ": "aefgilGd", "Ø": "abcdefjk", "/": "jk",
  "+": "gGil", "'": "i", "(": "jm", ")": "hk", "*": "gGhijklm",
};

function segGlyph(map, on) {
  const polys = Object.entries(map)
    .map(([k, pts]) => `<polygon points="${pts}" class="${on.includes(k) ? "on" : "off"}"/>`)
    .join("");
  return `<svg class="seg" viewBox="0 0 60 100" aria-hidden="true"><g transform="skewX(-6) translate(6 0)">${polys}</g></svg>`;
}

function segChar(ch) {
  if (ch === ":") return `<span class="seg-colon"><i></i><i></i></span>`;
  if (ch === "." || ch === ",") return `<span class="seg-dot"><i></i></span>`;
  if (ch === "·") return `<span class="seg-dot mid"><i></i></span>`;
  if (ch === "!")
    return `<svg class="seg bang" viewBox="0 0 24 100" aria-hidden="true"><g transform="skewX(-6) translate(6 0)"><polygon class="on" points="8,5 16,5 15,70 9,70"/><rect class="on" x="8" y="84" width="8" height="12"/></g></svg>`;
  if (ch === " ") return `<span class="seg-space"></span>`;
  if (ch in DIGITS) return segGlyph(SEG7, DIGITS[ch]);
  const up = ch.toUpperCase();
  const key = up in LETTERS ? up : up.normalize("NFD")[0];
  if (key in LETTERS) return segGlyph(SEG14, LETTERS[key]);
  return `<span class="seg-raw">${esc(ch)}</span>`;
}

/** Big digit run (countdown, clock): fixed-width digits, blank keeps its width. */
function segText(text) {
  return [...String(text)]
    .map((ch) => (ch === " " ? segGlyph(SEG7, "") : segChar(ch)))
    .join("");
}

/** Inline LCD text that flows like normal text, sized by font-size.
 *  An LCD cannot draw the ring on Å, so it is spelled AA (the old Norwegian way). */
function lcd(text) {
  const s = String(text ?? "");
  const shown = s.replace(/[Åå]/g, "AA");
  return `<span class="lcd" aria-label="${esc(s)}">${[...shown].map(segChar).join("")}</span>`;
}

/* ---------- card ---------- */

class EnturSkyssCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._lastHtml = "";
  }

  static getStubConfig(hass) {
    const entity =
      Object.keys(hass?.states || {}).find(
        (id) => id.startsWith("sensor.") && Array.isArray(hass.states[id].attributes?.departures)
      ) || "";
    return { entity, walk_minutes: 5, theme: "modern", fullscreen: true };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "sensor" } } },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "title", selector: { text: {} } },
            { name: "show_title", selector: { boolean: {} } },
          ],
        },
        {
          type: "grid",
          name: "",
          schema: [
            {
              name: "walk_minutes",
              selector: { number: { min: 0, max: 60, mode: "box", unit_of_measurement: "min" } },
            },
            { name: "upcoming", selector: { number: { min: 0, max: 5, mode: "box" } } },
          ],
        },
        {
          name: "theme",
          selector: {
            select: {
              mode: "dropdown",
              options: THEMES.map((t) => ({ value: t, label: THEME_LABELS[t] })),
            },
          },
        },
        {
          name: "language",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "nb", label: "Norsk" },
                { value: "en", label: "English" },
              ],
            },
          },
        },
        { name: "lines", selector: { text: {} } },
        { name: "fullscreen", selector: { boolean: {} } },
        { name: "height", selector: { text: {} } },
      ],
      computeLabel: (s) =>
        ({
          entity: "Entur-sensor",
          title: "Tittel (valgfri)",
          show_title: "Vis tittel",
          walk_minutes: "Gangtid til holdeplassen",
          upcoming: "Antall neste avganger",
          theme: "Tema",
          language: "Språk",
          lines: "Bare disse linjene (kommaseparert, valgfri)",
          fullscreen: "Fyll skjermen",
          height: "Egendefinert høyde (f.eks. 100vh, valgfri)",
        })[s.name],
    };
  }

  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error("Du må angi «entity» (en Entur Skyss-sensor)");
    }
    let lines = config.lines;
    if (typeof lines === "string") lines = lines.split(",");
    const upcoming = Number(config.upcoming ?? 3);
    this._config = {
      fullscreen: false,
      show_title: true,
      ...config,
      theme: THEMES.includes(config.theme) ? config.theme : "modern",
      lines: Array.isArray(lines) ? lines.map((l) => String(l).trim()).filter(Boolean) : [],
      walk_minutes: Math.max(0, Number(config.walk_minutes) || 0),
      upcoming: Number.isNaN(upcoming) ? 3 : Math.max(0, Math.min(5, upcoming)),
      language: config.language === "en" ? "en" : "nb",
    };
    this._lastHtml = "";
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() {
    this._timer = setInterval(() => this._render(), 5000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  getCardSize() {
    return this._config?.fullscreen ? 12 : 6;
  }

  getGridOptions() {
    return { columns: "full", rows: this._config?.fullscreen ? 12 : 6, min_rows: 4 };
  }

  _t(key) {
    return STRINGS[this._config.language][key];
  }

  _computeDepartures(stateObj) {
    const now = Date.now();
    const walkMs = this._config.walk_minutes * 60000;
    const lines = this._config.lines;
    return (stateObj.attributes.departures || [])
      .filter((d) => !lines.length || lines.includes(String(d.line)))
      .map((d) => {
        const time = new Date(d.departure_time);
        const ms = time.getTime() - now;
        return {
          ...d,
          time,
          minutes: Math.floor(ms / 60000),
          leaveIn: Math.floor((ms - walkMs) / 60000),
        };
      })
      .filter((d) => !Number.isNaN(d.time.getTime()) && d.leaveIn >= 0)
      .sort((a, b) => a.time - b.time);
  }

  _ensureShell() {
    if (this._card) return;
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <ha-card class="board">
        <div class="frame"><div class="content"></div></div>
      </ha-card>`;
    this._card = this.shadowRoot.querySelector(".board");
    this._content = this.shadowRoot.querySelector(".content");
  }

  _render() {
    if (!this._config || !this._hass) return;
    this._ensureShell();

    const c = this._config;
    const card = this._card;
    const retro = c.theme === "retro";
    THEMES.forEach((t) => card.classList.toggle(`theme-${t}`, t === c.theme));
    card.classList.toggle("fullscreen", !!c.fullscreen || !!c.height);
    card.style.setProperty(
      "--ess-height",
      c.height || "calc(100vh - var(--header-height, 56px) - 16px)"
    );

    // Retro draws every piece of text with the LCD segment font
    const T = (text) => (retro ? lcd(text) : esc(text));
    const clock = hhmm(new Date(), c.language);
    const header = (title) => `
      <header>
        ${c.show_title === false ? "<div></div>" : `<div class="title">${T(title)}</div>`}
        <div class="clock">${retro ? segText(clock) : esc(clock)}</div>
      </header>`;

    const stateObj = this._hass.states[c.entity];
    let html;
    let urgency = "ok";

    if (!stateObj) {
      html = header("Entur Skyss") + `<div class="message">${T(`${this._t("missing")}: ${c.entity}`)}</div>`;
    } else {
      const title =
        c.title || String(stateObj.attributes.friendly_name || c.entity).replace(/^Entur\s+/i, "");
      const deps = this._computeDepartures(stateObj);

      if (!Array.isArray(stateObj.attributes.departures)) {
        html = header(title) + `<div class="message">${T(this._t("unavailable"))}</div>`;
      } else if (!deps.length) {
        html = header(title) + `<div class="message">${T(this._t("none"))}</div>`;
      } else {
        const next = deps[0];
        const walking = c.walk_minutes > 0;
        const value = walking ? next.leaveIn : next.minutes;
        urgency = value <= 0 ? "now" : value <= 2 ? "soon" : "ok";
        const label =
          urgency === "now"
            ? walking ? this._t("go_now") : this._t("now")
            : walking ? this._t("leave_in") : this._t("departs_in");

        let big;
        if (retro) {
          const shown = String(Math.max(0, Math.min(value, 99))).padStart(2, " ");
          big = `<div class="big">${segText(shown)}<span class="unit">${T(this._t("min"))}</span></div>`;
        } else if (urgency === "now") {
          big = `<div class="big go">${esc(label)}</div>`;
        } else {
          big = `<div class="big"><span class="num">${value}</span><span class="unit">${esc(this._t("min"))}</span></div>`;
        }

        const meta = T(
          [
            `${this._t("departs")} ${hhmm(next.time, c.language)}`,
            walking ? `${c.walk_minutes} ${this._t("walk")}` : "",
          ]
            .filter(Boolean)
            .join(" · ")
        );

        const rows = deps
          .slice(1, 1 + c.upcoming)
          .map(
            (d) => `
            <div class="row">
              <span class="badge">${T(d.line)}</span>
              <span class="dest">${T(d.destination)}</span>
              <span class="when">${T(d.minutes <= 0 ? this._t("now") : `${this._t("row_departs")} ${d.minutes} ${this._t("min")}`)}</span>
              <span class="at">${T(hhmm(d.time, c.language))}</span>
            </div>`
          )
          .join("");

        html = `
          ${header(title)}
          <main>
            <div class="hero">
              <div class="label">${urgency === "now" && !retro ? "" : T(label)}</div>
              ${big}
              <div class="line">
                <span class="badge">${T(next.line)}</span>
                <span class="dest">${T(next.destination)}</span>
              </div>
              <div class="meta">${meta}</div>
            </div>
          </main>
          ${rows ? `<section class="upcoming">${rows}</section>` : ""}`;
      }
    }

    card.dataset.urgency = urgency;
    if (html !== this._lastHtml) {
      this._lastHtml = html;
      this._content.innerHTML = html;
    }
  }
}

const STYLES = `
:host { display: block; }
ha-card.board {
  display: block;
  position: relative;
  overflow: hidden;
  container-type: size;
  aspect-ratio: 16 / 10;
  border-radius: var(--ha-card-border-radius, 12px);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --fg: #fff; --muted: rgba(255,255,255,.65); --accent: #00a1e0;
  --badge-bg: var(--accent); --badge-fg: #fff; --rule: rgba(255,255,255,.14);
  --ok: #3ddc84; --soon: #ffb300; --now: #ff3d3d; --title: var(--fg);
  color: var(--fg);
}
ha-card.board.fullscreen { aspect-ratio: auto; height: var(--ess-height); }
.board[data-urgency="ok"] { --state: var(--ok); }
.board[data-urgency="soon"] { --state: var(--soon); }
.board[data-urgency="now"] { --state: var(--now); }

.frame { position: absolute; inset: 0; box-sizing: border-box; display: flex; }
.content {
  position: relative; flex: 1; min-width: 0; box-sizing: border-box;
  display: flex; flex-direction: column; gap: 1.5cqmin;
  padding: 3.5cqmin 4.5cqmin;
}
header { display: flex; justify-content: space-between; align-items: center; gap: 2cqmin; }
.title { font-size: 4.2cqmin; font-weight: 600; color: var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.clock { font-size: 4.2cqmin; font-variant-numeric: tabular-nums; color: var(--muted); display: flex; align-items: center; }

main { flex: 1; display: flex; align-items: center; justify-content: center; min-height: 0; }
.hero { display: flex; flex-direction: column; align-items: center; text-align: center; max-width: 100%; }
.label:empty { display: none; }
.label { font-size: 5.5cqmin; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .18em; min-height: 1.1em; }
.big { line-height: .85; font-weight: 800; font-variant-numeric: tabular-nums; color: var(--state); display: flex; align-items: baseline; justify-content: center; }
.big .num { font-size: min(40cqh, 55cqw); letter-spacing: -.03em; }
.big .unit { font-size: 9cqmin; margin-left: 2cqmin; font-weight: 700; }
.big.go { font-size: 22cqmin; padding: 4cqmin 0; animation: pulse 1s ease-in-out infinite; }
.line { display: flex; align-items: center; justify-content: center; gap: 2cqmin; font-size: 6cqmin; margin-top: 2.5cqmin; max-width: 100%; }
.line .dest { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta { font-size: 3.4cqmin; color: var(--muted); margin-top: 1cqmin; }
.badge {
  display: inline-block; min-width: 1.8em; padding: .08em .45em; box-sizing: border-box;
  text-align: center; font-weight: 800; border-radius: .25em;
  background: var(--badge-bg); color: var(--badge-fg);
}
.upcoming { margin-top: 1cqmin; display: flex; flex-direction: column; gap: .8cqmin; }
.row {
  display: grid; grid-template-columns: auto 1fr auto auto; align-items: center;
  gap: 2.5cqmin; font-size: 3.4cqmin; padding: .9cqmin 0; border-top: 1px solid var(--rule);
}
.row .dest { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row .when { font-variant-numeric: tabular-nums; }
.row .at { color: var(--muted); font-variant-numeric: tabular-nums; }
.message { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 5cqmin; color: var(--muted); }
@keyframes pulse { 50% { transform: scale(1.05); opacity: .7; } }
@keyframes blink { 50% { opacity: 0; } }

/* ================= MODERNE ================= */
ha-card.theme-modern { --title: #5fd0ff; }
.theme-modern .frame { background: linear-gradient(160deg, #0c3350 0%, #06192b 55%, #020a12 100%); }
.theme-modern .frame::before {
  content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 1.4cqmin;
  background: var(--state); box-shadow: 0 0 4cqmin var(--state); transition: background .4s;
}
.theme-modern .big .num { text-shadow: 0 0 7cqmin color-mix(in srgb, var(--state) 40%, transparent); }
.theme-modern .badge { border-radius: 999px; padding: .08em .6em; }
.theme-modern .row { background: rgba(255,255,255,.05); border: none; border-radius: 1.4cqmin; padding: 1cqmin 2cqmin; }

/* ================= MINIMAL (følger HA-temaet) ================= */
ha-card.theme-minimal {
  --fg: var(--primary-text-color, #111); --muted: var(--secondary-text-color, #777);
  --badge-bg: transparent; --badge-fg: var(--primary-text-color, #111);
  --rule: var(--divider-color, rgba(0,0,0,.12));
  --ok: var(--primary-text-color, #111); --soon: var(--primary-text-color, #111);
  --title: var(--primary-color, #03a9f4);
  /* wide geometric look: wide fonts first, stretched where the font allows it */
  font-family: Verdana, "DejaVu Sans", "Roboto Flex", "Helvetica Neue", system-ui, sans-serif;
  font-stretch: expanded; letter-spacing: .05em;
}
.theme-minimal .frame { background: var(--ha-card-background, var(--card-background-color, #fff)); }
.theme-minimal .big { font-weight: 300; }
.theme-minimal .big .num { letter-spacing: .02em; }
.theme-minimal .big .unit, .theme-minimal .title, .theme-minimal .label { font-weight: 300; }
.theme-minimal .badge { border: 1px solid currentColor; font-weight: 500; }
.theme-minimal .big.go { animation: none; font-weight: 300; }

/* ================= RETRO — digital LCD-klokke ================= */
ha-card.theme-retro {
  font-family: "DejaVu Sans Mono", "Courier New", monospace;
  --fg: #1d2416; --muted: #46523a; --badge-bg: #1d2416; --badge-fg: #a9b593;
  --rule: rgba(29,36,22,.25); --ok: #1d2416; --soon: #1d2416; --now: #1d2416;
  text-transform: uppercase;
  background: #111;
}
.theme-retro .frame {
  padding: 2.2cqmin;
  background: linear-gradient(180deg, #2b2b2b, #0e0e0e);
  border-radius: inherit;
}
.theme-retro .frame::after {
  content: ""; position: absolute; left: 6cqmin; right: 6cqmin; bottom: .9cqmin; height: .5cqmin;
  background: linear-gradient(90deg, #d32f2f 0 33%, #1e88e5 33% 66%, #fdd835 66%);
  border-radius: 1cqmin;
}
.theme-retro .content {
  border-radius: 2.5cqmin;
  border: .6cqmin solid #050505;
  background:
    radial-gradient(120% 90% at 30% 20%, rgba(255,255,255,.18), transparent 60%),
    linear-gradient(180deg, #b7c3a0, #9aa786);
  box-shadow: inset 0 0 3cqmin rgba(0,0,0,.35), inset 0 .6cqmin 0 rgba(0,0,0,.25);
}
.theme-retro header { border-bottom: .4cqmin solid var(--rule); padding-bottom: 1cqmin; }
.theme-retro .title { font-weight: 700; letter-spacing: .08em; }
.theme-retro .clock { height: 6cqmin; color: var(--fg); }
.theme-retro .badge { padding: .2em .35em; }
.theme-retro .label {
  color: var(--fg); background: transparent; border: .4cqmin solid var(--fg);
  padding: .3cqmin 2cqmin; border-radius: .6cqmin; letter-spacing: .25em; margin-bottom: 1.5cqmin;
}
.theme-retro .big { height: min(27cqh, 40cqw); align-items: flex-end; gap: 1.2cqmin; }
.theme-retro .big .unit { font-size: 7cqmin; margin-left: 2cqmin; }
.theme-retro .line { font-weight: 700; }
.theme-retro .badge { border-radius: .4cqmin; }
.theme-retro .row { border-top: .3cqmin dashed var(--rule); font-weight: 700; }
.theme-retro .meta { color: var(--muted); font-weight: 700; }
.seg { height: 100%; width: auto; aspect-ratio: 60 / 100; overflow: visible; flex: none; }
.seg.bang { aspect-ratio: 24 / 100; }
.lcd { display: inline-flex; align-items: stretch; height: .8em; gap: .1em; vertical-align: -.05em; white-space: nowrap; }
.lcd .seg .off { opacity: .05; }
.lcd .seg-colon { gap: .2em; padding: 0 .05em; }
.lcd .seg-colon i { width: .12em; height: .12em; }
.seg-dot { display: inline-flex; align-items: flex-end; flex: none; }
.seg-dot.mid { align-items: center; padding: 0 .15em; }
.seg-dot i { display: block; width: .13em; height: .13em; background: currentColor; }
.seg-space { flex: none; width: .3em; }
.seg-raw { align-self: center; line-height: 1; }
.seg .on { fill: currentColor; }
.seg .off { fill: currentColor; opacity: .07; }
.seg-colon { display: inline-flex; flex-direction: column; justify-content: center; gap: 1.2cqmin; height: 100%; padding: 0 .4cqmin; }
.seg-colon i { display: block; width: .9cqmin; height: .9cqmin; background: currentColor; }
.theme-retro .clock .seg { height: 6cqmin; }
.theme-retro .clock .seg-colon { gap: .9cqmin; }
.theme-retro .clock .seg-colon i { width: .6cqmin; height: .6cqmin; }
.theme-retro[data-urgency="soon"] .big .seg { animation: blink 1.2s steps(1) infinite; }
.theme-retro[data-urgency="now"] .content { background: linear-gradient(180deg, #c9d6b0, #aab995); box-shadow: inset 0 0 6cqmin rgba(120,200,255,.35); }
.theme-retro[data-urgency="now"] .label { background: var(--fg); color: #b7c3a0; animation: blink .8s steps(1) infinite; }

/* ================= DISCO — neon og farger ================= */
ha-card.theme-disco {
  font-family: "Trebuchet MS", "Futura", system-ui, sans-serif;
  --fg: #fff; --muted: rgba(255,255,255,.75); --badge-bg: #fff; --badge-fg: #12002b;
  --rule: rgba(255,255,255,.2);
  --ok: #fff; --soon: #fff; --now: #fff;
  background: #12002b;
}
.theme-disco .frame {
  padding: 1.2cqmin;
  background: conic-gradient(from var(--spin, 0deg), #ff006e, #ffbe0b, #06d6a0, #3a86ff, #8338ec, #ff006e);
  animation: hue 6s linear infinite;
  border-radius: inherit;
}
.theme-disco .content {
  border-radius: calc(var(--ha-card-border-radius, 12px) - 2px);
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,.035) 0 2px, transparent 2px 5cqmin),
    radial-gradient(120% 100% at 50% 0%, #3d0a6b 0%, #1a0438 55%, #0b001c 100%);
}
.theme-disco .title, .theme-disco .label { font-style: italic; font-weight: 800; }
.theme-disco .title { color: #ff4fa3; text-shadow: 0 0 1.5cqmin #ff006e, 0 0 4cqmin rgba(255,0,110,.6); }
.theme-disco .label { color: #ffbe0b; text-shadow: 0 0 2cqmin #ff006e; }
.theme-disco .big .num {
  font-style: italic;
  background: linear-gradient(90deg, #ff006e, #ffbe0b, #06d6a0, #3a86ff, #8338ec, #ff006e);
  background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 3cqmin rgba(255,0,110,.55));
  animation: rainbow 4s linear infinite;
}
.theme-disco .big .unit { color: #06d6a0; font-style: italic; text-shadow: 0 0 2cqmin #06d6a0; }
.theme-disco .big.go {
  color: #fff; font-style: italic;
  text-shadow: 0 0 2cqmin #ff006e, 0 0 6cqmin #ff006e, .8cqmin .8cqmin 0 #3a86ff;
}
.theme-disco .badge { box-shadow: 0 0 2cqmin #fff; border-radius: .4em; }
.theme-disco .line .badge { background: #ffbe0b; box-shadow: 0 0 3cqmin #ffbe0b; }
.theme-disco .row { border-top: none; border-left: .8cqmin solid; padding-left: 2cqmin; background: rgba(255,255,255,.05); border-radius: .6cqmin; }
.theme-disco .row:nth-child(5n+2) { border-left-color: #ff006e; }
.theme-disco .row:nth-child(5n+3) { border-left-color: #06d6a0; }
.theme-disco .row:nth-child(5n+4) { border-left-color: #3a86ff; }
.theme-disco .row:nth-child(5n+5) { border-left-color: #ffbe0b; }
.theme-disco .row:nth-child(5n+6) { border-left-color: #8338ec; }
@property --spin { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes hue { to { --spin: 360deg; } }
@keyframes rainbow { to { background-position: 300% 0; } }

/* ================= ROCK — Elvis: svart fløyel, gull og rampelys ================= */
ha-card.theme-rock {
  font-family: Rockwell, "Roboto Slab", "Zilla Slab", Georgia, serif;
  --fg: #efe6d2; --muted: #9a8f78; --gold: #d4af37;
  --badge-bg: transparent; --badge-fg: var(--gold); --rule: rgba(212,175,55,.25);
  --ok: var(--gold); --soon: #ff9e3d; --now: #e0283a; --title: var(--gold);
  background: #050304;
}
.theme-rock .frame {
  background:
    radial-gradient(ellipse 60% 75% at 50% -12%, rgba(255,226,170,.17), transparent 70%),
    repeating-linear-gradient(90deg, rgba(0,0,0,.55) 0 1.2cqw, rgba(0,0,0,0) 3.2cqw, rgba(0,0,0,.55) 5.6cqw),
    linear-gradient(180deg, #3a0711 0%, #1a0308 55%, #070103 100%);
  padding: 1.6cqmin;
}
.theme-rock .content {
  border: .25cqmin solid rgba(212,175,55,.55);
  outline: .25cqmin solid rgba(212,175,55,.25); outline-offset: .9cqmin;
  background: radial-gradient(ellipse 70% 60% at 50% 40%, rgba(0,0,0,.15), rgba(0,0,0,.55));
}
.theme-rock .title {
  font-family: "Brush Script MT", "Segoe Script", "Dancing Script", cursive;
  font-size: 6cqmin; font-weight: 400; text-shadow: 0 0 2cqmin rgba(212,175,55,.35);
}
.theme-rock .label {
  color: var(--gold); font-weight: 400; letter-spacing: .4em; font-size: 4cqmin;
  display: flex; align-items: center; gap: 2.5cqmin;
}
.theme-rock .label::before, .theme-rock .label::after {
  content: ""; width: 8cqmin; height: .2cqmin; background: linear-gradient(90deg, transparent, var(--gold));
}
.theme-rock .label::after { transform: scaleX(-1); }
.theme-rock .big .num {
  font-size: min(34cqh, 50cqw); font-weight: 700;
  background: linear-gradient(180deg, #fff4cf 0%, #e8c766 38%, #9c7a22 52%, #f2d98a 70%, #b8902e 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 4cqmin rgba(212,175,55,.3));
}
.theme-rock[data-urgency="soon"] .big .num {
  background: linear-gradient(180deg, #ffe3b8, var(--soon) 55%, #a0450a); -webkit-background-clip: text; background-clip: text;
  filter: drop-shadow(0 0 4cqmin rgba(255,158,61,.35));
}
.theme-rock .big .unit { color: var(--gold); font-style: italic; font-weight: 400; }
.theme-rock .badge { border: .25cqmin solid var(--gold); border-radius: .2em; font-weight: 700; }
.theme-rock .line .badge { background: var(--gold); color: #1a0308; }
.theme-rock .row { border-top: 1px solid var(--rule); }
.theme-rock .row .when { color: var(--gold); }
.theme-rock .big.go {
  color: var(--now); font-style: italic;
  text-shadow: 0 0 3cqmin rgba(224,40,58,.7), 0 0 9cqmin rgba(224,40,58,.4);
  animation: glow 2s ease-in-out infinite;
}
@keyframes glow { 50% { opacity: .55; } }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; }
}
`;

if (!customElements.get("entur-skyss-card")) {
  customElements.define("entur-skyss-card", EnturSkyssCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "entur-skyss-card")) {
  window.customCards.push({
    type: "entur-skyss-card",
    name: "Entur Skyss avgangstavle",
    description: "Fullskjerm avgangstavle med gangtid og temaer (moderne, minimal, retro, disco, rock/Elvis).",
    preview: false,
    documentationURL: "https://github.com/Trodah/entur-skyss-card",
  });
}

console.info(`%c ENTUR-SKYSS-CARD %c ${CARD_VERSION} `, "background:#00a1e0;color:#fff", "");
