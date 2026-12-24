# Sauerstern

*Bau dein Zuhause zwischen den Sternen.* Ein Weltraumspiel für Browser, Handy und PC: Baue deine Raumstation aus, fliege ins All, sammle Material und komm zurück, bevor der Sauerstoff ausgeht.

**Spielen:** https://johannesrabauer.github.io/k-space-work/

## So funktioniert es

- Gesammeltes Material landet sofort im Lager der Station.
- Im Lager kannst du Funde anschauen und aussortieren. Aussortiertes wird zu Münzen für Verbesserungen.
- Auf der markierten Baustelle baust du mit Material das nächste Modul.
- Ist der Sauerstoff leer, bringt dich die Rettungsrakete ins Weltraum-Krankenhaus und danach zurück zur Station.
- Ist das Sprungtor gebaut, geht es in den nächsten Sektor. In Sektor 8 entzündest du den Sauerstern. Danach geht es endlos weiter oder in einer neuen Galaxie von vorn, mit Bonus und allem Gesammelten.
- Ränge, Missionen und Erfolge belohnen am Anfang oft und später seltener, dafür größer.
- Kombos beim schnellen Sammeln, seltene Fundstücke in Geschenken und ein Sammelalbum.
- Jeder neue Sektor kostet mehr, bringt neue Gegner und einen Münzbonus.
- Mit jedem Modul wird die Station prächtiger: Lampen, Antennen, goldene Bögen, Hologramm, schwebende Lichter, Leuchtfeuer. Jeder Sektor hat eigene Farben.
- Schmuckstücke für Münzen und eine Crew aus acht verirrten Astronauten bleiben für immer auf der Station.
- Was leuchtet, kann man sammeln. Dunkle, glühende Brocken mit rotem Ring tun weh.
- Neues mit der Zeit: Wracks, Sternschnuppen, Frachter, ab Sektor 2 Wurmlöcher und ein Wächter, in Sektor 3 Schwarze Löcher, in 4 Luftblumen, in 5 Sternenströme, in 6 Glutregen, in 7 Kometen.
- Sternsplitter für dauerhafte Verbesserungen und ein Tagesgeschenk, bei dem verpasste Tage nichts kosten.
- Drei Ansichten, jederzeit umschaltbar (Knopf rechts oder Taste V): 2D von oben, 3D mit schräger Kamera und Ego-Perspektive aus dem Helm mit sichtbaren Händen. Die ganze Fläche unter der Luftblase ist die Station: Durch acht Eingänge geht es zu Fuß hinein und wieder hinaus.

Steuerung: Finger oder Maus ziehen, oder WASD / Pfeiltasten. In der Ego-Perspektive: hoch/runter fliegen, links/rechts drehen, umsehen mit dem zweiten Finger oder nach einem Klick ins Bild mit der Maus (dann gehen A/D seitwärts). Sprache (Deutsch/Englisch) und Ton lassen sich im Spiel umstellen.

## Zu zweit spielen

Auf dem Startbildschirm oder in den Einstellungen „Zu zweit spielen“ wählen. Einer öffnet einen Raum und bekommt einen Code mit fünf Zeichen, der andere gibt ihn ein oder öffnet den Einladungslink.

- Gespielt wird an der Station des Gastgebers. Lager, Münzen und Baustelle gehören beiden. Der Spielstand des Gasts bleibt unberührt, er bringt Münzen und Fundstücke mit nach Hause.
- Dicht beieinander teilen sich beide die Luft, und Wracks sind zu zweit doppelt so schnell geborgen.
- Es gibt keinen eigenen Server: Die Browser verbinden sich direkt (WebRTC). Nur zum Finden über den Code dient der kostenlose öffentliche Vermittler von [PeerJS](https://peerjs.com). In streng abgeschotteten Netzen kann die direkte Verbindung scheitern.

### Partner-Stationen

Eine Partner-Station gehört genau zwei Spielern. Beim ersten Mal verbinden sie sich mit einem Code, danach finden sich ihre Geräte von selbst: Beide öffnen die Station und tippen auf „Verbinden“. Beide speichern die ganze Station, und beim Verbinden gilt die neuere Fassung.

## Spielstände und Google Drive

- Bis zu zwölf Spielstände nebeneinander, eigene und Partner-Stationen (Startbildschirm, Knopf 💾).
- Gespeichert wird im Browser. Wer möchte, meldet sich mit Google an: Dann liegen die Spielstände zusätzlich in einem versteckten Ordner im eigenen Google Drive (`drive.appdata`), und man kann auf jedem Gerät weiterspielen. Einen eigenen Server gibt es nicht ([Datenschutz](privacy.html)).
- Die Google-Anmeldung braucht eine OAuth-Client-ID in `src/cloud.js` (`CLIENT_ID`). Ist sie leer, blendet das Spiel die Funktion aus.
- Zum Testen ohne Google-Konto: `tools/fakegoogle.js`.

## Lokal starten

Das Spiel besteht nur aus statischen Dateien, ohne Build-Schritt:

```
python -m http.server 8765
```

Dann http://localhost:8765 öffnen.

## Deployment

Jeder Push auf `main` veröffentlicht das Spiel automatisch über GitHub Actions auf GitHub Pages (`.github/workflows/pages.yml`).

## Fremdcode

Die 3D-Ansicht nutzt [three.js](https://threejs.org) (MIT-Lizenz), abgelegt in `vendor/`.
Der Koop-Modus nutzt [PeerJS](https://peerjs.com) (MIT-Lizenz), ebenfalls in `vendor/`.
