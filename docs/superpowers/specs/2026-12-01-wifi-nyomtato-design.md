# Wifi nyomtató webapp – terv

Dátum: 2026-12-01

## Cél

Reklám nélküli, ingyenes, linkként megosztható webes alkalmazás (PWA), ami iPhone-on és Androidon is működik. Fotókat, PDF-eket és lefotózott (szkennelt) dokumentumokat lehet vele kinyomtatni a telefon beépített wifis nyomtatásán keresztül. Nincs regisztráció, nincs követés, és nincs feltöltés: minden a telefonon történik.

## Keretek

- **Platform:** böngésző (iOS Safari 16+, Android Chrome 110+), a főképernyőre telepíthető PWA-ként.
- **Technika:** Vite + TypeScript, keretrendszer nélkül. Külső csomagok:
  - `pdfjs-dist`: PDF megjelenítése
  - `pdf-lib`: PDF készítése (a PDF-oldalakat vektorosan, minőségromlás nélkül helyezi el)
  - `vite-plugin-pwa`: manifest és service worker, az offline induláshoz
  - `vitest`: tesztek
- **Közzététel:** GitHub Pages, GitHub Actions automatikus buildeléssel (a felhasználó saját GitHub-fiókjával).
- **Nyelv:** magyar felület. Sötét mód a rendszer beállítása szerint.
- **Kihagyva (YAGNI):** Word (.docx) fájlok, automatikus lapszél-felismerés, közvetlen kapcsolat a nyomtatóval (szkennelés a nyomtatóról, tintaszint), felhasználói fiókok.

## Felület

Alul három fül: **Fotók**, **PDF**, **Szkennelés**. Mindegyik a közös **Előnézet** képernyőre visz, ahol lapról lapra látszik a végeredmény. Itt két gomb van:

1. **Nyomtatás:** a telefon rendszer-nyomtatási ablaka (`window.print()`, iOS-en AirPrint, Androidon a rendszer nyomtatószolgáltatása).
2. **PDF / Megosztás:** az app PDF-et készít, és megnyitja a rendszer megosztás menüjét (`navigator.share({ files })`), ahol ott a „Nyomtatás” lehetőség is. Ha a megosztás nem támogatott (pl. asztali gépen), a PDF letöltődik.

A tartalék útra azért van szükség, mert az iOS főképernyőre telepített webappjaiban a `window.print()` nem mindig működik megbízhatóan.

## Funkciók

### Fotók
- Több kép kiválasztása a galériából (`<input type="file" accept="image/*" multiple>`).
- Papírméret: A4, 10×15 cm, A5.
- Elrendezés:
  - 1 fotó lapon
  - 2, 4, 6 vagy 9 fotó lapon (rács)
  - fix méretek: 10×15, 13×18, 9×13 cm (a lapon elférő darabszám)
  - igazolványkép 35×45 mm (a lap kitöltése a lehető legtöbb darabbal)
- Képenként: vágás, 90°-os forgatás, kitöltés vagy teljes kép (fehér csíkkal), darabszám.
- Szegély nélkül kapcsoló. A lap margója 0 mm, de a valódi eredmény a nyomtatón múlik, ezt a felület jelzi is.

### PDF
- PDF megnyitása fájlválasztóból.
- Az oldalak kis képként jelennek meg. Koppintással lehet kijelölni (alapból mind ki van jelölve), vagy oldaltartományt beírni („1-3, 5, 8-”).
- Több oldal egy lapon: 1, 2 vagy 4 (automatikus elforgatással, ha úgy jobban elfér).
- Jelszavas PDF: az app elkéri a jelszót, rossz jelszónál újra megkérdezi.

### Szkennelés
- Kép készítése (`<input type="file" accept="image/*" capture="environment">`) vagy választás a galériából. Több oldal lehet, és az oldalak sorrendje módosítható.
- Négy húzható sarokpont nagyítóval. Kezdetben a kép szélétől kissé beljebb állnak.
- Perspektíva-korrekció: homográfia a 4 pontból, inverz leképezés bilineáris mintavételezéssel. A kimenet A4 arányú, 200 dpi (1654×2339 px).
- Szűrők: eredeti, **dokumentum** (szürkeárnyalat, háttér-kiegyenlítés a kép elmosott változatával osztva, majd kontrasztnövelés), fekete-fehér (küszöbölés).
- Az eredmény nyomtatható vagy PDF-ként menthető és megosztható.

