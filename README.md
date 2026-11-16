# Spraylog

Boulder-Logbuch für Spraywalls: Wandfotos hochladen, Boulder mit farbigen Ringen markieren, teilen und Begehungen loggen.
Läuft komplett auf Netlify (Website, Funktionen, Datenbank, Foto-Speicher).

## Funktionen

- **Login** mit E-Mail, Passwort und Benutzername
- **Wände**: beliebig viele Fotos hochladen (werden vor dem Upload automatisch verkleinert, plus Vorschaubild)
- **Neuer Boulder**: Ringe auf das Foto tippen – Start (grün), Griff (blau), Tritt (gelb), Top (rot);
  Ringe verschieben, Größe ändern, nummerieren (automatisch oder einzeln), Rückgängig, Zoom
- **Logbuch**: Begehungen als Flash / Top / Projekt mit Datum, Versuchen und Notiz; Statistik nach Grad
- Alle angemeldeten Nutzer sehen alle Wände, Boulder und Begehungen; ändern und löschen kann man nur Eigenes
- Oberfläche in Apples Designsprache, mit hellem und dunklem Erscheinungsbild

## Aufbau

| Teil | Ort | Netlify-Dienst |
|------|-----|----------------|
| Oberfläche (Vite, React, Tailwind) | `src/` | Hosting |
| API und Login | `netlify/functions/`, `netlify/lib/` | Functions |
| Tabellen | `netlify/database/migrations/` | Netlify Database (Postgres) |
| Wandfotos | Store `wall-photos` | Netlify Blobs |

Die Datenbank wird beim ersten Deploy automatisch angelegt, die Migrationen werden bei jedem Deploy angewendet.
Es sind keine Umgebungsvariablen nötig. Passwörter werden mit scrypt gehasht, Sitzungen laufen über ein
HttpOnly-Cookie. Eine „Passwort vergessen“-Funktion gibt es noch nicht.

## Lokal starten

```sh
npm install
npx netlify database migrations apply   # einmalig, legt die lokalen Tabellen an
npm run dev
```

Der Dev-Server emuliert Funktionen, Datenbank und Foto-Speicher lokal.

## Veröffentlichen

Repository in Netlify verbinden oder `npx netlify deploy --prod` ausführen. Build-Einstellungen stehen in `netlify.toml`.
