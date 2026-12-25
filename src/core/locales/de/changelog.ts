export default {
    "changelog": "Änderungsprotokoll",
    "changelog_entries": [
        {
            "version": "v2.4.6",
            "title": "Zuverlässige .mrtp-Audioübertragung & Backup-Center",
            "date": "25. Dezember 2026",
            "description": "Ein wichtiges Datensicherheits-Update: Eingebettete Audiospuren bleiben beim Importieren, Duplizieren und Hinzufügen von .mrtp-Präsentationen auf anderen Computern zuverlässig erhalten; zusätzlich gibt es ein vollständiges Backup-Center mit automatischer Wiederherstellung.",
            "features": [
                "Vollständiger Erhalt eingebetteter Musik in .mrtp-Dateien: Audiospuren bleiben beim Direktimport, beim Hinzufügen aus GraceLib zur Timeline, beim Folienimport, bei der Synchronisation sowie beim Duplizieren von Präsentationen und Gottesdiensten erhalten",
                "Audiospur-Vorschau in Auswahl- und Importdialogen zeigt nun alle verknüpften Spuren korrekt an",
                "Automatische Wiederherstellung beim Start: Falls ein Update die lokale Datenbank unerwartet zurücksetzt, stellt Mirato alle Gottesdienste, Präsentationen und Audiospuren automatisch aus dem letzten nicht-leeren Backup wieder her",
                "Backup-Center unter Einstellungen → Speicher: Alle lokalen Backups (mirato-backup-*.json und ältere Sicherungen) ansehen, sofort sichern, wiederherstellen, löschen, aus Datei laden, in die Zwischenablage kopieren und über das native macOS-Teilen-Menü senden",
                "Schutz vor leeren Backups: Eine leere Datenbank kann gültige Sicherungen in der Rotation nicht mehr verdrängen"
            ]
        },
        {
            "version": "v2.4.5",
            "title": "Onboarding, interaktive Tour, neue Einstellungen & intelligente Bibelsuche",
            "date": "19. Dezember 2026",
            "description": "Ein großes Update für Bedienung und Zuverlässigkeit: Mit dem neuen Einrichtungsassistenten und der interaktiven Schritt-für-Schritt-Tour, komplett überarbeiteten Einstellungen, verbessertem Lied-Auswahlfenster sowie intelligenter Bibelsuche auf Desktop und Mobil-Fernsteuerung.",
            "features": [
                "Einrichtungsassistent beim ersten Start (Onboarding): Sprache, Bibelübersetzungen und benötigte Liederbücher bequem auswählen — Liederbuch-Pakete werden jetzt aus dem Katalog geladen, bereits installierte Liederbücher bleiben sicher erhalten",
                "Interaktives Tutorial (Schritt-für-Schritt-Tour): Direkte Hinweise in der Oberfläche zu Arbeitsbereichen, Bibelsuche, Lied-Designs, Timeline, Folieneditor, Timer, Projektor und Begleitmusik (jederzeit erneut unter Einstellungen → Über die App startbar)",
                "Komplett überarbeitete Einstellungen: Klare Gruppen (App, Bibliothek, Live & Bildschirme, System), schnelle Suche in den Einstellungen sowie eigene Bereiche für Bibelübersetzungen, Lieder & Audio, Speicher & Wartung und Quellen & Dank",
                "Überarbeitetes Lied-Auswahlfenster & Designs: Sofortige Suche über alle Liederbücher, zuverlässigere Erkennung von Begleitmusik (Minus/Plus), direkte Design-Auswahl in der Lieder-Symbolleiste und bessere Vorschau",
                "Intelligente Bibelsuche auf PC & Smartphone: Erkennt falsches Tastaturlayout (QWERTY ↔ Russisch), Schreibvarianten, römische Ziffern (I–IV), flexible Trennzeichen (Joh 3.16, Joh 3,16, 1joh316, Bereiche und Listen mit „;“), natürliche Formulierungen sowie Wortstämme",
                "Zuverlässigere Fernsteuerung: Tab-Wechsel und parallele Bibelübersetzung vom Smartphone werden sauber auf den Projektor übertragen, Anfragen hängen bei WLAN-Abbrüchen nicht mehr fest und die Tastatur bleibt beim Tippen offen",
                "Unabhängiger Live-Modus & sauberere Ausgabe: Andere Bereiche durchsuchen, ohne die laufende Projektion zu unterbrechen, Live-Folien im Hintergrund weiterschalten (Cmd/Ctrl + Pfeile), und die macOS-Menüleiste bleibt auf dem Projektor ausgeblendet",
                "Besserer PowerPoint-Import & Projektor-Schriften: Hintergründe, Farbverläufe, Tabellen, Formen und Textstile bleiben treuer erhalten; Schriftarten laden zuverlässig auf Projektor- und Bühnenmonitor",
                "Kleiner & 100 % offline-tauglich: Schlankere App, schnellerer Start, voller Offline-Betrieb ohne externe Internet-Abhängigkeiten und höhere Stabilität bei langen Gottesdiensten"
            ]
        },
        {
            "version": "v2.4.4",
            "title": "Sofortige Liedersuche & flüssigere Timeline",
            "date": "28. November 2026",
            "description": "Ein Update für Tempo und Geschmeidigkeit: Die Suche über alle Liederbücher reagiert sofort, Verzögerungen beim Bearbeiten von Folien wurden beseitigt und Audiopakete werden zuverlässiger erkannt.",
            "features": [
                "Sofortiger Start & schnelle Liedersuche: Der Suchindex über tausende Lieder wird lokal gespeichert und ist im Bruchteil einer Sekunde bereit",
                "Flüssigerer Editor & Timeline: Hintergrund-Verzögerungen beim Bearbeiten von Folien, Erstellen von Präsentationen und in der Audioliste behoben",
                "Stabiles Lied-Auswahlfenster: Die Liederliste verschwindet beim Design-Wechsel oder bei der Hintergrund-Synchronisation nicht mehr",
                "Bessere Erkennung von Begleitmusik: Minus- und Plus-Schaltflächen erscheinen zuverlässig für alle Liederbücher, auch auf Apple-Silicon-Macs"
            ]
        },
        {
            "version": "v2.4.3",
            "title": "Sofortiger Projektor, Liederbücher & Präsentations-Export",
            "date": "25. November 2026",
            "description": "Ein großes Update für entspannte und schnelle Gottesdienste: Der Projektor öffnet sich sofort ohne Wartezeit, beliebte Liederbücher mit Begleitmusik sind dabei, Präsentationen lassen sich als PowerPoint oder PDF speichern und der Startbildschirm erstrahlt im neuen Look.",
            "features": [
                "Sofortiger Projektorstart: Der Bildschirm für die Gemeinde öffnet sich direkt ohne die bisherige 5-Sekunden-Wartezeit beim ersten Einschalten",
                "Präsentationen in mehr Formaten speichern: Speichere Folien nicht nur für Mirato, sondern auch für PowerPoint, PDF oder LibreOffice — über Datei → Exportieren oder per Rechtsklick auf den Export-Button",
                "Mehr Liederbücher & Begleitmusik: Beliebte Liederbücher hinzugefügt, nicht benötigte lassen sich in den Einstellungen ausblenden, dazu schöne Designs und Begleitmusik mit Tempo- und Lautstärkeregelung",
                "Komfortablere Lieder & verschachtelte Präsentationen: Die Enter-Taste zeigt sofort die erste Folie auf dem Projektor, die Kachel zeigt zuverlässig die aktuelle Foliennummer und den Live-Status an, und das Weiterschalten läuft flüssig",
                "Zwei Bibelübersetzungen ohne Flackern: Folien mit zwei Übersetzungen zeigen ab dem ersten Moment sofort beide Texte gleichzeitig",
                "Tempo und Lautstärke direkt im Live-Betrieb anpassen: Ändere Geschwindigkeit und Lautstärke von Musik oder Videos während des Gottesdienstes ohne Unterbrechung",
                "Neuer Mirato-Startbildschirm: Flüssige neue Startanimation mit freundlichen Texten beim Laden"
            ]
        },
        {
            "version": "v2.3.0",
            "title": "Neuer Name Mirato, neuer Medienpool & einfachere Textbearbeitung",
            "date": "18. Oktober 2026",
            "description": "Ein großes Update mit dem neuen Namen Mirato samt automatischer Übernahme all deiner Präsentationen und Einstellungen, einem komplett überarbeiteten Medienpool und deutlich angenehmerer Textbearbeitung auf Folien.",
            "features": [
                "Neuer Name Mirato & automatische Übernahme: Alle bisherigen Präsentationen, Bibeln, Einstellungen und Dateien werden beim ersten Start automatisch übernommen",
                "Komplett überarbeiteter Medienpool: Bilder, Videos und Audio übersichtlich als Raster, Liste oder Ordnerstruktur durchsuchen — inklusive schneller Vorschau für jede Datei",
                "Einfachere Textbearbeitung auf Folien: Textrahmen passen sich automatisch dem Text an, und das Verschieben sowie Skalieren mit der Maus klappt präzise und mühelos",
                "Besserer PowerPoint-Import: Beim Öffnen von PowerPoint-Dateien bleiben Farben, Hervorhebungen und Textgestaltung deutlich besser erhalten",
                "Ordnung in den Präsentationen: Wichtige Präsentationen mit einem Stern als Favorit markieren, mit Tags sortieren und schneller wiederfinden",
                "Aufgefrischtes Design: Aufgeräumtere Schaltflächen, Schalter und Fenster in der gesamten App"
            ]
        },
        {
            "version": "v2.2.6",
            "title": "Große Leistungssteigerung, Speicheroptimierung & Intelligente Schriftarten",
            "date": "18. September 2026",
            "description": "Ein umfassendes Leistungs- und Stabilitätsupdate: Die App startet spürbar schneller, öffnet Präsentationen ohne Verzögerungen und installiert Schriftarten automatisch unter Windows und macOS.",
            "features": [
                "Intelligente Schriftarten: Schriftarten aus Präsentationen werden sofort auf allen Bildschirmen aktiviert und automatisch im System installiert",
                "Verzögerungsfreies Öffnen: Schnelleres Öffnen von Präsentationen und flüssiges Abspielen lokaler Medien",
                "Hardwarebeschleunigte Audiokompression: Spart Speicherplatz bei voller Klangqualität",
                "Blitzschnelles natives Zuschneiden: Video- und Audiozuschnitt in 0,1s komplett offline",
                "Flüssige Bibelsuche: Schnelle und ruckelfreie Anzeige von Suchergebnissen",
                "Geringerer Arbeitsspeicherverbrauch: Erhöhte Stabilität auch bei stundenlangen Gottesdiensten",
                "Schnelle Cache-Bereinigung: 1-Klick-Bereinigung temporärer Dateien in den Dateneinstellungen"
            ]
        },
        {
            "version": "v2.2.5",
            "title": "Fernsteuerung unterstützt die Bibel",
            "date": "10. Juli 2026",
            "description": "Bibelunterstützung für die Fernsteuerung hinzugefügt.",
            "features": [
                "Die Fernsteuerung unterstützt jetzt die Bibelpräsentation"
            ]
        },
        {
            "version": "v2.2.4",
            "title": "Deutsche Sprachunterstützung",
            "date": "15. Juni 2026",
            "description": "Wartungsupdate zur Unterstützung der deutschen Sprache.",
            "features": [
                "Deutsche Sprachunterstützung hinzugefügt"
            ]
        },
        {
            "version": "v2.2.3",
            "title": "Fernsteuerung & Canvas-Shortcuts",
            "date": "12. Juni 2026",
            "description": "Wartungsupdate mit neuen Szenenbildschirmen, Korrekturen beim Laden der Fernsteuerung und Verbesserungen der Tastatursteuerung im Folieneditor.",
            "features": [
                "Neuer Szenenbildschirm-Typ für vielseitige Anzeigen hinzugefügt",
                "Initialisierung der Fernsteuerung korrigiert, sodass die aktive Folie sofort beim Laden angezeigt wird",
                "Kleinere Fehlerbehebungen"
            ]
        },
        {
            "version": "v2.2.2",
            "title": "Stabilität & Leistung",
            "date": "22. April 2026",
            "description": "Kritisches Wartungsupdate mit Screen Wake Lock und Verbesserungen bei verschachtelten Präsentationen.",
            "features": [
                "Screen Wake Lock implementiert, um den Ruhemodus während Live-Präsentationen zu verhindern",
                "Redundante (Snapshot-)Duplikate für Dienstpräsentationen verhindert",
                "Sicherheitsprüfung gegen rekursive Präsentationsverschachtelung hinzugefügt",
                "Allgemeine Stabilitätsverbesserungen und kleinere Fehlerbehebungen"
            ]
        },
        {
            "version": "v2.2.1",
            "title": "Fernsteuerung",
            "date": "12. April 2026",
            "description": "Wartungsupdate mit Fokus auf Schnittstellenstabilität und Verbesserungen der Tastatursteuerung.",
            "features": [
                "Inkonsistentes Leerzeichen-Verhalten bei der Medienwiedergabe behoben",
                "Audio-Umschalter für den Leerzeichen-Shortcut hinzugefügt",
                "Stabilität der globalen Tastaturereignisverarbeitung verbessert",
                "Kleinere UI-Verbesserungen und Fehlerbehebungen"
            ]
        },
        {
            "version": "v2.2.0",
            "title": "Fernsteuerung",
            "date": "10. April 2026",
            "description": "Steuere deine Präsentationen von überall mit nahtloser mobiler Fernbedienung und einheitlicher WLAN-Verbindung.",
            "features": [
                "Fernsteuerung per Mobiltelefon",
                "Einheitliche WLAN-Verbindung für sofortiges Koppeln",
                "Echtzeit-Folienvorschau auf dem Mobilgerät",
                "Touch-optimierte Navigationssteuerung",
                "Fernauswahl und Projektion von Bibelversen",
                "Live-Medienwiedergabesteuerung vom Telefon aus",
                "Override-Steuerung (Schwarzbild, Weißbild, Logo) auf dem Mobilgerät"
            ]
        },
        {
            "version": "v2.1.0",
            "title": "Professioneller Designer",
            "date": "9. April 2026",
            "description": "Dynamische Workspace-Updates mit spezialisierter Folienunterstützung und professionellen Design-Steuerelementen.",
            "features": [
                "Folien-Design-Studio mit pixelgenauem Ebenenmanagement",
                "Spezialisierte Unterstützung für Video-, Bibel- und Timerfolien",
                "Live-Media-Command-Symbolleiste für mühelose Videoprojektion",
                "Smartes .ektp-Format mit automatischer Asset-Bündelung",
                "Flexible Audio-Zeitlinie zum direkten Neuanordnen von Clips",
                "Premium-Animationen für flüssige Zeitlinien-Interaktionen",
                "Neu gestaltete Creative-Symbolleiste für schnellere Asset-Erstellung",
                "Einheitliches Override-Dashboard für Logos und Bildschirmzustände",
                "Bibelansicht-Interaktionsschutz gegen versehentliches Zoomen",
                "Intelligente Canvas-Wiederherstellung für automatisches Workspace-Reset"
            ]
        },
        {
            "version": "v2.0.0",
            "title": "Präsentationsmotor",
            "date": "28. Februar 2026",
            "description": "Großes Update mit dem umfassenden Präsentationsmodus und dem professionellen Canvas-Motor.",
            "features": [
                "Vollständiger „Präsentations“-Arbeitsbereich für das Service-Management",
                "Erweiterte Zeitlinie mit Unterstützung für verschachtelte Präsentationen und Stapel",
                "Geschichteter Canvas-Motor mit Rich-Text, Medienebenen und Z-Index-Steuerung",
                "Integriertes Audio-Ökosystem mit Überblendung und Überlappungserkennung",
                "Service-Workflow-System mit Master-Präsentationsunterstützung",
                "Professioneller PPTX-Import und natives EKT/EKTP-Dateihandling",
                "Studio-Grade-UI/UX mit erweitertem Design-Panel und integrierten Schriftarten"
            ]
        },
        {
            "version": "v1.0.0",
            "title": "Bibel neu gedacht",
            "date": "16. Februar 2026",
            "description": "Erstveröffentlichung der neu gestalteten Bibel-Lese- und Präsentationserfahrung.",
            "features": [
                "Premium-Glasmorphismus-UI/UX-System",
                "Einheitliche Suche nach Büchern, Kapiteln und Schlüsselwörtern",
                "Erweitertes Übersetzungswechseln (Doppel-/Dreifachklick-Shortcuts)",
                "Übersetzungsauswahl mit sprachbasierter Gruppierung",
                "Suchhervorhebung in der gesamten Anwendung",
                "Parallele Mehrübersetzungsanzeige",
                "Hochgestellte Referenzformatierung",
                "Anpassbares Erscheinungsbild mit Bernstein-, Rosen-, Blau- und Stein-Themen",
                "Auswahlverlauf für schnelle Navigation",
                "Bibel-Manager für MyBible- und Zefania-Module"
            ]
        },
        {
            "version": "v0.9.5",
            "title": "Design-Infrastruktur",
            "date": "10. Februar 2026",
            "description": "Große strukturelle Updates am Anpassungsmotor und der Vorschauskalierung.",
            "features": [
                "Neues Design-Studio mit Live-Vorschau",
                "Erweiterter Hintergrundwähler mit Unsplash-Integration",
                "Adaptive Schriftskalierung für alle Bildschirmgrößen",
                "Referenz-Stilvorlagen und Feinabstimmung"
            ]
        }
    ]
};