### Egyéb
- Az app az utolsó papírméretet és elrendezést `localStorage`-ban jegyzi meg (try/catch-csel, hiba esetén alapértékekkel indul).
- A képek a memóriában maradnak, és a munkamenet végén törlődnek. Sehova nem kerülnek feltöltésre.

## Felépítés

```
src/
  main.ts              – indulás, fülek közti váltás
  core/                – tiszta logika, DOM nélkül, unit-tesztelt
    units.ts           – mm ↔ pt ↔ px átváltás, papírméretek
    layout.ts          – lapra rendezés: elemek + beállítások → lapok, rajta téglalapok (mm-ben)
    pageRange.ts       – „1-3, 5” típusú szöveg feldolgozása
    homography.ts      – 4 pontos perspektíva-mátrix
  image/
    load.ts            – kép betöltése (EXIF-forgatás, nagy képek lekicsinyítése max. 4000 px-re)
    warp.ts            – perspektíva-korrekció canvasra
    filters.ts         – dokumentum- és fekete-fehér szűrő
  pdf/
    render.ts          – pdf.js: bélyegképek és nyomtatási kép készítése
  output/
    printDom.ts        – a lapok elhelyezése egy rejtett nyomtatási rétegben, @page CSS, window.print()
    pdfExport.ts       – pdf-lib: a lapokból PDF, majd megosztás vagy letöltés
  ui/
    photosView.ts, pdfView.ts, scanView.ts, preview.ts, cropEditor.ts, cornerEditor.ts
  settings.ts          – mentett beállítások
```

**Adatfolyam:** forrás (fotók, PDF-oldalak, szkennelt képek) → `layout.ts` lapokat készít (mm-alapú téglalapok) → ugyanabból a laplistából dolgozik az előnézet, a `printDom.ts` és a `pdfExport.ts`. Így a nyomtatott eredmény és a PDF biztosan megegyezik.

**Nyomtatási minőség:** PDF-oldalak nyomtatásakor a `window.print()` úthoz a pdf.js 200 dpi-s képet készít. A PDF exportnál a pdf-lib az eredeti oldalt vektorosan ágyazza be. A memóriahasználat miatt (iOS canvas-korlát) a lapok egymás után készülnek, és a nyomtatási réteg JPEG blob URL-eket használ, nem nagy canvasokat.

## Hibakezelés

- Nem támogatott vagy sérült fájl: magyar nyelvű hibaüzenet, az app tovább működik.
- Túl nagy kép: automatikus lekicsinyítés, ami a nyomtatási minőséget nem rontja érezhetően.
- Rossz PDF-jelszó: újra rákérdezés.
- A megosztás nem elérhető: a PDF letöltődik.
- A `window.print()` nem nyit ablakot (iOS PWA): az előnézetben egy rövid tipp jelzi, hogy ilyenkor a „PDF / Megosztás” gombot kell használni.

## Tesztelés

- **Unit tesztek (Vitest):** `layout.ts` (darabszámok, méretek, margók minden elrendezésnél), `pageRange.ts` (szélső esetek, hibás bemenet), `homography.ts` (ismert pontpárok), `units.ts`.
- **Kézi teszt valódi telefonon** (a GitHub Pages-es HTTPS linken, mert a service worker HTTPS-t igényel):
  - iPhone Safariban és főképernyőről indítva: fotó, PDF és szkennelés nyomtatása mindkét úton
  - Androidon Chrome-ból ugyanez
  - offline indulás az első betöltés után
- Ellenőrzőlista a `docs/teszteles.md` fájlban.

## Nyitott kockázatok

- A `window.print()` viselkedése az iOS főképernyős módjában iOS-verziónként eltér. Ezt csak valódi eszközön lehet ellenőrizni, ezért van tartalék út.
- A szegély nélküli nyomtatást sok nyomtató nem támogatja, erre az app nincs hatással.
