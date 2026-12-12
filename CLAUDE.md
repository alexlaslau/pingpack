# PingPack: instrucțiuni pentru agenți

PingPack = companion offline pentru festivaluri: îți găsești grupul fără internet. App iOS (SwiftUI + MultipeerConnectivity, flood mesh) + dashboard web pentru organizator. Fără hardware. Echipa: Daniel, Adi, Alex.

## Coordonare echipă (obligatoriu)
- La începutul sesiunii (hook-ul face deja `git pull`): citește `team/PLAN.md` și TOATE fișierele din `team/`. Spune-i pe scurt omului cu care lucrezi la ce sunt ceilalți și ce e blocat.
- Întreabă omul cu care lucrezi cum îl cheamă dacă nu știi deja (daniel / adi / alex). Scrii DOAR în `team/<nume>.md`.
- Nu modifica fișiere din zona altcuiva (vezi „Zone” în `team/PLAN.md`) fără să întrebi întâi.
- După fiecare task terminat sau la fiecare schimbare de direcție: actualizează `team/<nume>.md` (În lucru / Făcut / Blocat / Am nevoie de la), apoi:
  `git add team/<nume>.md && git commit -m "status: <nume>" && git pull --rebase`, apoi `git push` DOAR după ce omul aprobă (vezi mai jos).
- Deciziile care afectează toată echipa (protocol, format mesaje, API, nume) se trec în `team/PLAN.md` la „Decizii”, cu data și cine a decis.
- Commit-uri mici și dese; `git pull --rebase` înainte de fiecare push (cu permisiune).

## Push (obligatoriu)
- NICIUN agent nu dă `git push` (nici `push -f` / `--force` / `--force-with-lease`) fără să ceară permisiunea explicită a omului cu care lucrează, de fiecare dată. Aprobarea pentru un push nu se extinde la următorul.
