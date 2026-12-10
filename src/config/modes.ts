import type { GameMode } from '../game/types';

/** Spielmodus-Namen (englisch, wie vorgegeben) und Beschreibungen aus dem Designentwurf. */
export const MODES: Record<GameMode, { name: string; local: string; online: string; slug: string }> = {
  one: {
    name: 'One Card',
    slug: 'one-card',
    local: 'Alle beantworten dieselbe Frage. Karte antippen für die nächste.',
    online: 'Alle sehen gleichzeitig dieselbe Frage auf ihrem Smartphone.',
  },
  wild: {
    name: 'Wild Cards',
    slug: 'wild-cards',
    local: 'Jeder beantwortet seine eigene Frage – dann wird weitergegeben.',
    online: 'Jeder erhält eine eigene Frage auf sein Smartphone.',
  },
  best: {
    name: 'Best Answer',
    slug: 'best-answer',
    local: 'Alle antworten auf dieselbe Frage. Die beste Antwort holt den Punkt.',
    online: 'Antworten eintippen, anonym abstimmen, Punkte werden automatisch verteilt.',
  },
};

/** Zentrale Routen – entsprechen der vorgegebenen Navigationsstruktur. */
export const ROUTES = {
  home: '/',
  play: '/spielen',
  local: '/spielen/lokal',
  localOne: '/spielen/lokal/one-card',
  localWild: '/spielen/lokal/wild-cards',
  bestPlayers: '/spielen/lokal/best-answer',
  bestGame: '/spielen/lokal/best-answer/spiel',
  bestWinner: '/spielen/lokal/best-answer/gewinner',
  bestRanking: '/spielen/lokal/best-answer/rangliste',
  online: '/spielen/online',
  createName: '/spielen/online/erstellen',
  createMode: '/spielen/online/erstellen/modus',
  createCode: '/spielen/online/erstellen/code',
  joinName: '/spielen/online/beitreten',
  joinCode: '/spielen/online/beitreten/code',
  lobby: '/spielen/online/lobby',
  cards: '/karten',
  cardNew: '/karten/neu',
  cardEdit: (id: string) => `/karten/${encodeURIComponent(id)}`,
  settings: '/einstellungen',
  info: (topic: InfoTopic) => `/einstellungen/${topic}`,
} as const;

export type InfoTopic = 'anleitung' | 'ueber' | 'verantwortung';
