# PingPack iOS

## Prima dată
1. Xcode instalat + `sudo xcode-select -s /Applications/Xcode.app`
2. `cp Config/Signing.example.xcconfig Config/Signing.xcconfig` și pui Team ID-ul tău
   (Xcode → Settings → Accounts → Apple ID → Personal Team).
3. `open PingPack.xcodeproj`, alegi iPhone-ul sus și apeși ▶︎ (Cmd+R).
4. Pe telefon: Developer Mode pornit (Settings → Privacy & Security), apoi
   Settings → General → VPN & Device Management → Trust pentru Apple ID-ul tău.

## Reguli
- Sursa adevărului e `project.yml`. Fișierele `.swift` noi le pui în `PingPack/` (app iOS),
  `PingPackGateway/` (app macOS) sau `PingPackKit/Sources/PingPackKit/` (logica comună) și intră
  automat în build. Dacă schimbi `project.yml` (Info.plist, setări, target-uri noi):
  `brew install xcodegen && xcodegen generate`, apoi faci commit și la `PingPack.xcodeproj`.
- `Signing.xcconfig` nu intră în git. Bundle ID-ul e `ro.pingpack.app.<TeamID>`,
  deci fiecare are bundle ID-ul lui. Gateway-ul macOS are `ro.pingpack.gateway.<TeamID>`.
- Testele pachetului: `swift test --package-path PingPackKit`.
