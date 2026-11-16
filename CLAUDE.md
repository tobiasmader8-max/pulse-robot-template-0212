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
- **Format der Griffe** (`boulders.holds`, JSON mit `x`, `y`, `r`, `type`, `n`) nur abwärtskompatibel erweitern.
- Jede neue Migration vor dem Deploy lokal auf einer Datenbank mit vorhandenen Daten ausprobieren
  (`npx netlify database migrations apply`) und prüfen, dass die Zeilen noch da sind.
- Die Netlify-Site, ihre Datenbank und der Blob-Store werden nie neu angelegt oder gelöscht;
  veröffentlicht wird immer auf das bestehende Projekt `spraylog-boulder`.

## Lokal

```sh
npm install
npx netlify database migrations apply
npm run dev
```

Prüfen: `npx tsc -p tsconfig.app.json --noEmit`, `npx eslint src netlify`, `npm run build`.
