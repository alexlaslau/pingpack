# Daniel

_Actualizat: 2026-12-12_

## În lucru
- Pipeline-ul de agenți „Command Center” (2026-12-12), pe `adi/agent-pipeline`, preluat de la Adi: GATA, comis local, nu e încă în `main`.
  - Ciclu la 30 s + „Rulează acum”, oprit la reluare: Percepție → Prognoză (local) → Dispecer (`/hr/recommend`, primește prognoza) → Critic (rută nouă `/hr/critique`, Haiku; fără cheie 503 → criticul local) → Om.
  - `src/usePipeline.ts` (un singur hook în `App.tsx`; bucla din `HrPanel` scoasă), `HrPanel` arată doar ce a aprobat Criticul, cu „✓ Critic” și „Vezi raționamentul”.
  - Tab nou „Agenți” (`src/Agents.tsx`): grafic cu 5 noduri și bucla Critic, cifre, jurnal de decizii cu respinsele tăiate, date brute.
  - Serverul întoarce `usage` + `ms`. 37 de teste trec (11 noi în `pipeline.test.js`), build ok, verificat în browser fără cheie (reguli). Netestat cu cheie reală: răspunsurile Haiku la `/hr/critique`.
- Stabilim zonele (cine ia ce).

## Făcut
- Repo + coordonare agenți (CLAUDE.md, team/).
- Decizii: totul pe telefon, iOS nativ, flood mesh, scenariu demo (vezi PLAN.md).

## Blocat
-

## Am nevoie de la
- Adi, Alex: alegeți zona din PLAN.md și treceți-vă în tabel.
