# Spraylog

Boulder-Logbuch für Spraywalls: Wandfoto hochladen, Boulder mit farbigen Ringen markieren, teilen und Begehungen loggen.

## Funktionen

- **Login** mit E-Mail, Passwort und Benutzername
- **Wände**: Foto hochladen (wird vor dem Upload automatisch verkleinert und komprimiert)
- **Neuer Boulder**: Ringe auf das Foto tippen – Start (grün), Griff (blau), Tritt (gelb), Top (rot);
  Ringe verschieben, Größe ändern, nummerieren (automatisch oder einzeln), Rückgängig, Zoom
- **Logbuch**: Begehungen als Flash / Top / Projekt mit Datum, Versuchen und Notiz; Statistik nach Grad
- Alle angemeldeten Nutzer sehen alle Wände, Boulder und Begehungen; ändern und löschen kann man nur Eigenes

## Lokal starten

```sh
npm install
npm run dev
```

Ohne Supabase-Zugangsdaten läuft die App im **Demo-Modus**: Konten und Daten liegen dann nur im Browser
dieses Geräts (IndexedDB) und werden nicht geteilt.

## Online-Datenbank einrichten (Supabase)

1. Auf [supabase.com](https://supabase.com) ein kostenloses Projekt anlegen.
2. Im Dashboard **SQL Editor** öffnen, den Inhalt von [`supabase/schema.sql`](supabase/schema.sql) einfügen und ausführen.
   Das legt Tabellen, Zugriffsregeln und den Foto-Speicher an.
3. Unter **Project Settings → API** die *Project URL* und den *anon public key* kopieren.
4. `.env.example` nach `.env.local` kopieren und beide Werte eintragen (beim Hosting dieselben
   Variablen als Umgebungsvariablen setzen):

   ```
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   ```

5. Unter **Authentication → URL Configuration** die Adresse der fertigen Website als *Site URL* eintragen.
   Standardmäßig verschickt Supabase bei der Registrierung eine Bestätigungs-E-Mail; das lässt sich unter
   **Authentication → Providers → Email** abschalten.

## Veröffentlichen

`npm run build` erzeugt die fertige Seite in `dist/`. Für Netlify liegt eine `netlify.toml` bei
(Build-Befehl, Ausgabeordner, Weiterleitung für die Unterseiten). Die beiden `VITE_SUPABASE_…`-Variablen
müssen dort als Umgebungsvariablen gesetzt sein.

## Technik

Vite, React, TypeScript, Tailwind, shadcn/ui, TanStack Query, Supabase (Auth, Postgres, Storage).
