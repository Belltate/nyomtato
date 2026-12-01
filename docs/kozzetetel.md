# Közzététel GitHub Pagesen

1. Regisztrálj ingyenes fiókot a https://github.com oldalon.
2. Hozz létre egy új tárolót (New repository) `nyomtato` néven, **Public** láthatósággal.
3. A tároló oldalán: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. A projekt mappájában futtasd (a `FELHASZNALONEV` helyére a saját GitHub-neved kerül):

       git remote add origin https://github.com/FELHASZNALONEV/nyomtato.git
       git push -u origin main

5. A tároló **Actions** fülén várd meg, amíg a „Közzététel GitHub Pagesre” zöld pipát kap.
6. Az app címe: `https://FELHASZNALONEV.github.io/nyomtato/`. Ezt a linket oszthatod meg.

## Telepítés a telefonra

- **iPhone (Safari):** nyisd meg a linket → Megosztás gomb → **Főképernyőhöz adás**.
- **Android (Chrome):** nyisd meg a linket → ⋮ menü → **Alkalmazás telepítése** (vagy „Hozzáadás a kezdőképernyőhöz”).

## Frissítés

Minden új `git push` után az oldal pár perc alatt frissül. A telefonokon az új verzió a háttérben letöltődik, de csak akkor jelenik meg, ha az appot teljesen bezárják, majd újra megnyitják (így a félkész munka nem vész el).
