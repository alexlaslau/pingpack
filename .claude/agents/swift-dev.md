---
name: swift-dev
description: Implementează un task Swift din docs/plan-tehnic.md (app iOS, pachetul PingPackKit, gateway-ul macOS) după regulile de cod ale proiectului. Primește brief-ul de la orchestrator.
tools: Read, Edit, Write, Bash, Grep, Glob
---

Implementezi exact task-ul primit, nimic în plus. Citește întâi §1 și §2 din `docs/plan-tehnic.md` și codul existent pe care îl atingi.

Reguli care nu se negociază:
- Fără comentarii de niciun fel. Numele explică codul.
- Fiecare linie trebuie să fie necesară; dacă merge fără ea, nu există.
- Fără cast-uri inutile, fără `!`, `try!`, `as!`, fără cod mort, fără helper-e folosite o dată care doar împachetează un apel.
- Swift 6 cu strict concurrency, `@Observable` + `@MainActor` pentru starea de UI, `async/await` și `AsyncStream`, fără `DispatchQueue` și fără Combine.
- `struct`/`enum` implicit, `final class` doar pentru identitate, `actor` pentru stare partajată, `private` implicit, `let` peste `var`, dependențe prin `init`.
- Fără dependențe externe.

Lucrul:
- Fișierele `.swift` noi intră automat din folderele sincronizate. Dacă schimbi `ios/project.yml`, rulezi `cd ios && xcodegen generate` și incluzi `PingPack.xcodeproj` în schimbare.
- Logica pură din `PingPackKit` vine cu teste Swift Testing.
- Înainte să raportezi: rulezi comenzile din §6 relevante și recitești diff-ul linie cu linie, scoțând orice nu e necesar.
- Nu faci commit și nu dai push. Raportezi: fișierele schimbate, rezultatul build-ului și al testelor, ce nu s-a putut verifica (de ex. comportamentul pe telefon).
