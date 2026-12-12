# PingPack: plan tehnic pentru demo

_Alex, 2026-12-08. Planul pe care îl execută agentul `orchestrator` (`.claude/agents/orchestrator.md`)._

Scop: **doar demo-ul** din `team/PLAN.md` (scenariul de ~2 min). Tot ce nu servește scenariul iese din plan. Build-ul e pe 12–13 decembrie; ținta e SOS A → B → C → Mac → dashboard funcțional înainte de build, ca acolo doar să-l rodăm.

## 1. Reguli de cod (pentru toți agenții, fără excepție)

Generale:
- **Fără comentarii**, nicăieri: nici `//`, `///`, `/* */` în Swift, nici `//` / `<!-- -->` în web, nici în `.xcconfig`. Codul se explică prin nume.
- **Fiecare linie trebuie să fie necesară.** Înainte de a o scrie, te întrebi dacă merge fără ea; dacă da, n-o scrii. La review, orice linie scoasă fără să se schimbe comportamentul e un defect.
- **Fără cast-uri inutile**: niciun `as`, `as?`, `as!`, `Double(x)`, `String(x)` dacă tipul e deja cel corect sau poate fi dedus.
- **Funcții helper doar când numesc un concept** sau elimină duplicare reală. Un helper folosit o dată care doar împachetează un apel e inutil și iese.
- Fără cod mort, fără parametri nefolosiți, fără „pentru mai târziu”. Fără dependențe externe (nici SPM, nici npm) dacă nu sunt indispensabile.
- Fără `print` lăsat în cod. Pentru stările de transport folosim `Logger` din `os`, doar unde ajută la depanare pe telefon.

