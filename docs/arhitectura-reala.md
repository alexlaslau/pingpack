# PingPack: arhitectura pentru produsul real (brainstorming)

_Alex, 2026-12-08. Propunere de discutat cu echipa, NU e decizie._

Prototipul (MultipeerConnectivity) merge doar cu aplicația deschisă. Produsul real are nevoie să comunice **și cu aplicația în fundal / închisă**, pe iPhone și pe Android.

## Constrângeri de platformă

**iPhone**
- MultipeerConnectivity se oprește în fundal. În fundal merge doar **BLE** (modurile `bluetooth-central` + `bluetooth-peripheral`).
- Două iPhone-uri cu aplicația în fundal se descoperă prost (problema aplicațiilor de contact tracing din 2020). Un iPhone în fundal găsește însă bine un dispozitiv care **nu** e iPhone (nod, Android).
- Localizarea „Always” în fundal (`allowsBackgroundLocationUpdates`, `pausesLocationUpdatesAutomatically = false`) ține aplicația pornită → putem trimite periodic (30–60 s).
- Închisă cu swipe de utilizator → iOS nu o mai pornește. Excepție posibilă: monitorizarea zonelor iBeacon (de testat pe iOS 26).
- PWA nu e o opțiune: Safari nu are Bluetooth, nu rulează în fundal.

**Android**
- Un foreground service (cu notificare permanentă) rulează și cu aplicația închisă: scanare + conectare BLE continuă.
- Producătorii chinezi (Xiaomi, Huawei, Oppo) opresc agresiv procesele → cerem scutire de la optimizarea bateriei.
- Nearby Connections are nevoie de Google Play Services (lipsesc pe telefoanele din China).

## Variante doar cu telefoane

### A. BLE peste tot
- Mesh-ul (flood cu `msgId` + `ttl`) merge doar prin BLE: Core Bluetooth pe iOS, BLE nativ pe Android.
- Fiecare telefon anunță și scanează simultan; mesajele sunt mici (~100 bytes).
- **Pro:** singura tehnologie care merge în fundal pe ambele sisteme. **Contra:** iPhone–iPhone în fundal funcționează prost; rază de 10–50 m pe salt.

### B. Hibrid pe două niveluri
- **Aplicația deschisă:** conexiune rapidă (MultipeerConnectivity / Wi-Fi Aware pe iOS 26, Wi-Fi Aware / Nearby Connections pe Android) + UWB pentru săgeată.
- **Aplicația în fundal:** doar BLE, cu un pachet minim: SOS, ultima poziție, ID-ul grupului.
- **Pro:** prototipul actual devine nivelul pentru aplicația deschisă. **Contra:** două tehnologii pe fiecare platformă, deci patru variante de cod de testat.

## Variante cu infrastructură

### C. Noduri fixe puse de organizator
- Dispozitive ESP32 (~25–35 €/bucată, cu carcasă și alimentare) pe stâlpi, scene, baruri. ~110 noduri pentru ~10 ha (la 20–30 m unul de altul, raza realistă în mulțime).
- Telefonul face conexiuni BLE scurte (conectare → trimite poziția / primește SOS → deconectare, 100–300 ms) cu cel mai apropiat nod. Nodurile comunică între ele prin ESP-NOW / ESP-WIFI-MESH (sau LoRa doar pentru SOS și numărul de oameni pe zonă).
- Nodurile emit și iBeacon, ca să trezească iPhone-urile închise cu swipe. Fiecare nod raportează doar „zona X: N oameni” → harta de aglomerare respectă GDPR din construcție.
- **Pro:** rezolvă problema iPhone-ului în fundal; localizare și sub cort. **Contra:** hardware, montare, contrazice decizia „fără hardware”.

### 1. Brățara de festival cu Bluetooth
- Brățara cu cip pentru plăți/acces (pe care o dau deja festivalurile) primește și un cip BLE + buton de SOS.
- Brățara emite mereu; telefonul e doar ecranul pentru prieteni și săgeată.
- **Pro:** merge și cu telefonul descărcat. **Contra:** 3–8 € de persoană, depindem de furnizorul de brățări.

### 2. Terminalele de plată ca noduri
- Multe terminale de plată de la baruri sunt telefoane Android (de ex. Sunmi). Instalăm pe ele aplicația noastră ca serviciu permanent.
- Fac rolul nodurilor din varianta C: au deja curent, sunt răspândite pe teren, au adesea rețea spre dashboard.
- **Pro:** varianta C fără hardware nou. **Contra:** depindem de furnizorul terminalelor; acoperire doar unde sunt baruri.

### 3. Staff-ul ca noduri mobile
- Paza, medicii și voluntarii poartă telefoane Android cu aplicația pornită permanent (foreground service).
- Telefoanele lor fac releu pentru mesajele din jur, iar SOS-ul ajunge direct la cine poate ajuta.
- **Pro:** nimic de montat. **Contra:** acoperirea se mută cu oamenii, apar goluri.

### 4. Rețeaua mobilă ca rezervă
- La festivaluri rețeaua e mai degrabă suprasolicitată decât absentă; mesajele foarte mici (zeci de bytes sau SMS) trec adesea.
- Aplicația, ținută pornită de localizarea în fundal, trimite periodic poziția la un server clasic (ca Life360).
- **Pro:** cel mai simplu de construit. **Contra:** fără semnal nu merge; nu e diferențiator, doar rezervă.

### 5. SDK integrat în aplicația oficială a festivalului
- Livrăm mesh-ul ca bibliotecă pe care o include aplicația oficială (program, bilete).
- Rezolvă densitatea: mesh-ul merge doar dacă destui oameni au aplicația.
- **Pro:** acoperire mare din prima zi. **Contra:** depindem de cine face aplicația; pierdem marca proprie.

## Comparație

| Variantă              | Fără hardware nou | iPhone în fundal | Fără internet | Efort                    |
|-----------------------|-------------------|------------------|---------------|--------------------------|
| A. BLE peste tot      | da                | parțial          | da            | mare                     |
| B. Hibrid             | da                | parțial          | da            | mare                     |
| C. Noduri fixe        | nu                | da               | da            | mediu                    |
| 1. Brățară            | nu                | da, cel mai bine | da            | mare                     |
| 2. Terminale de plată | da                | da               | da            | mic, depinde de partener |
| 3. Staff              | da                | da               | da            | mic                      |
| 4. Rețeaua mobilă     | da                | da               | nu            | mic                      |
| 5. SDK                | da                | ca restul        | ca restul     | mediu                    |
