# Entur Skyss Card

> **🇳🇴 Norsk oppsummering:** Et fullskjerms dashboardkort for Home Assistant som viser når du må gå for å rekke neste buss, tog eller bybane. Legg inn hvor mange minutter du bruker til holdeplassen, så teller kortet ned til du må gå — og viser **GÅ NÅ!** når det er tid. Fem temaer: moderne, minimal, retro (digitalklokke), disco og rock (Elvis). Laget for nettbrett på veggen, og bruker avgangssensorer fra [ha-entur-skyss](https://github.com/Trodah/ha-entur-skyss). Reisesensorene (reise fra A til B, nytt i ha-entur-skyss 1.2.0) støttes ikke av kortet.

A full-screen Lovelace departure board for Home Assistant, built for wall-mounted tablets. It uses the sensors from the [ha-entur-skyss](https://github.com/Trodah/ha-entur-skyss) integration (real-time departures from Entur, any Norwegian stop).

![Modern](docs/modern.png)

### Features

- Big countdown to when you need to **leave**, based on your walking time to the stop
- Departures you can no longer catch are hidden automatically
- Turns orange 2 minutes before you need to leave, and shows **GÅ NÅ! / GO NOW!** when it's time
- Countdown is recalculated in the browser every few seconds, so it stays accurate between sensor updates
- Upcoming departures listed below, optional line filter
- Scales to fill any screen size, landscape or portrait
- Five themes, Norwegian or English text, visual card editor

### Themes

| Modern | Minimal |
|---|---|
| ![Modern](docs/modern.png) | ![Minimal](docs/minimal.png) |
| **Retro** (digital LCD watch) | **Disco** |
| ![Retro](docs/retro.png) | ![Disco](docs/disco.png) |
| **Rock** (Elvis — black velvet and gold) | |
| ![Rock](docs/rock.png) | |

`minimal` follows your Home Assistant theme (light or dark). `retro` draws all text in an LCD segment font.

### Requirements

- [ha-entur-skyss](https://github.com/Trodah/ha-entur-skyss) installed with at least one stop (departure board)

The card shows **departure boards** (`sensor.entur_<stop>`, with the `departures` attribute). The trip sensors from A to B (`sensor.entur_reise_<name>`, new in ha-entur-skyss 1.2.0) have a different format and are not supported by this card. Pick a departure sensor in `entity`; with a trip sensor the card keeps showing "Waiting for data from Entur …".

### Installation

#### HACS
1. HACS → ⋮ → **Custom repositories** → add `https://github.com/Trodah/entur-skyss-card`, type **Dashboard**
2. Install **Entur Skyss Card** and reload the browser

#### Manual
1. Copy `entur-skyss-card.js` to `config/www/community/entur-skyss-card/` (the same folder HACS uses)
2. **Settings → Dashboards → ⋮ → Resources → Add resource**: URL `/local/community/entur-skyss-card/entur-skyss-card.js`, type **JavaScript module**
3. Reload the browser

### Configuration

For a tablet, create a dashboard view of type **Panel (single card)** and add:

```yaml
type: custom:entur-skyss-card
entity: sensor.entur_bergen_busstasjon
walk_minutes: 5
theme: retro
fullscreen: true
```

| Option | Default | Description |
|---|---|---|
| `entity` | *required* | Departure sensor from ha-entur-skyss (not a trip sensor) |
| `walk_minutes` | `0` | Minutes from your door to the stop. `0` = plain countdown to departure |
| `theme` | `modern` | `modern`, `minimal`, `retro`, `disco` or `rock` |
| `fullscreen` | `false` | Fill the screen below the HA header. Without it the card keeps a 16:10 ratio |
| `height` | — | Custom height, e.g. `100vh` when using kiosk mode (no header) |
| `upcoming` | `3` | Number of extra departures listed (0–5) |
| `title` | stop name | Title shown in the top left corner |
| `show_title` | `true` | Set to `false` to hide the title (the clock stays) |
| `lines` | all | Only show these lines, e.g. `[3, 20]` |
| `language` | `nb` | `nb` (Norwegian) or `en` (English) |

All options can also be set in the visual card editor.

> **Tip:** The sensor only holds as many departures as configured in the integration (default 5). If you filter on lines or have a long walk, increase the number of departures in the integration options.

---

## License

MIT License — see [LICENSE](LICENSE)
