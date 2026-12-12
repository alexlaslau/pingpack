# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Festival organizer and staff in the control room, watching the Nibiru festival (Costinești) live for hours, often at night, on a big screen or laptop. The same dashboard is shown at the team's pitch demo. The phone app (iOS, SwiftUI) is a separate surface for festival-goers.

## Product Purpose
PingPack is an offline festival companion: phones talk to each other without internet (Bluetooth + Wi-Fi peer-to-peer, flood mesh), friends see each other, anyone can send SOS. The organizer dashboard turns the phones' anonymous positions into a crowd heatmap on the official festival map, lists the busiest places and SOS alerts with their relay path, and shows traffic over the day. Success: the organizer spots a dangerous crowd or an SOS within seconds and knows where it is.

## Positioning
Works with no internet and no hardware: positions arrive through the phones' own mesh and a Mac gateway. Competitors doing live density (e.g. PwC) need connectivity. Privacy by design: cells with fewer than 5 phones are never shown (k-anonymity).

## Operating Context
- Data source: Live from the gateway (`ws://localhost:8787`, messages `{msgId, jump_times, type: pos|sos, id, path, lat, lon, ts}`), or the in-browser simulation (200–6000 phones, concerts at a stage).
- Map: only the official Nibiru 2026 map image, fitted to coordinates by 3 points; zoom and pan stay inside it.
- Setup happens rarely, before the festival: another map image, 3-point fit, adding/removing points, "1 in N people have the app" ratio.

## Capabilities and Constraints
- Heatmap on 15 m cells, density levels: Liber < 2, Aglomerat 2–3.5, Risc 3.5–5, Pericol > 5 people/m².
- Points: stages, bars, food, activities, WC, medical, entrances (22 seeded from the official map); filterable by type, each shows its current people and its curve over the day.
- Traffic history: 3 simulated festival days (labeled as simulation) plus whatever arrives live; a time slider replays the heatmap at a chosen hour.
- Stats strip: people now (phones and estimated people), zones at risk, the day's peak. No invented comparisons ("vs last week") without data.
- Stack: React + Vite + Tailwind (decided 2026-12-12 by Adi), logic modules kept DOM-free and tested with `node --test`.
- UI language: Romanian.

## Brand Commitments
- Name: PingPack. Romanian copy, plain and direct.
- Binding look reference: Flatkey fleet-management dashboard (Dribbble, Dipa Inhouse): dark, map-led operations screen with panels around the map. The user asked the interface to have this theme.
- Avoid: gaming/neon glow, generic admin-template look, overcrowding.

## Evidence on Hand
- Official map: `dashboard-nibiru/nibiru-harta-2026.webp` (1180×1020-ish, fitted with 3 coordinate pairs).
- Point coordinates read from the official map (`points.js`).
- No real attendance data: every history/traffic figure is simulated and must be labeled so.

## Product Principles
- Urgent first: an SOS or a zone in danger must be impossible to miss.
- The map is the product; panels serve it.
- Never show what could identify a person (k-anonymity 5).
- Honest numbers: simulated data is labeled, no fake trends.

## Accessibility & Inclusion
Readable at a distance in a dim control room; status never by color alone (labels with every level); keyboard reachable controls; reduced-motion respected.
