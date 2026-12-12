# Pipeline multi-agent („Command Center”): de continuat

Branch: `adi/agent-pipeline`, pornit din `main`. Început de Adi pe 2026-12-12; îl continuă Dani.

## Ce e gata
- Pe `main`:
  - agentul HR: `src/lib/staff.js`, `src/HrPanel.tsx`, `server/hr-agent.mjs` cu ruta `/hr/recommend`;
  - chatul din Analiză: `src/AnalyticsChat.tsx`, `src/lib/askContext.js`, ruta `/analytics/chat`.
- Pe branch-ul ăsta, doar `src/lib/pipeline.js` (logica pură, scrisă înainte de oprire, **netestată și nefolosită încă**):
  - `perceive`, `remember` (istoric de 6 snapshot-uri), `forecastZones` (trend + concert care începe), `escalationLabel`;
  - `localDispatch` și `localCritique` (rezervele fără AI);
  - `runCycle` (rulează cei 5 pași și raportează fiecare pas prin `onUpdate`);
  - `approvedActions`, `decide`, `pipelineStats`, `costOf`.
  - Citește-l întâi, apoi scrie testele.
- `npm test` (26 trec) și `npm run build` trec pe branch-ul ăsta.

## Ideea
Un ciclu la fiecare 30 s, plus butonul „Rulează acum”; ciclul nu rulează cât timp e activă reluarea:

1. **Percepție** (local): `staffingSnapshot` din `staff.js`. Rezumat de forma „22 zone · 50.000 oameni · 1 SOS”.
2. **Prognoză** (local, fără AI): pentru fiecare zonă estimează câți oameni vor fi peste 10 min.
   - Pornește de la trendul liniar pe ultimele 6 snapshot-uri.
   - Adaugă un plus la scenele care au un set în următoarele 30 de min (`program` din `history.js`).
   - Scoate lista zonelor care urcă, de exemplu „Scena A: Aglomerat → Pericol în ~10 min”.
3. **Dispecer**: `POST /hr/recommend` cu snapshot și prognoză. Fără server se folosește `localDispatch`.
4. **Critic**: `POST /hr/critique` cu `{snapshot, forecast, actions}`. Haiku dă pentru fiecare acțiune `{index, verdict: "aprobat"|"respins", reason}`. Fără server se folosește `localCritique`.
   - Respinge mutările din zone cu SOS sau cu prognoză Risc/Pericol.
   - Respinge mutările mai mari decât surplusul zonei.
5. **Om**: Aprobă / Respinge în panoul HR, doar pentru acțiunile aprobate de Critic.

Regulă: **tot ce apare pe ecran trebuie să ruleze de fapt.**

## De făcut, în ordine
1. **`src/lib/pipeline.test.js`**, rulat cu `node --test`, cu teste pentru:
   - trendul din `forecastZones`, inclusiv plusul de la concert;
   - regulile din `localCritique`;
   - `runCycle` cu `recommend` / `critique` false, pentru varianta cu AI și pentru varianta de rezervă.
2. **Server (`server/hr-agent.mjs`)**:
   - la `/hr/recommend`: acceptă `forecast` în body și pune-l în prompt; returnează `usage` (`input_tokens`, `output_tokens`) și `ms` când răspunde AI-ul, `null` când răspund regulile;
   - rută nouă `/hr/critique`, cu același client, același timeout, același CORS și aceeași validare; verifică indicii; la eroare sau fără cheie răspunde 503, iar clientul trece pe `localCritique`;
   - `/analytics/chat` rămâne neschimbat.
3. **`src/usePipeline.ts`**, un hook folosit o singură dată în `App.tsx`:
   - păstrează istoricul și ultimele 20 de cicluri, are timer de 30 s și „Rulează acum”, se oprește la reluare;
   - **scoate bucla proprie din `HrPanel.tsx`**, ca AI-ul să fie chemat o singură dată pe ciclu.
4. **`HrPanel.tsx`**:
   - primește acțiunile aprobate din ciclul curent (`approvedActions`);
   - fiecare card are badge-ul „✓ Critic” și butonul „Vezi raționamentul”, care te duce în tabul Agenți la ciclul respectiv;
   - Aprobă / Respinge apelează `decide` și `applyAction`.
5. **Tab nou „Agenți”**, de exemplu `src/Agents.tsx`, lângă Hartă și Analiză în `App.tsx`:
   - **Graficul**, cu 5 noduri de la stânga la dreapta: Percepție → Prognoză → Dispecer → Critic → Om. Criticul se desenează ca o buclă de verificare peste Dispecer.
     - Fiecare nod are icon lucide, nume, rol și o stare scrisă (nu doar culoare).
     - Mai are badge cu sursa (AI / Local / Reguli), latența și costul. La nodurile cu AI scrie „Haiku 5.5”.
     - Nodul care lucrează pulsează. Pe legătură apare rezumatul pasului, de exemplu „3 acțiuni” sau „2 aprobate · 1 respinsă”.
     - Folosește SVG sau flex, fără o librărie nouă.
   - **Bara cu cifre**:
     - cicluri, timp mediu și cost total (`pipelineStats`);
     - câte acțiuni au fost propuse, câte a aprobat Criticul și câte omul.
   - **Jurnalul de decizii**, cu ciclurile de la cel mai nou:
     - un rând de forma „Ciclul #12 · 15:42:10 · 8,3 s”, care se deschide;
     - pentru fiecare pas: ce a primit, ce a decis și de ce;
     - acțiunile respinse de Critic apar tăiate, cu eticheta „Respins de Critic” și motivul;
     - deciziile omului;
     - comutatorul „Date brute” arată JSON-ul într-un `<pre>`.
   - Click pe un nod evidențiază pasul lui din ultimul ciclu.
   - Accesibilitate: butoane cu nume, focus vizibil, `aria-live="polite"` pe rezumatul ultimului ciclu, `prefers-reduced-motion` respectat (fără puls, doar text).
6. **Verificare**:
   - `npm test` și `npm run build`;
   - serverul pornit fără cheie răspunde curat la `/hr/critique`;
   - o privire în browser pe tabul Agenți și pe panoul HR.
   - Apoi commit și, cu aprobare, merge în `main`.

## Cum rulezi
```bash
cd dashboard-nibiru && npm install
```
```bash
npm run dev
```
```bash
ANTHROPIC_API_KEY=... npm run ai
```
- Al treilea e opțional: fără el totul merge pe reguli locale.
- Cheia nu se pune în fișiere și nu ajunge în git.
- Modelul e `claude-haiku-5-5`, cu `effort: "low"`; timeout 20 s pe server și 25 s în panou.

## De nu atins
- `src/lib/sim.js` e zona lui Alex.
- Formatul mesajelor din mesh și gateway-ul.
