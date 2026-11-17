# Spraylog

Boulder-Logbuch (Vite + React) auf Netlify: Functions in `netlify/functions`, Postgres über Netlify Database,
Wandfotos in Netlify Blobs (Store `wall-photos`). Oberfläche auf Deutsch, Apple-Designsprache.

## Nutzerdaten dürfen nie verloren gehen

Die Seite ist live und enthält echte Hallen, Wände, Boulder und Logbücher. Bei jeder Änderung gilt:

- **Schema nur über neue Migrationsdateien** in `netlify/database/migrations/` ändern (Zeitstempel-Präfix).
  Bereits angewendete Migrationen nie bearbeiten, umbenennen oder löschen.
- **Migrationen sind additiv**: neue Tabellen und Spalten, bestehende Zeilen per Backfill übernehmen.
  Kein `DROP TABLE`, `DROP COLUMN`, `TRUNCATE` oder `DELETE` auf Nutzerdaten ohne ausdrückliche Zustimmung.
- **Fotos**: Store-Name `wall-photos` und das Schlüsselformat `<image_key>/full|thumb` nicht ändern,
  sonst sind die vorhandenen Bilder nicht mehr auffindbar.
- **Format der Griffe** (`boulders.holds`, JSON mit `x`, `y`, `r`, `type`, `n`, optional `type2` für eine zweite
  Farbe und optional `pts` für den Umriss als `[[x, y], …]` in 0..1) nur abwärtskompatibel erweitern. Alte Boulder ohne `pts` sind Ringe und
  müssen weiter angezeigt werden.
- **Griff-Umrisse der Wand** (`walls.hold_shapes`, `[{ id, pts }]`): Boulder speichern eine eigene Kopie des
  Umrisses, damit spätere Änderungen an der Wand bestehende Boulder nicht verändern. Das so lassen.
- Jede neue Migration vor dem Deploy lokal auf einer Datenbank mit vorhandenen Daten ausprobieren
  (`npx netlify database migrations apply`) und prüfen, dass die Zeilen noch da sind.
- Die Netlify-Site, ihre Datenbank und der Blob-Store werden nie neu angelegt oder gelöscht;
  veröffentlicht wird immer auf das bestehende Projekt `spraylog-boulder`.

## Rechte

- Seiten-Admin (`users.is_admin`): alles, inklusive Hallen löschen und Hallen-Admins festlegen.
- Hallen-Admin (`gym_admins`): Halle und Wände bearbeiten, Wände anlegen/löschen, in der eigenen Halle
  Boulder löschen sowie Kommentare und Bewertungen entfernen. Wer eine Halle anlegt, wird ihr Admin.
- Alle anderen: Boulder erstellen, eigene bearbeiten/löschen, loggen, bewerten.

## Lokal

```sh
npm install
npx netlify database migrations apply
npm run dev
```

Prüfen: `npx tsc -p tsconfig.app.json --noEmit`, `npx eslint src netlify`, `npm run build`.
