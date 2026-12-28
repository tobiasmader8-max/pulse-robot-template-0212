# Tagwaage

Kalorien- und Nährwert-Tagebuch als Web-App für das iPhone. Barcode-Scan, Rezepte, Sport, Gewicht und Auswertung. Alle Einträge bleiben auf dem Gerät.

## Auf dem iPhone installieren

1. Die veröffentlichte Adresse in Safari öffnen
2. „Teilen“, dann „Zum Home-Bildschirm“
3. Tagwaage vom Home-Bildschirm öffnen

Safari und die installierte App haben getrennte Speicher. Wer die App vom Home-Bildschirm löscht, löscht auch die Daten. Backups gibt es in den Einstellungen.

## Veröffentlichen

Einmalig in GitHub unter Settings → Pages als Quelle „GitHub Actions“ wählen. Danach veröffentlicht jeder Push auf `main` über `.github/workflows/deploy.yml`. Wird das Repository umbenannt, muss `base` in `vite.config.ts` angepasst werden.

## Entwickeln

```sh
npm install
npm run dev        # http://localhost:8080/pulse-robot-template-0212/
npm test
npm run typecheck
npm run lint
npm run build
```

Die Kamera funktioniert nur über HTTPS oder `localhost`.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/lib/nutrition.ts` | Nährstoffe, Zielrechnung, Summen, Gewichtstrend |
| `src/lib/ai.ts` | Essen per Foto schätzen: Gemini, Groq, OpenRouter, OpenAI, Claude mit eigenem Schlüssel |
| `src/lib/goal.ts` | Ziele je Tagesart speichern, an neues Gewicht anpassen |
| `src/lib/paste.ts` | Nährwerte aus eingefügtem Text lesen |
| `src/lib/fit.ts` | Trainings aus FIT-Dateien lesen |
| `src/lib/db.ts` | IndexedDB-Tabellen (Dexie) |
| `src/lib/sources/` | Open Food Facts, USDA, BLS und die Reihenfolge der Abfrage |
| `src/lib/backup.ts` | Export, geprüfter Import, CSV |
| `src/features/` | Eine Mappe pro Bereich der App |
| `scripts/build-bls.py` | Erzeugt `public/bls.json` aus der BLS-Tabelle |

Ein Barcode wird der Reihe nach gesucht: eigene Produkte, Zwischenspeicher (30 Tage), Open Food Facts, USDA. Eine weitere Datenbank braucht eine Datei in `src/lib/sources/`, einen Eintrag in `lookupBarcode` und ihre Adresse in der Content Security Policy in `vite.config.ts`.

## Datenquellen

- [Open Food Facts](https://world.openfoodfacts.org), Open Database License, Bilder CC BY-SA
- Max Rubner-Institut (2025): [Bundeslebensmittelschlüssel (BLS), Version 4.0](https://doi.org/10.25826/Data20251217-134202-0), CC BY 4.0. Für die App auf 26 Nährstoffe gekürzt, Vitamin B6 in mg umgerechnet
- U.S. Department of Agriculture, [FoodData Central](https://fdc.nal.usda.gov)

Gestaltung nach [unslop](https://x.com/heydamir) von Damir Sokolovsky, CC BY 4.0.
