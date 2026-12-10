import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { EmptyDeckNotice } from '../../components/EmptyDeckNotice';
import { IconMinus, IconPlus } from '../../components/Icons';
import { Avatar } from '../../components/Avatar';
import { Screen, TitleBlock } from '../../components/Screen';
import { LIMITS } from '../../config/app';
import { ROUTES } from '../../config/modes';
import { cleanName, displayName, duplicateNames } from '../../game/players';
import { fx } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import { setup, startLocalGame, usePlayerSetup } from '../../store/localGame';
import { useActiveCards } from '../../store/useActiveCards';

/** Best Answer (lokal): Spieler hinzufügen / entfernen, dann Spiel starten. */
export default function BestPlayers() {
  const players = usePlayerSetup();
  const { activeIds, all } = useActiveCards();
  const { go, back } = useNav();
  const n = players.length;
  const dupes = duplicateNames(players);
  const empty = activeIds.length === 0;
  const canStart = n >= LIMITS.minLocalPlayers && dupes.size === 0 && !empty;

  const start = () => {
    if (!canStart) return;
    if (startLocalGame('best', activeIds)) go(ROUTES.bestGame);
  };

  return (
    <Screen label="Best Answer – Spieler">
      <TitleBlock eyebrow="Best Answer · Lokal" title="Spieler" />
      <div className="scroll gap-14">
        {empty && <EmptyDeckNotice hasCards={all.length > 0} />}
        <div className="group">
          {players.map((p, i) => {
            const dupe = dupes.has(cleanName(p.name).toLowerCase());
            return (
              <div className="player-row" key={p.id}>
                <button
                  type="button"
                  className="remove-btn"
                  aria-label={`${displayName(p, i)} entfernen`}
                  disabled={n <= LIMITS.minLocalPlayers}
                  onClick={() => {
                    fx();
                    setup.remove(p.id);
                  }}
                >
                  <IconMinus />
                </button>
                <Avatar name={p.name} index={p.id - 1} />
                <label style={{ flex: 1, minWidth: 0, display: 'flex' }}>
                  <span className="sr-only">Name von Spieler {i + 1}</span>
                  <input
                    className="player-input"
                    value={p.name}
                    onChange={(e) => setup.rename(p.id, e.target.value)}
                    placeholder={`Spieler ${i + 1}`}
                    maxLength={LIMITS.maxNameLength}
                    autoComplete="off"
                    enterKeyHint="next"
                    aria-invalid={dupe || undefined}
                    style={dupe ? { color: 'var(--danger)' } : undefined}
                  />
                </label>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="add-btn"
          disabled={n >= LIMITS.maxLocalPlayers}
          onClick={() => {
            fx();
            setup.add();
          }}
        >
          <span className="plus-dot">
            <IconPlus />
          </span>
          Spieler hinzufügen
        </button>
        {dupes.size > 0 ? (
          <p className="error-note" role="alert">
            Jeder Name darf nur einmal vorkommen.
          </p>
        ) : (
          <p className="note">
            {LIMITS.minLocalPlayers} bis {LIMITS.maxLocalPlayers} Spieler. Tippe auf einen Namen, um ihn zu ändern.
          </p>
        )}
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.local)} />
        <DockPrimary onClick={start} disabled={!canStart}>
          Spiel starten
        </DockPrimary>
      </Dock>
    </Screen>
  );
}
