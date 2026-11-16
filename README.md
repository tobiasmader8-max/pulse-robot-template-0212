# Spraylog

Boulder-Logbuch für Spraywalls: Wandfotos hochladen, Boulder mit farbigen Ringen markieren, teilen und Begehungen loggen.
Läuft komplett auf Netlify (Website, Funktionen, Datenbank, Foto-Speicher).

## Funktionen

- **Login** mit E-Mail, Passwort und Benutzername; Name, Passwort und Konto lassen sich im Profil ändern
- **Start direkt an der Wand**: Die App öffnet die zuletzt benutzte Spraywall. Ein Tipp auf den Namen öffnet
  das Menü zum Wechseln von Halle und Wand, mit Suche
- **Hallen und Wände**: Jeder kann eine Halle anlegen und wird ihr Admin. Wände legen Hallen-Admins an
- **Griffe automatisch umrandet**: Beim Hochladen eines Wandfotos erkennt die App die Griffe im Browser und
  zieht Umrisse. Auf der Seite „Griffe prüfen“ löscht man falsche, tippt fehlende an oder lädt eine SVG mit
  fertigen Umrissen hoch
- **Boulder bauen**: umrandete Griffe antippen – Start (grün), Griff (blau), Tritt (gelb), Top (rot),
  optional nummeriert. Wo kein Umriss ist, setzt ein Tipp einen Ring. Boulder können ein Projekt ohne Grad
  sein, eine Art haben (Max, TOKT, Ausdauer) und Matchen erlauben oder verbieten
- **Boulder-Ansicht**: Der Rest der Wand wird abgedunkelt, die Griffe bleiben hell. Wischen blättert weiter
- **Loggen** als Flash / Top / Projekt mit Versuchen, Sterne-Bewertung, Kommentar und Grad-Vorschlag.
  Ab drei Grad-Vorschlägen zeigt die App den mittleren Vorschlag als Grad
- **Liste** mit Suche, Filter (Grad, Art, Projekte, geschafft, Gefällt mir, eigene, ohne Begehung) und
  Sortierung nach Datum, Begehungen oder Bewertung
- **Gefällt mir und Playlists**
- **Admin-Bereich**: Benutzer, Boulder und Hallen löschen, Admins je Halle festlegen, Passwörter neu setzen
- Oberfläche in Apples Designsprache mit Glas-Knöpfen, hell und dunkel; nur Hochformat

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

## Daten bleiben bei Änderungen erhalten

Hallen, Wände, Boulder und Logbücher liegen in der Netlify-Datenbank, die Fotos im Blob-Speicher – beides ist
vom Code getrennt und übersteht jedes neue Deployment. Änderungen an der Datenbank laufen ausschließlich über
zusätzliche Migrationsdateien, die bestehende Daten übernehmen (Regeln dazu in `CLAUDE.md`).

## Lokal starten

```sh
npm install
npx netlify database migrations apply   # einmalig, legt die lokalen Tabellen an
npm run dev
```

Der Dev-Server emuliert Funktionen, Datenbank und Foto-Speicher lokal.

## Veröffentlichen

Repository in Netlify verbinden oder `npx netlify deploy --prod` ausführen. Build-Einstellungen stehen in `netlify.toml`.
