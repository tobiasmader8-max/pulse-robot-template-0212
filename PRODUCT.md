# Product

<!-- impeccable:product-schema 1 -->

Tagwaage, Kalorien- und Nährwert-Tagebuch. Farben, Schrift und Bausteine stehen im Code (`src/index.css`, `src/components/kit.tsx`), nicht hier.

## Platform

web

## Users

- Eine Person, die die App nur für sich nutzt. Startziele, Tagesarten und Texte dürfen genau auf sie zugeschnitten sein. Keine Konten, keine weiteren Zielgruppen
- Trainiert regelmäßig: Klettern, Zone 2, Kraft. Der Bedarf hängt vom Tag ab, nicht von einer Diät
- Drei bestätigte Situationen:
  - Einhändig, mehrmals am Tag für wenige Sekunden: öffnen, eintragen, schließen
  - Beim Kochen und Wiegen: mehrere Zutaten nacheinander, Küchenwaage daneben
  - Gesammelt am Abend: den ganzen Tag auf einmal nachtragen

## Product Purpose

Essen in möglichst wenigen Handgriffen eintragen und auf einen Blick sehen, was heute noch übrig ist.

Gut ist die App, wenn drei Dinge zugleich stimmen. Keines steht über den anderen:

- Eintragen geht schnell
- Mengen und Nährwerte sind genau
- Die Ziele passen zum Training des Tages

## Positioning

Das Tagesziel folgt dem Training: vier Tagesarten mit eigenen Zielen oder ein aus der FIT-Datei berechnetes Ziel. Alle Einträge bleiben auf dem Gerät.

## Operating Context

- iPhone, vom Home-Bildschirm geöffnet. Safari und die installierte App haben getrennte Speicher
- Quellen beim Eintragen: Barcode auf der Packung, Suche, Foto mit KI, eingefügter Text aus einem KI-Chat, eigene Rezepte, nur Kalorien
- Pulswerk bekommt nach dem Koppeln Antworten für sein Tagebuch, etwa Koffein, Fleisch, viel Zucker, dazu Kalorien und Tagesziel. Verschlüsselt und ohne Namen von Lebensmitteln
- Trainings kommen als FIT-Datei, auch aus der Zwischenablage, oder nach dem Koppeln von selbst aus Pulswerk, zusammen mit dem Gewicht. Beide Wege stellen den Tag auf das berechnete Ziel um, danach gilt, was von Hand gewählt wird. Übertragene Einheiten unter 15 Minuten zählen mit, sind aber ausgeblendet

## Capabilities and Constraints

- Tagesziel: Pausetag, leichter Tag oder Zone 2, Klettertraining 1x, Doppeltraining, oder aus FIT-Dateien berechnet. Sport erhöht das Ziel sonst nur, wenn es eingeschaltet ist
- Rückblick: Auswertung, Gewicht und Körpermaße
- Kein eigener Server, kein Konto, keine Statistik über die Nutzung
- Fotos gehen nur an den KI-Anbieter, den die Person selbst mit eigenem Schlüssel einrichtet. Schlüssel kommen nie ins Backup
- Eine Aktualisierung darf nie Einträge verlieren. Frühere Tage behalten Ziel und Nährwerte, auch wenn sich ein Lebensmittel oder das Ziel später ändert
- Fehlende Nährwerte heißen „keine Angabe“ und zählen nie als 0
- Kein Rückgängig-Knopf, ausdrücklich nicht gewünscht. Bestätigungen sind kurz und ohne Knopf. Wo ein einziger Tipp löschen würde, fragt die App vorher nach
- Tagebuch, eigene Lebensmittel, Rezepte und Grundnahrungsmittel funktionieren ohne Netz
- Kostenlos: GitHub Pages und freie Datenbanken. Deren Lizenzen verlangen die Quellenangaben in den Einstellungen
- Keine Widgets und kein direkter Zugriff auf Apple Health, weil es eine Web-App ist
- Bewusst nicht dabei: Wasser, Fasten, Produktbewertungen wie Nutri-Score, Abnehmziele, Zielgewicht, Prognosen
- Offen: weitere Gewohnheiten in der Auswertung, zum Beispiel Koffein oder Fast Food
- Offen: Vibration beim langen Drücken, auf aktuellem iOS voraussichtlich nicht möglich. Rückmeldung vom iPhone steht aus

## Brand Commitments

- Name: Tagwaage
- Texte kurz und sachlich, auf Deutsch mit du, ohne Emojis und Ausrufezeichen
- Das farbige Maßband im Tagebuch ist das Erkennungszeichen und bleibt
- Glas nur für Schwebendes: Leiste, Menüs, Fenster. Karten bleiben deckend

## Evidence on Hand

- Echte Daten: Open Food Facts, Bundeslebensmittelschlüssel 4.0 (`public/bls.json`), USDA FoodData Central
- Keine Nutzerzahlen, Bewertungen oder Zitate vorhanden. Auch keine erfinden
- Automatische Tests und simulierte Finger in Chromium. Auf dem iPhone prüft die Person selbst

## Product Principles

1. Zählen, nicht bewerten. Keine Ratschläge, keine Warnungen vor Mengen, kein Lob
2. Öffnen und eintragen. Keine Fragen beim Start
3. Tempo nicht mit Genauigkeit bezahlen und umgekehrt. Vorschläge und gemerkte Mengen helfen bei beidem
4. Einträge gehen nie verloren und werden nie nachträglich verändert

## Bedienung, die bleiben soll

- Vier Tabs in einer schwebenden Leiste, in der Mitte das Plus mit Schnellmenü im Bogen
- Wischen wechselt den Tab, die Seite folgt dem Finger. Antippen wechselt sofort, nur die Markierung gleitet
- Einträge: nach links wischen für Kopieren und Löschen, lange drücken für das Menü
- Lebensmittel öffnen sich als Fenster von unten, die Seite dahinter bleibt stehen
- Beim Hinzufügen steht oben, was sonst in dieser Mahlzeit gegessen wird

## Accessibility & Inclusion

- Kein besonderer Bedarf bekannt
- Nicht zoombar, Text nur in Eingabefeldern markierbar. Beides ausdrücklich gewünscht, auch wenn Prüfwerkzeuge das Zoomverbot melden
- Reduzierte Bewegung aus den iPhone-Einstellungen wird beachtet
