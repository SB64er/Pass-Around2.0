/** Statische Texte: Spielregeln (aus den dokumentierten Prototyp-Regeln) und Neuerungen. */
import { raw } from '../core/html';

export const RULES_HTML = raw(`
<p>Pass Around ist ein Fragen- und Kartenspiel für Erwachsene. Es gibt kein Richtig oder Falsch – nur gute Gespräche.</p>
<h3>Spielmodi</h3><ul>
<li><b>One Card</b> – Alle beantworten dieselbe Frage. Lokal: Karte antippen für die nächste Frage. Online: Jeder schreibt seine Antwort, der Host deckt die nächste Karte auf.</li>
<li><b>Wild Cards</b> – Jeder bekommt seine eigene Frage (ab 2 Spielern). Lokal in fester Reihenfolge – angezeigt wird, wer dran ist.</li>
<li><b>Best Answer</b> – Alle beantworten dieselbe Frage (ab 3 Spielern) und stimmen ab, welche Antwort die beste ist. Lokal wird das Handy weitergegeben, online ist die Abstimmung anonym.</li></ul>
<h3>Best Answer – Platzierung & Punkte</h3><ul>
<li>Platz 1 erhält 3 Punkte, Platz 2 erhält 2 Punkte, Platz 3 erhält 1 Punkt.</li>
<li>Platzierung nach Wettkampf-Logik: Nach einem geteilten Rang wird der nächste Platz übersprungen (z. B. 1, 1, 3).</li>
<li>Zwei Spieler auf Platz 1 erhalten je 2 Punkte, zwei auf Platz 2 je 1 Punkt, zwei auf Platz 3 je 0 Punkte.</li>
<li>Belegen drei oder mehr Spieler mit Stimmen denselben Platz 1, 2 oder 3, gibt es in der ganzen Runde keine Punkte. Stimmen und Plätze werden trotzdem gezeigt.</li>
<li>Spieler mit 0 Stimmen erhalten nie Punkte, teilen sich den letzten Platz und zählen nicht für die Gleichstandsregel.</li>
<li>Online kann niemand für die eigene Antwort stimmen; jede Person hat genau eine Stimme, die nicht geändert werden kann.</li>
<li>Spielrangliste: Gleichstand bei der Gesamtpunktzahl ergibt denselben Platz; angezeigt werden alle Spieler auf Platz 1 bis 3.</li>
<li>Lokal: Gleiche Spielernamen sind nicht erlaubt, damit die Abstimmung eindeutig ist.</li></ul>
<h3>Kartenauswahl</h3><ul>
<li>Karten wiederholen sich erst, wenn alle Karten des gewählten Bestands gespielt wurden. Beim neuen Durchgang kommt die letzte Karte nicht direkt wieder.</li>
<li>Lokale Spiele verwenden die Kartenauswahl in den Einstellungen (Decks und Einzelkarten).</li>
<li>Online wählt der Host beim Erstellen der Lobby die Decks; es gilt seine Kartenaktivierung. Mitspieler müssen die Decks nicht besitzen.</li>
<li>Wild Cards Online: Hat der Pool weniger Karten als aktive Spieler, kann keine Runde gestartet werden – der Host erhält einen Hinweis.</li></ul>
<h3>Online</h3><ul>
<li>Lobbys sind privat (höchstens 10 Spieler). Beitritt nur per Raumcode oder Einladung eines Freundes.</li>
<li>Raumcodes bestehen aus 6 Zeichen ohne verwechselbare Zeichen (kein 0/O, 1/I).</li>
<li>Antworten werden auf der Rückseite der Karte geschrieben, können nicht geändert werden und bleiben verborgen, bis alle geantwortet haben. Es gibt kein Zeitlimit.</li>
<li>Wer die Verbindung verliert, bleibt 60 Sekunden in der Lobby. Danach wird er entfernt und die benötigte Anzahl Antworten/Stimmen angepasst. Wer zurückkehrt, behält seine Punkte.</li>
<li>Wer einem laufenden Spiel beitreten möchte, sendet eine Anfrage an den Host und spielt ab der nächsten Runde mit.</li>
<li>Fallen in einer laufenden Partie zu wenige Spieler übrig, wird die aktuelle Runde noch abgeschlossen; eine neue Runde startet erst, wenn die Mindestanzahl wieder erreicht ist.</li>
<li>Verlässt der Host das Spiel, übernimmt automatisch ein anderer Spieler.</li>
<li>Sprachchat: Mikrofon an/aus, andere stummschalten. Es wird nichts aufgezeichnet. Kein Text-Chat, kein Video.</li></ul>
<h3>Statistiken</h3><ul>
<li>Ein Online-Spiel zählt beim Beenden oder Verlassen, sofern mindestens eine Runde gespielt wurde.</li>
<li>«Best-Answer-Siege» zählt Online-Spiele mit Platz 1 (auch geteilt). «Gesammelte Punkte» = Punkte aus Best Answer Online. Runden zählen lokal und online.</li>
<li>Beste Antwort: berücksichtigt Runden, in denen du Platz 1 erreicht hast (auch geteilt). Bei gleicher Stimmenzahl bleibt die bisherige Antwort.</li></ul>
<h3>Decks</h3><ul>
<li>Standarddecks sind fest vorgegeben; Decks und einzelne Karten lassen sich aktivieren oder deaktivieren.</li>
<li>Deck-Codes eigener Decks sind mehrfach verwendbar. Installierte Decks können live synchronisiert oder als feste Kopie behalten werden. Persönliche Aktivierungen bleiben bei Updates erhalten.</li>
<li>Beim Verschieben einer Karte bleibt ihr Aktivierungsstatus erhalten.</li>
<li>SDecks sind geheim, immer live und nicht teil- oder bearbeitbar. Jeder SDeck-Code funktioniert genau einmal und wird nur bei erfolgreicher Installation verbraucht. Der Ersteller kann allen den Zugriff entziehen.</li>
<li>«Daten zurücksetzen» betrifft Einstellungen, Aktivierungen und laufende lokale Spiele. «Konto löschen» entfernt das gesamte Konto; bereits geteilte Decks bleiben für andere als feste Kopie installiert.</li></ul>`);

export const UPDATES_HTML = raw(`
<h3>Neu in 2.0</h3><ul><li>Online-Lobbys mit Raumcode, Einladungen und Sprachchat</li><li>Best Answer Online mit anonymer Abstimmung</li><li>Eigene Decks, Zusatzdecks mit Live-Synchronisation, geheime SDecks</li><li>Freunde, Benachrichtigungen, Statistiken und «Beste Antwort»</li></ul>
<h3>Änderungen</h3><ul><li>Kartenauswahl für lokale Spiele zentral in den Einstellungen</li><li>Best Answer: neue Punktevergabe (3/2/1) mit Gleichstandsregeln</li></ul>
<h3>Verbesserungen</h3><ul><li>Neues Design für iPhone mit hellem und dunklem Modus</li><li>Karten wiederholen sich erst, wenn alle gespielt wurden</li><li>Lokale Spiele funktionieren auch ohne Internet</li></ul>
<h3>Zukünftige Funktionen</h3><ul><li>Geräteübergreifende Anmeldung (Konto auf mehreren Geräten)</li><li>Weitere Standarddecks</li></ul>`);