Swift / iOS:
- **Swift 6 language mode**, strict concurrency complet, iOS 17 minim, macOS 14 minim pentru gateway.
- Urmăm [Swift API Design Guidelines](https://www.swift.org/documentation/api-design-guidelines/): nume clare la locul de folosire, verbe pentru acțiuni, substantive pentru valori.
- `struct` și `enum` implicit; `final class` doar când e nevoie de identitate (delegate-uri Apple, model observabil). `actor` pentru stare partajată între task-uri.
- Starea pentru UI: `@Observable` + `@MainActor`. Fără `ObservableObject`, fără `@Published`, fără Combine.
- Concurență: `async/await`, `AsyncStream` pentru evenimente din delegate-uri. Fără `DispatchQueue`, fără completion handlers noi. `@unchecked Sendable` doar dacă tipul e efectiv thread-safe și nu există altă cale.
- `let` peste `var`; `private` implicit, se lărgește doar la nevoie. Fără `!`, `try!`, `as!`. Fără singleton-uri: dependențele intră prin `init`.
- Protocol doar unde avem cel puțin două implementări reale (ex. `Transport`: Multipeer + în memorie pentru teste).
- View-uri SwiftUI mici și compuse; logica stă în model, nu în `body`.
- Teste cu **Swift Testing** (`@Test`, `#expect`) pentru logica pură. UI-ul și Multipeer se verifică pe telefoane.

Web (dashboard + simulator):
- HTML + CSS + JavaScript cu module ES, fără build step și fără framework. Merge deschis direct din fișier sau servit de gateway, **fără internet** (nicio resursă de pe CDN, nicio hartă cu tile-uri online).

## 2. Arhitectura codului

```
ios/
  project.yml                 sursa adevărului pentru proiectul Xcode (XcodeGen)
  PingPackKit/                pachet Swift local, comun pentru iPhone și Mac
    Sources/PingPackKit/
      Message.swift           contractul de mesaj (Codable, Sendable)
      FloodRouter.swift       dedup msgId, jump_times, path
      Transport.swift         protocolul de transport
      MultipeerTransport.swift
      MeshNode.swift          leagă transportul de router, @Observable
    Tests/PingPackKitTests/
  PingPack/                   app iOS (UI, locație, săgeată)
  PingPackGateway/            app macOS: intră în mesh ca „MAC”, servește WebSocket local
dashboard/
  index.html, *.css, *.js     hartă festival fictiv, heatmap, alerte SOS
  simulator.js                500–1000 de oameni virtuali, același format
```

Fluxul unui mesaj: `MeshNode.send` → `FloodRouter` (marchează `msgId` ca văzut, adaugă nodul în `path`) → `Transport` → toți vecinii conectați → la primire: `FloodRouter` decide (duplicat → ignoră; `jump_times` > 0 → retransmite o dată cu `jump_times - 1`) → UI / WebSocket.

## 3. Contractul de mesaj (aprobat 2026-12-08, Alex)


```json
{ "msgId": "uuid", "jump_times": 5, "type": "pos | sos",
  "id": "A", "path": ["A", "B"],
  "lat": 44.43, "lon": 26.10, "ts": 1765000000 }
```

- `msgId`: ID unic al mesajului; după el telefonul ignoră duplicatele.
- `jump_times`: câte salturi mai are voie să facă mesajul; scade cu 1 la fiecare retransmitere, la 0 se oprește. Expeditorul nu scade, deci cu `jump_times` 5 mesajul ajunge până la al 6-lea telefon din lanț.
- `type`: `pos` (poziția, la câteva secunde) sau `sos`.
- `id`: cine a trimis mesajul inițial (A, B, C).
- `path`: telefoanele prin care a trecut mesajul; fiecare își adaugă numele, inclusiv expeditorul și gateway-ul. Așa se vede traseul A → B → C → MAC.
- `lat`, `lon`: poziția expeditorului (reală sau simulată).
- `ts`: momentul trimiterii, în secunde Unix.
- `type: friend` (2026-12-12): câmpuri opționale `friends` (lista de prieteni a expeditorului) și `name` (numele lui). Dashboard-ul îl ignoră.
- Fără topologie simulată (decizia din 2026-12-12): telefoanele se conectează cu oricine e în rază, iar traseul afișat e cel real.
- Săgeata, pe telefon: unghiul spre prieten față de nord (din cele două poziții) minus unghiul telefonului față de nord (`magneticHeading` din busolă). Distanța: din aceleași două poziții. Rotația ia mereu drumul cel mai scurt (fără rotire întreagă la 359° → 0°), iar busola are prag (`headingFilter`) ca să nu tremure.
- Dashboard-ul primește `pos` doar agregat pe celule (k-anonimitate, celule cu < 5 oameni ascunse); poziția exactă apare doar la `sos`.

## 4. Task-uri

Stare: `de făcut` / `în lucru` / `gata` / `așteaptă om`. Orchestratorul actualizează coloana după fiecare task.

| ID | Task | Depinde de | Agent | Verificare | Stare |
|---|---|---|---|---|---|
| T0 | Echipa aprobă contractul de mesaj (§3); se trece în `team/PLAN.md` la „Decizii” | — | om | decizie scrisă | gata |
| T1 | Setup proiect: Swift 6, pachetul `PingPackKit` cu target de teste, target macOS `PingPackGateway`, chei Info.plist (`NSLocalNetworkUsageDescription`, `NSBonjourServices` cu `_pingpack._tcp` și `_pingpack._udp`, `NSLocationWhenInUseUsageDescription`), comentariile scoase din `Base.xcconfig` | — | swift-dev | `xcodegen generate`, build iOS + macOS, `swift test` | gata |
| T2 | `Message`: model + codare JSON exact pe contract | T0, T1 | swift-dev | teste round-trip pe JSON-ul din §3 | gata |
| T3 | `FloodRouter`: dedup pe `msgId` (set mărginit), scade `jump_times`, adaugă în `path`, nu retransmite mesajele proprii, aruncă la `jump_times` 0 | T2 | swift-dev | teste: duplicat, jump_times 0, lanț A→B→C | gata |
| T4 | `Topology`: tabelul de vecini, modul simulat / real | T1 | swift-dev | teste pe tabelul din §3 | gata |
| T5 | `Transport` + `MultipeerTransport`: serviceType `pingpack`, `MCPeerID` persistat, invită doar ID-ul mai mare, timeout la invitație, watchdog 15 s pe `.connecting`, evenimente prin `AsyncStream`, `Topology` aplicată la invitație și la primire | T3, T4 | swift-dev | build + test pe 2 telefoane în modul avion | așteaptă om |
| T6 | `MeshNode` (`@Observable`, `@MainActor`): peers, mesaje primite, `send(.sos)` / `send(.pos)`; transport în memorie pentru teste | T5 | swift-dev | teste cu 3 noduri în memorie, A→B→C | gata |
| T7 | UI iOS: alegi nodul (A/B/C); ecranul principal cu prieteni, buton SOS, banner SOS cu traseul, comutator topologie, `isIdleTimerDisabled`; înlocuiește `ContentView` de test | T6 | swift-dev | build + test pe 3 telefoane | așteaptă om |
| T8 | Locație + săgeată: `CLLocationManager` when-in-use, `pos` la 5 s, mod de coordonate simulate (GPS-ul nu merge în sală), săgeată și distanță spre fiecare prieten după §3 | T7 | swift-dev | test unitar pe calculul unghiului și distanței; pe telefoane: săgeata se rotește corect la întoarcere | așteaptă om |
| T10 | Gateway macOS: intră în mesh ca `MAC` (vecin doar cu C), fără sandbox, WebSocket pe `localhost:8787` (Network.framework) care trimite fiecare mesaj primit | T6 | swift-dev | `websocat` / browser primește SOS-ul trimis de pe C | așteaptă om |
| T11 | Dashboard: hartă SVG a unui festival fictiv, heatmap pe celule cu k-anonimitate, alerte SOS live cu traseul, conectare la `ws://localhost:8787`, comutator live / simulator | T0 | web-dev | deschis în browser offline, date de test | gata |
| T12 | Simulator: 500–1000 de oameni care se mișcă între scene, SOS-uri rare, același format de mesaj | T11 | web-dev | 1000 de oameni la ≥ 30 fps în dashboard | gata |
| T13 | Repetiție cap-coadă pe telefoane + Mac, modul avion; video de rezervă | T7, T8, T10, T12 | om | scenariul din `team/PLAN.md` merge de 3 ori la rând | de făcut |
| T14 | Scoatem `Topology` de tot: transporturile (Multipeer, Bluetooth, combinat), `MeshNode`, comutatoarele din app și din gateway, testele; rețeaua din memorie din teste primește un tabel de legături doar pentru teste | T6 | swift-dev | `swift test` + build iOS + build gateway; niciun `Topology` rămas | gata |
| T15 | Prietenie reciprocă și pe grup: când A îl adaugă pe B, B îl primește automat pe A; listele de prieteni se unesc pe grup (A–B + C → toți trei), printr-un mesaj nou `friend` prin mesh, ignorat de dashboard | T14 | swift-dev | teste pe unirea listelor + build; pe telefoane: A scanează B, apoi C scanează B, toți trei se văd | așteaptă om |
| T18 | Ritm 0,5 s: poziția (`pos`) se trimite la 0,5 s cu app-ul deschis (fundalul rămâne pe regula de Bluetooth), iar lista de prieteni și ecranul cu săgeata se recalculează la 0,5 s | T15 | swift-dev | build + teste; pe telefoane: prietenul se mișcă fluid | așteaptă om |
| T19 | Comutator UWB / GPS în app, implicit UWB. Pe UWB: distanța și săgeata doar din UWB („prea departe pentru UWB” când nu prinde, fără săgeată când UWB nu dă direcția). Pe GPS: doar GPS + busolă, UWB ignorat. `pos` se trimite în continuare (dashboard). Comutatorul „GPS real” rămâne | T18 | swift-dev | build + teste; pe telefoane: pe UWB distanța cu zecimală la 1–3 m, pe GPS fără „precis” | anulat (2026-12-12, scos; revine UWB de aproape + GPS de departe, automat) |

Ordinea în care pot rula în paralel: T1 ‖ T11 la început; apoi T2 → T3 ‖ T4; apoi T5 → T6; apoi T7 ‖ T10 ‖ T12; apoi T8; apoi T13.

## 5. Cum lucrează orchestratorul

1. **Context**: citește `team/` (toate fișierele) și acest plan; află cu cine lucrează (daniel / adi / alex).
2. **Alege**: task-urile cu dependențele `gata` și starea `de făcut`. Le rulează în paralel doar dacă ating directoare diferite (`ios/` vs `dashboard/`); `project.yml` și `project.pbxproj` le atinge un singur agent odată.
3. **Zone**: dacă task-ul e în zona altcuiva (tabelul „Zone” din `team/PLAN.md`), întreabă omul înainte.
4. **Delegă**: îi dă agentului (`swift-dev` / `web-dev`) un brief complet: ID, ce face, criteriul de verificare, fișierele implicate, regulile din §1. Agentul pornește fără context, deci brief-ul nu presupune nimic.
5. **Verifică**: rulează el însuși build-ul și testele (comenzile din §6); nu se bazează pe ce raportează agentul.
6. **Review**: trimite diff-ul la `reviewer`. Dacă are obiecții, task-ul se întoarce la implementator, cel mult de 2 ori; apoi oprește și întreabă omul.
7. **Trece pe la om**: după fiecare task îi arată omului ce s-a făcut, diff-ul, build-ul, testele și verdictul review-ului, și așteaptă aprobarea. Fără aprobare nu face commit și nu pornește task-ul următor.
8. **Închide**: commit local mic (`feat(T3): flood router`), actualizează coloana Stare din §4 și `team/<nume>.md`, apoi `git pull --rebase`.
9. **Se oprește** și la orice `așteaptă om`: aprobări (T0), teste pe telefoane, orice `git push` (întotdeauna cu permisiune, de fiecare dată), decizii care schimbă contractul sau arhitectura.

## 6. Comenzi de verificare

```bash
cd ios && xcodegen generate
swift test --package-path ios/PingPackKit
xcodebuild -project ios/PingPack.xcodeproj -scheme PingPack -destination 'generic/platform=iOS Simulator' build
xcodebuild -project ios/PingPack.xcodeproj -scheme PingPackGateway -destination 'platform=macOS' build
```

Multipeer, busola și locația nu se pot verifica în simulator: aceste task-uri se termină cu `așteaptă om` și o listă scurtă de pași de testat pe telefoane.

## 7. Ce rămâne în afara planului

UWB / Nearby Interaction, grupuri (câmpul `group`, cod sau QR), Android, BLE în fundal, nodurile din `docs/arhitectura-reala.md`, Network.framework în locul Multipeer. Intră doar printr-o decizie nouă în `team/PLAN.md`.
