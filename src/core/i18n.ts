/**
 * Sprache der Benutzeroberfläche (Karteninhalte bleiben immer in der Originalsprache).
 * Wie im Prototyp: Hauptnavigation und zentrale Begriffe sind übersetzt; weitere Texte
 * können hier ergänzt werden.
 */
const EN: Record<string, string> = {
  Spielen: 'Play', Online: 'Online', Karten: 'Cards', Einstellung: 'Settings', Einstellungen: 'Settings',
  'Lokal auf einem iPhone': 'Local on one iPhone', 'Jeder mit eigenem Handy': 'Everyone on their own phone',
  'Spielmodus wählen': 'Choose game mode', 'Alle beantworten dieselbe Frage': 'Everyone answers the same question',
  'Jeder bekommt seine eigene Frage': 'Everyone gets their own question', 'Abstimmen, wer die beste Antwort hat': 'Vote for the best answer',
  Spieler: 'Players', 'Spiel starten': 'Start game', 'Spieler hinzufügen': 'Add player', 'Nächste Karte': 'Next card',
  'Spiel beenden': 'End game', 'Verbleibende Stimmen': 'Votes left', Rundenrangliste: 'Round ranking', Spielrangliste: 'Final ranking',
  'Zur Startseite': 'Back to home', 'Lobby erstellen': 'Create lobby', 'Lobby beitreten': 'Join lobby', Profil: 'Profile',
  Benachrichtigungen: 'Notifications', Freunde: 'Friends', Abbrechen: 'Cancel', Speichern: 'Save', Löschen: 'Delete',
  Kartenauswahl: 'Card selection', Sprache: 'Language', Erscheinungsbild: 'Appearance', Hell: 'Light', Dunkel: 'Dark', System: 'System',
  'Haptisches Feedback': 'Haptic feedback', Soundeffekte: 'Sound effects', Updates: 'Updates', 'Über Pass Around': 'About Pass Around',
  'Daten zurücksetzen': 'Reset data', Standarddecks: 'Standard decks', 'Eigene Karten': 'Own cards', Zusatzdecks: 'Extra decks',
  'Meine Decks': 'My decks', 'Tippe auf die Karte für die nächste Frage': 'Tap the card for the next question', 'ist dran': "it's your turn",
  'Antwort abgeben': 'Submit answer', Abmelden: 'Log out', Statistiken: 'Statistics', 'Beste Antwort': 'Best answer', Weiter: 'Continue',
  Raumcode: 'Room code', Spielername: 'Player name', Spielregeln: 'Game rules', 'Tippe zum Umdrehen': 'Tap to flip', Antworten: 'Answers',
  Abstimmung: 'Voting', 'Nächste Runde': 'Next round', 'Lobby verlassen': 'Leave lobby', 'Spiel verlassen': 'Leave game',
  Einladen: 'Invite', Suchen: 'Search', Installieren: 'Install',
};

let lang: 'de' | 'en' = 'de';
export const setLang = (l: string): void => {
  lang = l === 'en' ? 'en' : 'de';
};
export const getLang = (): 'de' | 'en' => lang;
export const t = (s: string): string => (lang === 'en' && EN[s] ? EN[s] : s);
