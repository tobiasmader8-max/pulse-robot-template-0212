# Tagwaage

Produktkontext für alle, die an der App arbeiten. Hier steht, für wen sie da ist und was erhalten bleiben muss. Farben, Schrift und Bausteine stehen im Code (`src/index.css`, `src/components/kit.tsx`), nicht hier.

## Nutzung

- Eine Person, die die App für sich selbst gebaut haben will. Kein Produkt für einen Markt, keine Konten, keine Zielgruppen
- Trainiert regelmäßig: Klettern, Zone 2, Kraft. Der Bedarf hängt vom Tag ab, nicht von einer Diät
- iPhone, vom Home-Bildschirm geöffnet, einhändig, mehrmals am Tag für wenige Sekunden
- Oft mit dem Produkt in der Hand, beim Kochen oder direkt nach dem Essen, manchmal ohne Netz

## Zweck

Essen in möglichst wenigen Handgriffen eintragen und auf einen Blick sehen, was heute noch übrig ist.

Das Wichtigste zuerst:

1. Eintragen: Barcode, Suche, Foto mit KI, eingefügter Text, Rezept, nur Kalorien
2. Stand des Tages: übrige Kalorien, Kohlenhydrate, Eiweiß, Fett
3. Ziel des Tages wählen: Pausetag, leichter Tag oder Zone 2, Klettertraining, Doppeltraining oder aus einer FIT-Datei berechnet
4. Rückblick: Auswertung, Gewohnheiten, Gewicht und Körpermaße

## Haltung

- Die App zählt, sie bewertet nicht. Keine Ratschläge, keine Warnungen vor Mengen, kein Lob
- Kein Abnehmen, kein Zielgewicht, keine Prognose
- Keine Fragen beim Start. Öffnen und eintragen
- Texte kurz und sachlich, auf Deutsch mit du, ohne Emojis und Ausrufezeichen

## Feste Zusagen

- Alle Einträge liegen nur auf dem Gerät. Kein eigener Server, kein Konto, keine Statistik über die Nutzung
- Fotos gehen nur an den KI-Anbieter, den die Person selbst mit eigenem Schlüssel einrichtet. Schlüssel kommen nie ins Backup
- Eine Aktualisierung darf nie Einträge verlieren. Frühere Tage behalten Ziel und Nährwerte, auch wenn sich ein Lebensmittel oder das Ziel später ändert
- Fehlende Nährwerte heißen „keine Angabe“ und zählen nie als 0
- Löschen lässt sich rückgängig machen
- Kostenlos: GitHub Pages und freie Datenbanken. Deren Lizenzen verlangen die Quellenangaben in den Einstellungen
- Tagebuch, eigene Lebensmittel, Rezepte und Grundnahrungsmittel funktionieren ohne Netz

## Bedienung, die bleiben soll

- Vier Tabs in einer schwebenden Leiste, in der Mitte das Plus mit Schnellmenü im Bogen
- Wischen wechselt den Tab, die Seite folgt dem Finger. Antippen wechselt sofort, nur die Markierung gleitet
- Einträge: nach links wischen für Kopieren und Löschen, lange drücken für das Menü
- Lebensmittel öffnen sich als Fenster von unten, die Seite dahinter bleibt stehen
- Beim Hinzufügen steht oben, was sonst in dieser Mahlzeit gegessen wird
- Das farbige Maßband im Tagebuch ist das Erkennungszeichen der App
- Glas nur für Schwebendes: Leiste, Menüs, Fenster. Karten bleiben deckend
- Nicht zoombar, Text nur in Eingabefeldern markierbar. Das ist gewollt, auch wenn Prüfwerkzeuge das Zoomverbot melden

## Bewusst nicht dabei

- Wasser, Fasten, Produktbewertungen wie Nutri-Score
- Sport erhöht das Ziel nur, wenn es eingeschaltet ist
- Vitamine nur auf Wunsch sichtbar, nicht in der ersten Ansicht

## Technische Grenzen

- Web-App: keine Widgets, kein direkter Zugriff auf Apple Health, Vibration auf aktuellem iOS voraussichtlich nicht möglich
- Safari und die installierte App haben getrennte Speicher

## Belege

- Echte Daten: Open Food Facts, Bundeslebensmittelschlüssel 4.0, USDA FoodData Central
- Keine Nutzerzahlen, Bewertungen oder Zitate. Auch keine erfinden
- Geprüft wird mit automatischen Tests und simulierten Fingern in Chromium. Auf dem iPhone prüft die Person selbst

## Offen

- Bleibt die App für eine Person, oder sollen später andere sie nutzen? Die Startziele sind auf eine Person zugeschnitten
- Weitere Gewohnheiten in der Auswertung, zum Beispiel Koffein oder Fast Food
- Vibration beim langen Drücken: Rückmeldung vom iPhone steht aus
