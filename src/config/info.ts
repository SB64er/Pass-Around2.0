import type { InfoTopic } from './modes';

/** Texte der App-Informationen (aus dem Designentwurf übernommen und ergänzt). */
export const INFO: Record<InfoTopic, { title: string; age?: boolean; items: { h: string; p: string }[] }> = {
  anleitung: {
    title: 'Spielanleitung',
    items: [
      { h: 'So funktioniert’s', p: 'Eine Karte, eine Frage. Lest sie vor, antwortet ehrlich, lacht viel – und gebt die Karte weiter.' },
      { h: 'One Card', p: 'Alle beantworten dieselbe Frage. Tippt auf die Karte, um die nächste Frage aufzudecken. Online deckt der Host die nächste Karte für alle gleichzeitig auf.' },
      { h: 'Wild Cards', p: 'Jeder beantwortet eine eigene Frage. Lokal wird das Smartphone danach weitergegeben, online bekommt jeder seine Karte direkt aufs Handy. Sobald alle «Bereit» getippt haben, startet die nächste Runde.' },
      { h: 'Best Answer', p: 'Alle beantworten dieselbe Frage. Lokal wählt ihr gemeinsam die beste Antwort, online stimmt ihr anonym ab – für die eigene Antwort kann niemand stimmen. Die beste Antwort gibt einen Punkt, bei Gleichstand erhalten alle Erstplatzierten einen Punkt.' },
      { h: 'Lokal oder online', p: 'Lokal spielt ihr mit einem Smartphone. Online erstellt eine Person eine private Lobby und teilt den sechsstelligen Code oder den Einladungslink – ganz ohne Benutzerkonto.' },
      { h: 'Kartenthemen', p: 'In den Einstellungen bestimmst du, welche Kartenthemen gespielt werden. Das gilt für alle Spielmodi. Online entscheidet die Auswahl des Hosts.' },
    ],
  },
  ueber: {
    title: 'Über Pass Around',
    items: [
      { h: 'Die Idee', p: 'Pass Around ist ein Kartenspiel für entspannte Abende mit Freunden. Es hat seine Wurzeln in der Kifferkultur – und funktioniert genauso gut ganz ohne.' },
      { h: 'Worum es geht', p: 'Lustige, tiefgründige und absurde Gespräche. Keine Gewinner um jeden Preis, sondern gute Geschichten.' },
      { h: 'Privat', p: 'Online-Lobbys sind privat und nur mit Code erreichbar. Ein Benutzerkonto ist nicht nötig. Deine Karten und Einstellungen bleiben auf deinem Gerät.' },
      { h: 'Offline spielen', p: 'Nach dem ersten Laden funktionieren die lokalen Spielmodi, die Kartenverwaltung und die Einstellungen auch ohne Internet. Installiere Pass Around über «Zum Home-Bildschirm» wie eine App.' },
    ],
  },
  verantwortung: {
    title: 'Alters- & Verantwortungshinweise',
    age: true,
    items: [
      { h: 'Gesetze beachten', p: 'Besitz und Konsum von Cannabis sind je nach Land unterschiedlich geregelt. Halte dich an die Gesetze an deinem Ort.' },
      { h: 'Kein Muss', p: 'Das Spiel funktioniert ohne Konsum. Niemand soll zu etwas gedrängt werden – auch nicht zu einer Antwort.' },
      { h: 'Sicher nach Hause', p: 'Fahre nach dem Konsum kein Fahrzeug. Plant den Heimweg vorher.' },
      { h: 'Auf dich achten', p: 'Kenne deine Grenzen. Wenn du dir Sorgen um deinen Konsum machst, wende dich an eine Suchtberatungsstelle in deiner Nähe.' },
    ],
  },
};
