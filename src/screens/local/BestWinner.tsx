import { Navigate } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { IconCheck } from '../../components/Icons';
import { Screen, TitleBlock } from '../../components/Screen';
import { ROUTES } from '../../config/modes';
import { fx } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import { awardLocalWinner, selectWinner, useLocalGame } from '../../store/localGame';
import { toast } from '../../store/ui';
import { useActiveCards } from '../../store/useActiveCards';

export default function BestWinner() {
  const game = useLocalGame();
  const { byId, catById } = useActiveCards();
  const { go, back } = useNav();
  if (!game || game.mode !== 'best') return <Navigate to={ROUTES.bestPlayers} replace />;
  if (game.awarded) return <Navigate to={ROUTES.bestRanking} replace />;

  const card = game.deck.current ? byId.get(game.deck.current) : undefined;
  const cat = card ? catById.get(card.category) : undefined;

  const award = () => {
    const w = awardLocalWinner();
    if (!w) return;
    fx('success');
    toast(`+1 Punkt für ${w.name}`);
    go(ROUTES.bestRanking, { replace: true, silent: true });
  };

  return (
    <Screen label="Gewinner auswählen">
      <TitleBlock eyebrow={`Best Answer · Runde ${game.round}`} title="Gewinner auswählen" />
      <div className="scroll gap-16">
        {card && (
          <div className="question-mini">
            <span className="theme">
              <span className="dot" style={{ background: cat?.color, width: 7, height: 7 }} />
              {cat?.name}
            </span>
            <span className="q">{card.text}</span>
          </div>
        )}
        <span className="label" style={{ marginTop: 4 }}>
          Wer hatte die beste Antwort?
        </span>
        <div className="winner-grid" role="radiogroup" aria-label="Gewinner">
          {game.players.map((p, i) => {
            const sel = game.winnerSel === p.id;
            return (
              <button
                type="button"
                key={p.id}
                role="radio"
                aria-checked={sel}
                className={`winner-tile ${sel ? 'selected' : ''}`}
                onClick={() => {
                  fx();
                  selectWinner(p.id);
                }}
              >
                <Avatar name={p.name} index={p.id - 1} />
                <span className="name">{p.name || `Spieler ${i + 1}`}</span>
                <span className="tick">
                  <IconCheck size={13} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.bestGame)} />
        <DockPrimary onClick={award} disabled={game.winnerSel == null}>
          Punkt vergeben
        </DockPrimary>
      </Dock>
    </Screen>
  );
}
