# Dashboard PingPack

Modulele ES nu se încarcă din `file://`, așa că pagina se servește local (merge fără internet):

```bash
cd dashboard
python3 -m http.server 8000
```

- `http://localhost:8000/`: modul live, se conectează la gateway pe `ws://localhost:8787` și reîncearcă la 2 s.
- `http://localhost:8000/?test`: încarcă în plus mesajele din `test-data.js` (heatmap cu celule vizibile și ascunse, 2 SOS, unul trimis de două ori).

Panoul „Staff” (`staff.js`) arată agenții simulați pe hartă (pătrat = pază, cerc = medici, triunghi = curățenie, gol = în misiune), oamenii și staff-ul pe zone față de normă și recomandările de mutare. **Aprobă** trimite ordinul (`trimis` → `livrat` → `confirmat`), apoi agentul pleacă spre zona nouă. Algoritmul e în `staffing.js`, textul recomandării în `move-text.js`, iar livrarea simulată a ordinelor (`sendOrder` / `onAck`) în `staff-simulator.js`, care va fi înlocuit de mesh. Verificare: `node dashboard/staffing.test.js`.

Comutatorul Live / Simulator golește harta și alertele. Simulatorul (`simulator.js`) livrează mesajele prin aceeași funcție `receive` ca WebSocket-ul.

## Aglomerație și prognoză

- `crowd.js` (fără DOM): pragurile Fruin în pers/m² (`COMFORTABLE_DENSITY` 2, `RISKY_DENSITY` 4, `CRUSH_DENSITY` 5), scala de culoare verde → roșu închis, prognoza și textul alertei.
- Densitatea = telefoane × `PEOPLE_PER_PHONE` / m². Nu toată lumea are app-ul, deci un telefon ține loc de 100 de oameni (1% adopție). Suprafața vine din `SQUARE_METERS_PER_PIXEL` (`festival.js`, ~0,63 m²/pixel).
- Zonele cu nume sunt în `festival.js` (`NAMED_ZONES`). Zonele și celulele cu sub 5 telefoane rămân ascunse (`K_ANONYMITY`).
- `crowd-panel.js` ia o probă de densitate pe zonă la 5 s și păstrează ultimele 3 minute. Panta vine din regresie liniară, dar numai după cel puțin 1 minut de istoric. Prognoza e densitatea de acum + pantă × 5 min. Alerta apare când zona e deja peste prag sau îl atinge în următoarele 5 minute.
- Simulatorul cheamă un „concert” la 20 s după pornire, apoi la fiecare 10 min: 60% din oameni pleacă spre fața scenei principale. Alerta apare după ~1 min, iar pragul e atins după ~5 min.

Textul alertei îl scrie o singură funcție, `describeCrowdRisk(insight)`. Acum e un șablon; mai târziu o poate înlocui un model de limbaj. Forma lui `insight` (din `assessCrowd`):

```js
{
  zone: "Fața scenei principale",
  density: 3.2,           // pers/m² acum
  forecastDensity: 6.2,   // pers/m² estimat peste forecastMinutes
  forecastMinutes: 5,
  crushDensity: 5,        // pragul de pericol
  secondsToCrush: 180,    // 0 = deja peste prag, null = nu crește
  atRisk: true,           // pragul e atins în orizontul de prognoză
}
```

Test pentru prognoză, culori și text:

```bash
cd dashboard
node --test crowd.test.js
```

## Cozi la bar și WC

Panoul „Cozi” estimează timpul de așteptare la fiecare punct de serviciu (bar, WC, alt punct). Adaugi un punct cu click pe hartă sau cu „Adaugă punct”, îl muți trăgându-l, cu săgețile (Shift pentru pas mare) sau cu „Mută pe hartă”, iar Enter pe punct îl editează. Punctele și factorul de eșantionare („Au app-ul: 1 din N”) se salvează în `localStorage`.

Estimarea (`queues.js`, fără DOM, refolosibilă în app): telefoanele din rază minus fondul de trecători (densitatea din inelul dintre rază și dublul ei), înmulțit cu N, netezit în timp; așteptarea = coada / capacitate. Textul de recomandare vine din `describeQueues`. Test: `node --test queues.test.js`.

În simulator, o parte din oameni merg la un punct de serviciu și stau la o coadă servită în ritmul capacității; dacă așteptarea depășește răbdarea lor, aleg altceva. Valul de cerere urcă și coboară la ~6 minute.
