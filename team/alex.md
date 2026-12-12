# Alex

_Actualizat: 2026-12-12_

## În lucru
- Am unit `adi/agent-pipeline` în `main` local (2026-12-12): serverul AI (`dashboard-nibiru/server/hr-agent.mjs`, pornit cu `npm run ai`), logica pipeline-ului de agenți, staff, chatul din Analiză și tabul Agenți. 37 de teste trec, build ok. `npm test` nu merge pe Node 23 (primește folder); merge `node --test src/lib/*.test.js`. Neîmpins.
- Propuse, nepornite: GPS mereu pornit (fără comutator) și mesaj la cod QR respins. Test pe telefoane pentru T14, T15 și T18.
- Plan tehnic pentru demo, executat de un agent orchestrator: `docs/plan-tehnic.md` + `.claude/agents/` (orchestrator, swift-dev, web-dev, reviewer). Swift 6, iOS 17, reguli de cod comune (fără comentarii, fără linii inutile).
- Contract de mesaj final pentru demo (vezi „Decizii” în PLAN.md): `jump_times` în loc de `ttl`, fără `heading`, `group`, UWB. Săgeata se calculează din poziții + busolă. Dezvoltarea pornește task cu task, cu aprobarea mea după fiecare.
- **Totul e pe `main`** (Alex a dat merge la `t7-onwards` pe 2026-12-12): T1–T8, T10, T11 și T12.
  - T8: săgeata și distanța spre prieteni pe iPhone, din GPS sau din poziții fixe per nod, cu `pos` la 5 s.
  - T10: gateway-ul pe Mac (`PingPackGateway`), care intră în mesh ca `MAC` și trimite mesajele la dashboard pe `ws://localhost:8787`.
  - T12: simulatorul din dashboard, cu 1000 de oameni și SOS-uri rare, la 60 fps.
  - T5, T7, T8 și T10 n-au fost încă testate pe telefoane. Testul cap-coadă e SOS A → B → C → MAC → dashboard, plus săgeata și comutatorul real. După el rămâne T13 (repetiția demo-ului).
- Brainstorming arhitectură pentru produsul real (fundal pe iOS/Android): `docs/arhitectura-reala.md`.
- Test pe iPhone 16 Pro: ecran demo în `ContentView.swift` (radar animat, buton Ping cu haptic, info telefon).

