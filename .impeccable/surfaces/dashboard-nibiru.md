---
version: 1
slug: "dashboard-nibiru"
primary_target: "dashboard-nibiru"
related_targets: []
---

# Nibiru organizer dashboard

Scope: `dashboard-nibiru/` rewritten in React + Vite + Tailwind, all functionality kept (simulation, Live from gateway ws://localhost:8787, heatmap with k-anonymity 5, points, image fit, SOS).
Mode: Operate. Audience: festival organizer in the control room, for hours, at night (PRODUCT.md).
Job: see where it is crowded, catch every SOS, follow traffic over the day per type of place.
Constraints: only the official Nibiru 2026 image as map (no street tiles), zoom/pan clamped to it; setup tools behind a settings panel; history = 3 simulated days labeled "simulare" + live; stats: people now, zones at risk, day's peak; no invented comparisons.

## Direction contract

THESIS: The festival read on its own official drawing, at night. The map is the screen; everything else docks around it. Refuses the white-card admin template and the neon command-center.

OWN-WORLD: Near-black ground tinted from the map's park greens, panels one step lighter with hairline borders, one acid-lime accent for live state and selection only. Density levels (green, amber, orange, deep red) and SOS red are the only other colours, always with a label. Geist variable, tabular numerals, 12px panel radii, 8px controls, quiet icons from Lucide.

STORY: Organizer reads people now, zones at risk and the day's peak at a glance; scans the heat over the drawing; an SOS appears red in its list and on the map with its relay path; clicks a place to see its people and curve; filters by type; drags the time slider to replay an hour.

FIRST VIEWPORT: Top bar (brand, Simulare/Live, status, settings). Stats strip of three across the top. Left column: busiest places, then SOS. Map fills the rest; type filter chips floating top-left over it, zoom bottom-left, place card floating right. Traffic chart with hour/day slider docked under the map.

FORM: seed: none (pinned) "interfata trebuie sa aiba tematica asta" with the Flatkey fleet dashboard screenshot; signature move: the time scrubber replaying the heat across the official drawing.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions
- SOS click centers the map on the sender and draws its path (assumed).
- Simulation controls (phones, speed, concert) live in a compact popover in the top bar (assumed).
