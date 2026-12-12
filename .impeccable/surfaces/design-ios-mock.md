---
version: 1
slug: "design-ios-mock"
primary_target: "design/ios-mock"
related_targets: ["ios/PingPack/LaunchAnimation.swift"]
---

# PingPack iOS app (festival-goer)

Scope: `design/ios-mock/index.html` (clickable mock of every app screen) + the real SwiftUI launch animation (`ios/PingPack/Brand.swift`, `LaunchAnimation.swift`).
Mode: Operate. Audience: festival-goers 18–30 in groups of 3–8, one hand, in a crowd, loud, night or sun, 20% battery, 2-second glances.
Job: see where your friends are and walk to one; send SOS; add a friend by QR.
Constraints: brandbook identity binding (emblem, Night/Lime/Cyan palette, friend colours, Unbounded/system/mono, tone); brandbook app screens are NOT a reference; one lime element per screen; red only for SOS; SOS 2-second hold; no wordmark font in the app.

## Direction contract

THESIS: The screen edge is the compass. Friends sit on the rim of the screen at their true bearing, so a glance answers "which way" before any reading. Refuses the radar-plus-cards dashboard.

OWN-WORLD: Night 950 ground, hairline Night 700 rim, friends as solid colour tabs (cyan, violet, pink, orange, yellow, paper) carrying initial and mono distance; you are the lime emblem dot with its two waves; Mist for stale; SOS red only on the hold control and the SOS flow. Unbounded for titles, system sans for text, mono for distances and routes. Pill controls, 16/24 radii, no shadows, no glow.

STORY: Opens on the emblem, whose waves grow into the screen rim and drop the first friend on it. Reads who is where from the rim, details in a pull-up sheet (distance, last seen, through how many phones). Taps a friend to get a big arrow and distance while holding the phone upright, pings them. Holds SOS for 2 s, watches it hop phone to phone to staff, can cancel. Shows a QR or scans one; the new friend lands on the rim.

FIRST VIEWPORT: Connection line top; rim compass filling the space between header and sheet with you centred; bottom sheet peeking the two nearest friends; dock under it with Add (QR) and the SOS hold pill on the thumb side.

FORM: dealt structure 4 of 7 (rim compass), seed: e8a2cdb62850c29d945b5fa84b3090d2 — sheet borrowed from structure 1 (distance ladder), hop chain from structure 6 (mesh map).

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions
- Picked the dealt lead unattended (no user channel in this run); alternates: distance ladder, mesh map.
- Low-battery mode that sends position less often is a proposal, not current behaviour.
