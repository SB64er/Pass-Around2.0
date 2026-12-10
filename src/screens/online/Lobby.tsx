import { useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { Dock, DockBack, DockGlass, DockHint, DockPrimary } from '../../components/Dock';
import { GameCard } from '../../components/GameCard';
import { IconCopy, IconShare } from '../../components/Icons';
import { copyCode, invite } from '../../components/LobbyCode';
import { Ranking } from '../../components/Ranking';
import { Screen, TitleBlock } from '../../components/Screen';
import { LIMITS } from '../../config/app';
import { MODES, ROUTES } from '../../config/modes';
import { fx } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import { formatCode } from '../../lib/share';
import { toOnlineError } from '../../online/errors';
import { online, useOnline, type Connection } from '../../online/store';
import type { LobbyState, OnlinePlayer } from '../../online/types';
import { confirmDialog, toast } from '../../store/ui';

/** Führt eine Online-Aktion mit Ladezustand und Fehlermeldung aus. */
function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast(toOnlineError(e).message, true);
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

/** Wartelobby und Spielansichten aller Online-Modi – gesteuert durch den Serverzustand. */
export default function Lobby() {
  const { session, state, conn, ended } = useOnline();
  const { reset } = useNav();

  if (!session) return <Navigate to={ROUTES.online} replace state={{ ended }} />;
  if (!state || state.lobby.id !== session.lobbyId) {
    return (
      <Screen label="Verbinde">
        <TitleBlock eyebrow="Online" title="Verbinde …" />
        <div className="scroll">
          <div className="status-line">
            <span className="spinner" style={{ width: 16, height: 16, color: 'var(--accent)' }} />
            {conn === 'offline' ? 'Keine Verbindung – neuer Versuch läuft …' : 'Lobby wird geladen …'}
          </div>
        </div>
        <Dock>
          <DockGlass
            icon="leave"
            onClick={async () => {
              await online.leave();
              reset(ROUTES.online);
            }}
          >
            Lobby verlassen
          </DockGlass>
        </Dock>
      </Screen>
    );
  }

  const leave = async () => {
    const isHost = state.me.isHost;
    const others = state.players.length > 1;
    const ok = await confirmDialog({
      title: state.lobby.status === 'playing' ? 'Spiel verlassen?' : 'Lobby verlassen?',
      message:
        isHost && others
          ? 'Ein anderer Spieler wird Host. Die anderen können weiterspielen.'
          : others
            ? 'Du kannst später mit dem Code wieder beitreten.'
            : 'Die Lobby wird geschlossen.',
      confirmLabel: 'Verlassen',
    });
    if (!ok) return;
    await online.leave();
    toast('Lobby verlassen');
    reset(ROUTES.home);
  };

  const key = `${state.lobby.status}-${state.lobby.mode === 'best' ? state.lobby.phase : 'x'}`;
  const props = { state, conn, leave };
  return (
    <div key={key} style={{ display: 'contents' }}>
      {state.lobby.status === 'waiting' ? (
        <WaitingRoom {...props} />
      ) : state.lobby.mode !== 'best' ? (
        <CardView {...props} />
      ) : state.lobby.phase === 'answering' ? (
        <AnswerView {...props} />
      ) : state.lobby.phase === 'voting' ? (
        <VoteView {...props} />
      ) : (
        <ResultsView {...props} />
      )}
    </div>
  );
}

interface ViewProps {
  state: LobbyState;
  conn: Connection;
  leave: () => void;
}

const seatOf = (p: OnlinePlayer) => p.seat;
const hostName = (s: LobbyState) => s.players.find((p) => p.isHost)?.name ?? 'der Host';

function PlayerList({ state, show }: { state: LobbyState; show?: (p: OnlinePlayer) => ReactNode }) {
  return (
    <div className="group">
      {state.players.map((p) => (
        <div className="row" key={p.id}>
          <Avatar name={p.name} index={seatOf(p)} inactive={!p.active} />
          <span className="row-name" style={!p.active ? { color: 'var(--text2)' } : undefined}>
            {p.name}
          </span>
          {!p.active && <span className="tag muted">getrennt</span>}
          {p.id === state.me.id && <span className="tag">Du</span>}
          {p.isHost && <span className="tag accent">Host</span>}
          {show?.(p)}
        </div>
      ))}
    </div>
  );
}

function SyncBadge({ state, conn }: { state: LobbyState; conn: Connection }) {
  const off = conn === 'offline';
  return (
    <span className={`sync ${off ? 'off' : ''}`} role="status">
      <span className="avatar-stack" aria-hidden="true">
        {state.players.slice(0, 5).map((p) => (
          <Avatar key={p.id} name={p.name} index={seatOf(p)} inactive={!p.active} />
        ))}
      </span>
      {off ? 'Verbinde neu …' : 'Synchron'}
    </span>
  );
}

function ModeChip({ state }: { state: LobbyState }) {
  return (
    <span className="mode-chip glass">
      <span className="dot" style={{ background: 'var(--accent)' }} />
      {MODES[state.lobby.mode].name} · Online
    </span>
  );
}

// ---------------------------------------------------------------------------
function WaitingRoom({ state, leave }: ViewProps) {
  const { busy, run } = useAction();
  const isHost = state.me.isHost;
  const activeCount = state.players.filter((p) => p.active).length;
  const canStart = activeCount >= LIMITS.minOnlinePlayers;
  const status = isHost
    ? canStart
      ? `${activeCount} Spieler bereit. Du kannst das Spiel starten.`
      : 'Warte auf Spieler … Teile den Code mit deinen Freunden.'
    : `Warte, bis ${hostName(state)} das Spiel startet …`;

  return (
    <Screen label="Wartelobby">
      <TitleBlock eyebrow={`Online · ${MODES[state.lobby.mode].name}`} title="Wartelobby" />
      <div className="scroll gap-14">
        <div className="lobby-code-card">
          <span className="code-text">
            <span>Lobby-Code</span>
            <span data-testid="lobby-code">{formatCode(state.lobby.code)}</span>
          </span>
          <button type="button" className="tint-round" aria-label="Code kopieren" onClick={() => copyCode(state.lobby.code)}>
            <IconCopy size={20} />
          </button>
          <button type="button" className="tint-round" aria-label="Einladungslink teilen" onClick={() => invite(state.lobby.code)}>
            <IconShare size={20} />
          </button>
        </div>
        <div className="mode-pill-row">
          <span>Spielmodus</span>
          <span className="pill">
            <span className="dot" style={{ width: 7, height: 7, background: 'var(--accent)' }} />
            {MODES[state.lobby.mode].name}
          </span>
        </div>
        <div className="label" style={{ marginTop: 8 }}>
          <span>Verbundene Spieler</span>
          <span>{state.players.length}</span>
        </div>
        <PlayerList state={state} />
        <div className="status-line">
          <span className={!isHost || !canStart ? 'pulse-dot' : 'dot'} style={{ background: 'var(--accent)' }} />
          <span>{status}</span>
        </div>
      </div>
      <Dock>
        {isHost ? (
          <>
            <DockBack close label="Lobby verlassen" onClick={leave} />
            <DockPrimary onClick={() => run('start', online.start)} disabled={!canStart} loading={busy === 'start'}>
              Spiel starten
            </DockPrimary>
          </>
        ) : (
          <DockGlass icon="leave" onClick={leave}>
            Lobby verlassen
          </DockGlass>
        )}
      </Dock>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
function CardView({ state, conn, leave }: ViewProps) {
  const { busy, run } = useAction();
  const wild = state.lobby.mode === 'wild';
  const isHost = state.me.isHost;
  const card = state.card;
  const active = state.players.filter((p) => p.active);
  const readyCount = active.filter((p) => p.ready).length;
  const me = state.players.find((p) => p.id === state.me.id);

  const next = () => run('next', () => online.next(state.lobby.round));
  const toggleReady = () => {
    fx();
    void run('ready', () => online.ready(!me?.ready));
  };

  return (
    <Screen label={`${MODES[state.lobby.mode].name} – Online`}>
      <div className="game">
        <div className="game-top">
          <ModeChip state={state} />
          <SyncBadge state={state} conn={conn} />
        </div>
        <p className="game-hint">
          {wild ? 'Deine persönliche Frage – die anderen haben eine eigene.' : 'Alle sehen gerade dieselbe Frage.'}
        </p>
        <GameCard
          face={{
            key: card ? `${state.lobby.round}-${card.id}` : 'none',
            theme: card?.categoryName ?? 'Kein Thema',
            color: card?.color ?? 'var(--text3)',
            text: card?.text ?? 'Keine Karte verfügbar',
          }}
          tappable={!wild && isHost && !busy}
          swipe={false}
          onTap={next}
          footer={`Runde ${state.lobby.round}${wild ? ` · ${readyCount}/${active.length} bereit` : ''}`}
        />
        {wild && isHost && readyCount > 0 && readyCount < active.length && (
          <button
            type="button"
            className="link-btn"
            style={{ marginTop: 36, height: 40, background: 'transparent' }}
            onClick={next}
            disabled={!!busy}
          >
            Nicht auf alle warten – nächste Runde
          </button>
        )}
      </div>
      <Dock>
        <DockBack close label="Spiel verlassen" onClick={leave} />
        {wild ? (
          <DockPrimary onClick={toggleReady} loading={busy === 'ready'}>
            {me?.ready ? `Bereit ✓ (${readyCount}/${active.length})` : 'Bereit für die nächste Runde'}
          </DockPrimary>
        ) : isHost ? (
          <DockPrimary onClick={next} loading={busy === 'next'}>
            Nächste Karte
          </DockPrimary>
        ) : (
          <DockHint>{hostName(state)} deckt die nächste Karte auf</DockHint>
        )}
      </Dock>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
function QuestionCard({ state }: { state: LobbyState }) {
  const c = state.card;
  return (
    <div className="question-card">
      <span className="card-theme">
        <span className="dot" style={{ background: c?.color }} />
        {c?.categoryName}
      </span>
      <span className="q">{c?.text}</span>
    </div>
  );
}

function AnswerView({ state, conn, leave }: ViewProps) {
  const { busy, run } = useAction();
  const [answer, setAnswer] = useState('');
  const sent = state.me.answered;
  const answeredCount = state.players.filter((p) => p.answered).length;
  const isHost = state.me.isHost;
  const send = () => {
    if (!answer.trim()) return;
    void run('answer', async () => {
      await online.answer(answer);
      fx('success');
    });
  };

  return (
    <Screen label="Best Answer – Antworten">
      <div className="scroll gap-16" style={{ paddingTop: 'calc(var(--safe-top) + 22px)' }}>
        <div className="game-top">
          <ModeChip state={state} />
          <SyncBadge state={state} conn={conn} />
        </div>
        <span className="game-right" style={{ marginTop: -6, padding: '0 6px' }}>
          Runde {state.lobby.round}
        </span>
        <QuestionCard state={state} />
        {!sent ? (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="label">
                <span>Deine Antwort</span>
                <span className="count">
                  {answer.length} / {LIMITS.maxAnswerLength}
                </span>
              </span>
              <textarea
                className="text-area"
                style={{ height: 120 }}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                maxLength={LIMITS.maxAnswerLength}
                placeholder="Schreib etwas Lustiges, Kluges oder Absurdes …"
                enterKeyHint="send"
              />
            </label>
            <p className="note">Antworten bleiben bis zur Abstimmung anonym.</p>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="label">
              <span>Antworten</span>
              <span>
                {answeredCount}/{state.players.length}
              </span>
            </span>
            <PlayerList
              state={state}
              show={(p) => (
                <span style={{ fontSize: 15, fontWeight: 600, color: p.answered ? 'var(--accent-text)' : 'var(--text2)' }}>
                  {p.answered ? 'Fertig' : 'schreibt …'}
                </span>
              )}
            />
            {isHost && answeredCount >= 2 && answeredCount < state.players.length && (
              <button type="button" className="link-btn" onClick={() => run('force', online.force)} disabled={!!busy}>
                Abstimmung jetzt starten
              </button>
            )}
          </div>
        )}
      </div>
      <Dock>
        <DockBack close label="Spiel verlassen" onClick={leave} />
        {sent ? (
          <DockHint>Warte auf die anderen …</DockHint>
        ) : (
          <DockPrimary onClick={send} disabled={!answer.trim()} loading={busy === 'answer'}>
            Antwort senden
          </DockPrimary>
        )}
      </Dock>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
function VoteView({ state, leave }: ViewProps) {
  const { busy, run } = useAction();
  const [sel, setSel] = useState<string | null>(null);
  const voted = state.myVote != null;
  const votedCount = state.players.filter((p) => p.voted).length;
  const canVote = state.answers.some((a) => !a.mine);
  const submit = () => {
    if (!sel) return;
    void run('vote', async () => {
      await online.vote(sel);
      fx('success');
    });
  };

  return (
    <Screen label="Beste Antwort wählen">
      <TitleBlock eyebrow={`Best Answer · Runde ${state.lobby.round}`} title="Beste Antwort wählen" />
      <div className="scroll gap-10">
        <p style={{ margin: '0 6px 8px', fontSize: 17, lineHeight: 1.4, color: 'var(--text2)' }}>{state.card?.text}</p>
        <div role="radiogroup" aria-label="Antworten" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {state.answers.map((a, i) => {
            const selected = (voted ? state.myVote : sel) === a.id;
            return (
              <button
                type="button"
                key={a.id}
                role="radio"
                aria-checked={selected}
                className={`vote ${selected ? 'selected' : ''}`}
                disabled={a.mine || voted}
                style={voted && !a.mine ? { opacity: selected ? 1 : 0.6 } : undefined}
                onClick={() => {
                  fx();
                  setSel(a.id);
                }}
              >
                <span className="letter">{'ABCDEFGHIJKL'.charAt(i)}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span className="text">{a.text}</span>
                  {a.mine && <span style={{ fontSize: 13, color: 'var(--text2)' }}>Deine Antwort</span>}
                </span>
              </button>
            );
          })}
        </div>
        <p className="note" style={{ marginTop: 6 }}>
          {voted
            ? `Stimme abgegeben. ${votedCount} von ${state.players.length} haben abgestimmt.`
            : 'Für die eigene Antwort kannst du nicht stimmen. Die Punkte werden automatisch verteilt.'}
        </p>
        {state.me.isHost && votedCount >= 1 && (
          <button type="button" className="link-btn" onClick={() => run('force', online.force)} disabled={!!busy}>
            Abstimmung jetzt auswerten
          </button>
        )}
      </div>
      <Dock>
        <DockBack close label="Spiel verlassen" onClick={leave} />
        {voted || !canVote ? (
          <DockHint>Warte auf die anderen Stimmen …</DockHint>
        ) : (
          <DockPrimary onClick={submit} disabled={!sel} loading={busy === 'vote'}>
            Stimme abgeben
          </DockPrimary>
        )}
      </Dock>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
function ResultsView({ state, leave }: ViewProps) {
  const { busy, run } = useAction();
  const winners = state.winners ?? [];
  const isHost = state.me.isHost;
  return (
    <Screen label="Gemeinsame Rangliste">
      <TitleBlock eyebrow={`Runde ${state.lobby.round} · Best Answer · Online`} title="Gemeinsame Rangliste" />
      <div className="scroll" style={{ gap: 0 }}>
        {winners.length > 0 ? (
          <div className="win-banner">
            <span className="k">{winners.length > 1 ? 'Gleichstand – beste Antworten' : 'Beste Antwort dieser Runde'}</span>
            {winners.map((w) => (
              <div key={w.answerId} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="t">«{w.text}»</span>
                <span className="b">
                  von {w.name} · {w.votes} {w.votes === 1 ? 'Stimme' : 'Stimmen'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="win-banner">
            <span className="k">Keine Stimmen</span>
            <span className="b">In dieser Runde wurde kein Punkt vergeben.</span>
          </div>
        )}
        <Ranking entries={state.players.map((p) => ({ id: p.id, name: p.name, score: p.score, colorIndex: p.seat }))} />
        {state.answers.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 20 }}>
            <span className="label">Alle Antworten</span>
            <div className="group">
              {[...state.answers]
                .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
                .map((a) => (
                  <div className="row" key={a.id} style={{ padding: '10px 16px' }}>
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 16, fontWeight: 600, overflowWrap: 'anywhere' }}>{a.text}</span>
                      <span style={{ fontSize: 13, color: 'var(--text2)' }}>{a.author}</span>
                    </span>
                    <span style={{ fontWeight: 700, color: 'var(--accent-text)' }}>{a.votes ?? 0}</span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
      <Dock>
        <DockGlass icon="leave" onClick={leave}>
          Lobby verlassen
        </DockGlass>
        {isHost ? (
          <DockPrimary flex={1.2} onClick={() => run('next', () => online.next(state.lobby.round))} loading={busy === 'next'}>
            Nächste Runde
          </DockPrimary>
        ) : (
          <DockHint>Warte auf {hostName(state)}</DockHint>
        )}
      </Dock>
    </Screen>
  );
}
