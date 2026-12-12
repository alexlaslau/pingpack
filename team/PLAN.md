# PingPack: plan comun

## Ce e PingPack
Companion pentru festivaluri care merge fără internet: îți vezi prietenii și săgeata spre ei, trimiți SOS, iar organizatorul vede mulțimea pe un dashboard. Telefoanele vorbesc direct între ele (Bluetooth + Wi-Fi peer-to-peer), iar mesajele sar din telefon în telefon (flood mesh).

## Echipament (confirmat 2026-12-06)
- Toți trei: Mac cu Xcode, Apple ID în Xcode, Claude Code, git, Node.js.
- Telefoane de demo: 2× iPhone 16 + 1× iPhone 13. Toate au UWB (Nearby Interaction).
- Pe fiecare iPhone: Developer Mode pornit, încredere în dezvoltator (Settings → General → VPN & Device Management), permisiunea „Local Network” acceptată la prima pornire.
- Cont Apple gratuit = aplicația expiră pe telefon după 7 zile → **reinstalăm pe 11 sau 12 decembrie**.

## Arhitectură
- **App iOS (SwiftUI)**
  - Conectare: `MultipeerConnectivity`, fără internet (merge în modul avion cu Bluetooth + Wi-Fi pornite).
  - Flood mesh: fiecare mesaj are `msgId` unic + `jump_times` (număr maxim de salturi, ex. 5). Telefonul retransmite un mesaj o singură dată, ignoră duplicatele, scade `jump_times` la fiecare salt.
  - Direcție: săgeata și distanța se calculează pe telefon din poziția ta, poziția prietenului (din mesaje) și busola telefonului. În sală pozițiile sunt simulate. Fără UWB.
  - Info.plist: `NSLocalNetworkUsageDescription`, `NSBonjourServices`, `NSLocationWhenInUseUsageDescription`.
- **Mac ca gateway:** o mică aplicație macOS intră și ea în rețeaua Multipeer și trimite mesajele la dashboard (local, tot fără internet).
- **Dashboard + simulator (web):** hartă cu heatmap, alerte SOS live; simulatorul generează 500–1000 de oameni virtuali în același format de mesaj.

## Formatul mesajului (contract comun app ↔ dashboard)
```json
{ "msgId": "uuid", "jump_times": 5, "type": "pos | sos",
  "id": "A", "path": ["A", "B"],
  "lat": 44.43, "lon": 26.10, "ts": 1765000000 }
```
Detalii (rolul fiecărui câmp, topologia forțată, calculul săgeții): `docs/plan-tehnic.md` §3.
Orice schimbare de format se trece la „Decizii”.

## Scenariul de demo (~2 min)
1. Telefoanele în modul avion, fără semnal și fără Wi-Fi (un ecran proiectat prin QuickTime).
2. A, B, C își văd prietenii și săgețile spre ei.
3. **Flood:** A și C prea departe ca să se vadă direct, B la mijloc. A apasă SOS → apare pe C prin B; pe ecran se vede traseul A → B → C.
4. Mac-ul (tot offline) primește SOS-ul și îl arată live pe dashboard.
5. Comutăm pe simulator: „asta înseamnă la 1.000 de oameni”, cu heatmap.

## Zone (cine deține ce)
| Zonă | Ce include | Responsabil |
|---|---|---|
| App iOS: conectare + mesh | MultipeerConnectivity, flood (msgId + jump_times), gateway pe Mac | Alex |
| App iOS: UI | design + front-end SwiftUI: ecrane, săgeată + distanță, SOS, identitate vizuală | Adi |
| Dashboard: design + front-end | aspect, hartă, heatmap, alerte SOS (`dashboard/`, `dashboard-nibiru/`) | Adi |
| Simulator + date live | simulare mulțime, conexiunea cu gateway-ul | Alex |
| Pitch | slide-uri, scenariu, Q&A | _de stabilit_ |

