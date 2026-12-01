# 🖨️ Wifi Nyomtató

**Reklámmentes, ingyenes webes app fotók, PDF-ek és szkennelt dokumentumok nyomtatására, telefonról.**

👉 **Az app itt érhető el: [https://belltate.github.io/nyomtato/](https://belltate.github.io/nyomtato/)**

Nincs reklám, nincs regisztráció és nincs követés. A képek és a dokumentumok **sehova nem töltődnek fel**, minden a telefonon történik. A nyomtatás a telefon beépített wifis nyomtatásán keresztül megy (iPhone-on AirPrint, Androidon a rendszer nyomtatószolgáltatása), ezért a legtöbb mai okosnyomtatóval működik.

## Funkciók

### 🖨️ Nyomtató kiválasztása
- Indításkor először a nyomtatót kell kiválasztani, csak utána érhetők el a nyomtatási funkciók
- A saját nyomtatóidat név szerint veszed fel (pl. „Nappali HP”), úgy, ahogy a telefon nyomtatási ablakában látod
- Az app megjegyzi a választást, és fent a „Csere” gombbal bármikor válthatsz
- Nyomtatás előtt az előnézet emlékeztet, melyik nyomtatót válaszd a nyomtatási ablakban

> Egy weboldal biztonsági okból nem tudja magától megkeresni a wifis nyomtatókat, ezért kell a nevüket egyszer felvenni. A lista csak a te telefonodon tárolódik.

### 📷 Fotók
- Több fotó kiválasztása egyszerre a galériából
- Papírméret: A4, A5 vagy 10×15 cm-es fotópapír
- Elrendezés: 1, 2, 4, 6 vagy 9 kép egy lapon, illetve fix méretek (10×15, 13×18, 9×13 cm)
- **Igazolványkép** (3,5×4,5 cm): egy A4-es lapra 30 darab fér
- Képenként vágás, forgatás, „kitöltés” vagy „teljes kép”, és darabszám
- Szegély nélküli nyomtatás (ha a nyomtató támogatja)

### 📄 PDF
- PDF megnyitása a telefonról (Fájlok, letöltések, e-mail melléklet)
- Az oldalak kis képként jelennek meg. Koppintással választhatod ki, melyik kell, vagy beírhatod, pl. `1-3, 5`
- 1, 2 vagy 4 oldal egy lapon
- Jelszóval védett PDF-ek is megnyithatók

### 🧾 Szkennelés
- Lefotózod a papírt a kamerával, vagy kiválasztasz egy meglévő képet
- A lap 4 sarkát ujjal, nagyító segítségével igazítod, és az app **kiegyenesíti** a ferdén fotózott lapot
- Szűrők: **dokumentum** (fehér háttér, kevés tintát fogyaszt), fekete-fehér, eredeti színes
- Több oldal, tetszőleges sorrendben, nyomtatható vagy PDF-ként menthető

### 🖨️ Nyomtatás két úton
1. **Nyomtatás gomb:** megnyitja a telefon nyomtatási ablakát, ott választod ki a wifis nyomtatót.
2. **PDF / Megosztás gomb:** az app PDF-et készít, és megnyitja a megosztás menüt, ahol szintén van „Nyomtatás”. Elmentheted vagy elküldheted is.

## Telepítés a telefonra

Az appot nem kell áruházból letölteni. Elég megnyitni a linket, és fel lehet tenni a főképernyőre, mint egy rendes appot:

- **iPhone (Safari):** nyisd meg a linket → Megosztás gomb → **Főképernyőhöz adás**
- **Android (Chrome):** nyisd meg a linket → ⋮ menü → **Alkalmazás telepítése** (vagy „Hozzáadás a kezdőképernyőhöz”)

Az első megnyitás után internet nélkül is elindul.

> **Tipp iPhone-ra:** ha a főképernyőről indított appban a „Nyomtatás” gomb nem nyit ablakot, használd a „PDF / Megosztás” gombot, és ott válaszd a Nyomtatást.

## Fejlesztőknek

Keretrendszer nélküli TypeScript + [Vite](https://vite.dev/) alkalmazás. Felhasznált könyvtárak: [pdf.js](https://mozilla.github.io/pdf.js/) a PDF-ek megjelenítéséhez, [pdf-lib](https://pdf-lib.js.org/) a PDF készítéséhez, valamint [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) a telepíthetőséghez és az offline működéshez.

```bash
npm install      # függőségek telepítése
npm run dev      # fejlesztői szerver (a telefonról is elérhető a helyi hálózaton)
npm test         # unit tesztek (Vitest)
npm run build    # éles build a dist/ mappába
```

Minden `main` ágra történő feltöltés után a GitHub Actions automatikusan buildeli és közzéteszi az oldalt a GitHub Pagesen.

- Kézi tesztelési lista: [docs/teszteles.md](docs/teszteles.md)
- Közzététel lépései: [docs/kozzetetel.md](docs/kozzetetel.md)
- Tervdokumentum: [docs/superpowers/specs/2026-12-01-wifi-nyomtato-design.md](docs/superpowers/specs/2026-12-01-wifi-nyomtato-design.md)