## Făcut
- Harta gășcii din UWB (2026-12-12): telefoanele pun distanțele UWB în `pos` (`ranges`), gateway-ul (`GroupLayout`) face forma din ele, GPS doar unde nu e UWB și pentru nord, cu netezire și scară cu margine; Gașca fără busolă (nordul sus). Loguri în gateway (`PingPack`/`positions`). 40 de teste trec, build iOS + gateway ok; netestat pe telefoane.
- Harta gășcii calculată pe gateway (2026-12-12): telefoanele trimit `pos` la 1 s, gateway-ul trimite înapoi la 1 s mesajul `map` (mijlocul grupului în centru, nordul sus, normalizat -1…1 + `scale` în metri), iar Gașca desenează harta (`GroupMapView`), cu radarul ca rezervă când nu vine harta. Fereastra gateway-ului arată ce pleacă. „GPS real” pornit implicit. Rotația de 90° CCW anulată. 37 de teste trec, build iOS + gateway ok; netestat pe telefoane. Atinge `HomeScreen.swift` (zona lui Adi).
- Comutatorul UWB / GPS (T19) scos (2026-12-12): app-ul alege iar singur, UWB de aproape și GPS + busolă de departe, cu radarul mereu vizibil, pe design-ul lui Adi. Build iOS ok; netestat pe telefoane.
- Build iOS reparat (2026-12-12): merge-ul `ui` pierduse T19 în ecranele noi (`HomeScreen`, `FriendsList`, `FriendCompass`). Am pus la loc comutatorul UWB / GPS peste design-ul lui Adi (radar doar pe GPS, texte „prea departe pentru UWB”). Build iOS + gateway ok, 33 de teste trec; netestat pe telefoane.
- T19 (2026-12-12): comutator UWB / GPS în Setări demo, implicit UWB. Pe UWB doar măsurători UWB (departe: „prea departe pentru UWB”, fără săgeată fără direcție); pe GPS doar GPS + busolă. Pentru demo cu săgeată: iPhone 13 (UWB cu direcție fără cameră) e telefonul care caută. Netestat încă pe telefoane.
- T18 (2026-12-12): cu app-ul deschis, `pos` pleacă la 0,5 s și lista + săgeata se recalculează la 0,5 s; tokenurile UWB rămân la 3 s, fundalul neschimbat. 33 de teste trec; netestat încă pe telefoane.
- T15 (2026-12-12): prietenie reciprocă și pe grup. Mesaj nou `friend` (`friends`, `name`) trimis la schimbare și la 20 s; dacă B îl adaugă pe A, A îl are automat pe B; cine se leagă de un membru intră în tot grupul. Ștergerea ține (nu revine prin grup). 33 de teste trec; netestat încă pe telefoane.
- T14 (2026-12-12): fără topologie simulată. Comutatorul Simulată / Reală a dispărut din app și din gateway; telefoanele se conectează cu oricine e în rază (Multipeer cu app-ul deschis, Bluetooth în fundal). 27 de teste trec; netestat încă pe telefoane.
- T12 (2026-12-08): simulatorul din dashboard. 1000 de oameni se mută între zonele festivalului și fiecare trimite `pos` la 5 s; din când în când apare câte un SOS (la 20–50 s). Merge la 60 fps în Chrome. Comutarea pe Live golește harta.
- T10 (2026-12-08): gateway macOS. Intră în mesh ca `MAC`, cu server WebSocket pe `localhost:8787`, doar loopback. Fereastra arată starea serverului, dashboard-urile conectate, vecinii, ultimele 10 mesaje și comutatorul de topologie. Are Info.plist cu Local Network + Bonjour. Testat local cu clienți WebSocket; netestat încă cu telefoane.
- T8 (2026-12-08): poziție și săgeată. `Coordinate` (haversine, bearing) și `ContinuousAngle` în `PingPackKit`, `Positioning` cu GPS + busolă sau poziție simulată, `pos` la 5 s, săgeată și distanță spre fiecare prieten. 18 teste trec; netestat încă pe telefoane.
- T7 (2026-12-08): UI iOS cu alegerea nodului A/B/C, vecini, prieteni („acum X s”), buton SOS, banner SOS cu traseul, comutator simulată / reală, ecran mereu aprins. Poziții fixe per nod până la T8. Build ok; netestat încă pe telefoane.
- T6 (2026-12-08): `MeshNode` (`@Observable`, `@MainActor`) în `PingPackKit`, cu `neighbors`, `friends`, `sosAlerts`, `topology`, `send(.sos/.pos)` și `run(onDelivery:)` pentru gateway. Test cu 3 noduri în memorie: SOS A → B → C, fără duplicate. 14 teste trec.
- T5 (2026-12-08): `MultipeerTransport` în `PingPackKit`. Invită doar nodul cu ID mai mare, timeout 10 s, watchdog 15 s, reconectare la 3 s, topologia aplicată la invitație, primire și trimitere, `MCPeerID` persistat, loguri `PingPack`/`transport`. Build ok; netestat încă pe telefoane.
- T4 (2026-12-08): `Topology` în `PingPackKit`, cu tabelul demo `A: [B]`, `B: [A, C]`, `C: [B, MAC]`, `MAC: [C]` și modurile simulat / real. 12 teste trec.
- T3 (2026-12-08): `FloodRouter` în `PingPackKit`. Ignoră duplicatele (ține minte ultimele 1024 de `msgId`) și mesajele proprii, scade `jump_times` la fiecare retransmitere, adaugă nodul în `path`. 8 teste trec.
- T2 (2026-12-08): `Message` în `PingPackKit`, JSON exact pe contractul din §3 (`msgId`, `jump_times`, `type`, `id`, `path`, `lat`, `lon`, `ts`). 3 teste trec.
- T1 (2026-12-08): proiectul iOS e pe Swift 6, cu pachetul `PingPackKit` (are target de teste) și target-ul macOS `PingPackGateway`, fără sandbox. Info.plist are cheile pentru Local Network, Bonjour și locație. Build iOS + macOS și `swift test` trec. Verificat de Alex: se instalează pe iPhone, gateway-ul pornește pe Mac.
- T11 (2026-12-08): dashboard în `dashboard/`, offline, fără build. Are hartă SVG, heatmap pe celule (celulele cu mai puțin de 5 oameni sunt ascunse), alerte SOS cu traseul, WebSocket `ws://localhost:8787` și comutator live / simulator. Date de test: `?test`. Pornire: `cd dashboard && python3 -m http.server 8000`.
- Fișierele `.md` (CLAUDE, README, team/, docs/) și config-urile (`.xcconfig`, `project.yml`) se văd acum în Xcode (prin `fileGroups` în `project.yml`, nu intră în build).
- Boilerplate iOS în `ios/` (SwiftUI, iOS 17+, XcodeGen). Detalii în `ios/README.md`. Compilează (BUILD SUCCEEDED pe simulator).

## Blocat
-

## Am nevoie de la
- Daniel, Adi: cine ia pitch-ul?
- Daniel, Adi: citiți `docs/arhitectura-reala.md`. Propun noduri (terminale de plată, staff, opțional ESP32) pentru varianta finală; atinge decizia „fără hardware”, hai să discutăm.
