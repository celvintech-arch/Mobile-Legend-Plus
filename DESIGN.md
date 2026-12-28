# DESIGN.md — Aplikasi ML Plus (Tactical Draft Desk)

- **Surface mode:** `Operate` (precision, high scanability, rapid 20–30s draft decisions on a second screen).
- **World / visual voice:** Matte carbon esports broadcast desk (Blue Side vs Red Side) — no default Tailwind navy/sky glow cards.

## Palette Tokens
| Token | Hex | Role |
|---|---|---|
| `--bg` | `#0E1013` | Matte obsidian canvas |
| `--surface` | `#15181E` | Flat primary surface |
| `--surface-raised` | `#1D212A` | Interactive row / modal surface |
| `--line` | `#262B36` | Hairline divider (borders-only depth) |
| `--line-strong` | `#3A4252` | Active hairline / control border |
| `--ink` | `#ECEEF2` | Primary text (> 14:1 contrast) |
| `--ink-muted` | `#9A9FA9` | Secondary labels (> 6:1 contrast) |
| `--ally` | `#4D93F6` | Blue Side (Tim / Sekutu) |
| `--enemy` | `#E05263` | Red Side (Musuh / Lawan) |
| `--gold` | `#E2B455` | Brand accent, Hero Pool, active turn, primary scores |
| `--good` | `#4CC38A` | Positive WR, Strong Counter, live sync |

## Typography
- **Display / Scores / Headings:** `Barlow Condensed` (600, 700), `tabular-nums`.
- **UI / Body:** `Plus Jakarta Sans` (400, 500, 600, 700).

## Layout & Anti-Slop Rules
- **Sharp tactical radii:** `4px` (`rounded`), `6px` (`rounded-md`), `8px` (`rounded-lg`). Avoid `rounded-2xl` card stacks.
- **No nested cards:** Use flat surfaces + `divide-y` hairline borders instead of boxes inside boxes.
- **Side-by-side 5v5 board on mobile (`360px`+):** Blue (left) vs Red (right) so draft slots and top recommendations sit close together within the first screen.
- **Motion:** Tactile press (`110ms`, `scale(0.98)`), drawer enter (`220ms`, `--ease-drawer`), instant/fade lateral tabs, full `prefers-reduced-motion` support.
- **Touch targets:** Interactive controls maintain `>= 44px` height on touch viewports.