## Primii pași
1. **Test de fezabilitate:** 2 iPhone-uri în modul avion își trimit un mesaj prin Multipeer.
2. Flood pe 3 telefoane (A → B → C).
3. ~~Verificăm UWB pe fiecare model~~: nu mai e nevoie, demo-ul e fără UWB (decizia din 2026-12-08).
4. În paralel: schelet dashboard + simulator pe formatul de mai sus.

## Riscuri
- Interferențe pe 2.4 GHz în sala de demo → testăm la fața locului.
- iOS suspendă aplicația în fundal → la demo telefoanele stau cu ecranul aprins.
- Maxim 8 telefoane într-o sesiune Multipeer → flood-ul acoperă restul.
- Înregistrare video de rezervă cu demo-ul funcțional.

## Decizii
- 2026-12-06: nume de lucru Flock. (Daniel)
- 2026-12-06: numele proiectului devine PingPack (înlocuiește Flock). (Alex)
- 2026-12-06: FĂRĂ colier/hardware, totul pe telefon. Un PWA nu poate conecta telefoanele între ele offline. (Daniel)
- 2026-12-06: App = iOS nativ (SwiftUI). Conectare: MultipeerConnectivity. Direcție: GPS + busolă la distanță, Nearby Interaction (UWB) de aproape. Nu facem Android. (Daniel)
- 2026-12-06: mesh prin flood (msgId + ttl); demo-ul arată că merge fără internet, cu SOS care trece A → B → C. (Daniel)
- 2026-12-06: toți avem Mac cu Xcode; telefoane de demo 2× iPhone 16 + 1× iPhone 13. (Daniel)
- 2026-12-08: Alex ia toată partea tehnică (app iOS, gateway Mac, dashboard, simulator). Planul tehnic: `docs/plan-tehnic.md`. (Alex)
- 2026-12-08: contractul de mesaj pentru demo: `msgId`, `jump_times` (fostul `ttl`), `type` (`pos | sos`), `id`, `path`, `lat`, `lon`, `ts`. Ies `heading` și `group`. Fără alte câmpuri. Topologia demo forțată din cod: `A: [B]`, `B: [A, C]`, `C: [B, MAC]`, `MAC: [C]`. (Alex)
- 2026-12-08: fără UWB / Nearby Interaction în demo (iPhone 16 nu dă direcție). Săgeata și distanța: din poziții + busola telefonului. Înlocuiește partea de UWB din decizia din 2026-12-06. (Alex)
- 2026-12-08: `jump_times` nu scade la expeditor, doar la fiecare retransmitere (cu 5, mesajul ajunge până la al 6-lea telefon). Fiecare nod se adaugă în `path`, inclusiv Mac-ul: pe dashboard traseul e `A → B → C → MAC`. (Alex)
- 2026-12-09: prietenie prin cod QR, fără grupuri. Fiecare telefon își ține local lista de prieteni (scanezi codul QR al celuilalt sau îi scrii ID-ul). Lista de pe ecran arată doar prietenii; mesajele `pos` circulă în continuare prin mesh, iar SOS-ul ajunge la toți și la dashboard. Contractul de mesaj nu se schimbă. (Adi)
- 2026-12-09: revine UWB (Nearby Interaction) de aproape: GPS când e departe, UWB când e la câțiva metri. Înlocuiește decizia „fără UWB” din 2026-12-08. Pe iPhone 14 și mai noi (inclusiv 16), direcția vine cu ajutorul camerei, pornită doar pe ecranul cu săgeata. Contractul de mesaj primește câmpuri opționale: `acc` (precizia GPS în m, la `pos`) și un tip nou `ni` cu `to` și `token` (tokenul UWB pentru un singur prieten). Dashboardul ignoră `ni`. Poziția se trimite la 3 s în loc de 5. (Adi)
- 2026-12-09: app-ul merge și în fundal prin Bluetooth Low Energy, pornit doar când app-ul nu e deschis (cu app-ul deschis rămâne Multipeer). În fundal pleacă SOS-ul și poziția: la mișcare (~25 m) plus un semn de viață la 5 min. Telefoanele din fundal retransmit tot, dar SOS-ul are prioritate, iar când coada e plină se aruncă pozițiile vechi. Tokenurile UWB nu merg pe Bluetooth. Mac-ul ascultă mereu și pe Bluetooth. Topologia demo (Simulată / Reală) se aplică la fel pe Bluetooth. Dedup tot după `msgId`. Notificare locală la SOS primit. App închisă cu swipe nu mai primește nimic (limită iOS). (Adi)
- 2026-12-12: Adi preia design-ul și front-end-ul pentru app-ul iOS și pentru dashboard. Alex rămâne pe conectare + mesh, gateway, simulator și date live. Modificările de design merg pe branch-ul `ui`. (Adi)
- 2026-12-12: `dashboard-nibiru/` trece pe React + Vite + Tailwind (doar el; `dashboard/` al lui Alex rămâne fără build step). Pornire: `cd dashboard-nibiru && npm install && npm run dev` → http://localhost:5180. Logica (heatmap, simulare, Live pe `ws://localhost:8787`) e neschimbată, în `src/lib/`, cu teste `npm test`. Harta e doar imaginea oficială Nibiru 2026, temă întunecată. (Adi)
- 2026-12-12: fără topologie simulată (Simulată / Reală dispare din app și din gateway). Telefoanele se conectează cu oricine e în rază, iar traseul SOS de pe dashboard e cel real. Înlocuiește partea de topologie din deciziile din 2026-12-08 și 2026-12-09. Rămâne Multipeer cu app-ul deschis și Bluetooth în fundal. (Alex)
- 2026-12-12: prietenia devine reciprocă și pe grup: dacă A îl adaugă pe B, B îl are automat pe A; dacă C se adaugă cu cineva din grup, toți devin prieteni între ei. Se face printr-un mesaj nou `friend` prin mesh (dashboard-ul îl ignoră). Înlocuiește „fără grupuri” din decizia din 2026-12-09. (Alex)
- 2026-12-12: cu app-ul deschis, poziția se trimite la 0,5 s (în loc de 3 s), iar săgeata și distanța se recalculează tot la 0,5 s. În fundal rămâne regula de Bluetooth (la mișcare ~25 m + semn de viață la 5 min). (Alex)
- 2026-12-12: comutator UWB / GPS în app, implicit UWB. Pe UWB se arată doar măsurătorile UWB (departe: „prea departe pentru UWB”); pe GPS doar GPS + busolă. Comutatorul „GPS real” (poziții simulate) rămâne. (Alex)
- 2026-12-12: comutatorul UWB / GPS se scoate. Revine regula automată: UWB când prietenul e la câțiva metri, altfel GPS + busolă. Înlocuiește decizia de mai sus. (Alex)
- 2026-12-12: harta gășcii se calculează pe gateway (Mac). Telefoanele trimit `pos` la 1 s; gateway-ul ține ultima poziție a fiecărui telefon (cele mai vechi de 10 s ies), pune mijlocul grupului în centru, nordul sus, normalizează între -1 și 1 după cel mai îndepărtat telefon și trimite la 1 s înapoi prin mesh un mesaj nou `map` cu `points: [{id, x, y}]` (`x` spre est, `y` spre nord) și `scale` (metri pentru 1). Toate telefoanele văd aceeași hartă în Gașca; fără hartă proaspătă (5 s) revine radarul. „GPS real” pornit implicit. Dashboard-ul ignoră `map`. (Alex)
- 2026-12-12: harta gășcii folosește UWB. La `pos`, telefonul trimite opțional `ranges: {id: metri}` (distanțele UWB până la prieteni). Gateway-ul face forma din distanțele UWB (GPS doar pentru perechile fără UWB), o rotește spre nord după GPS doar când grupul e clar mai mare decât eroarea GPS (altfel păstrează orientarea de dinainte), o netezește și trimite tot `map`. Pe telefon distanța e UWB-ul măsurat direct, altfel „~” + distanța de pe hartă. (Alex)

## Întrebări deschise
- Cine ia pitch-ul?
