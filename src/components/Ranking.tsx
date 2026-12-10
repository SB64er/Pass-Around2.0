import { avatarColor, initialOf } from '../game/players';
import { pointsLabel, rank } from '../game/ranking';
import { IconTrophy } from './Icons';

export interface RankEntry {
  id: string | number;
  name: string;
  score: number;
  /** Farbindex für den Avatar */
  colorIndex: number;
}

/** Podest + vollständige Rangliste (Design: Screen "ranking"). */
export function Ranking({ entries }: { entries: RankEntry[] }) {
  const ranked = rank(entries);
  const podiumOrder = [1, 0, 2].filter((k) => k < ranked.length);
  const heights = [116, 86, 64];
  return (
    <>
      <div className="podium" aria-hidden="true">
        {podiumOrder.map((k) => {
          const r = ranked[k];
          const first = k === 0;
          return (
            <div className="podium-col" key={r.item.id}>
              {first && (
                <span style={{ color: 'var(--accent-text)', display: 'flex' }}>
                  <IconTrophy />
                </span>
              )}
              <span
                className="avatar"
                style={{
                  width: first ? 64 : 50,
                  height: first ? 64 : 50,
                  fontSize: first ? 26 : 20,
                  background: avatarColor(r.item.colorIndex),
                  boxShadow: first ? '0 0 0 3px var(--bg), 0 0 0 5.5px var(--accent)' : 'none',
                }}
              >
                {initialOf(r.item.name, r.item.colorIndex)}
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, maxWidth: '100%' }}>
                <span className="pname">{r.item.name}</span>
                <span className="ppts">{pointsLabel(r.item.score)}</span>
              </span>
              <span className={`podium-block ${first ? 'first' : ''}`} style={{ height: heights[k] }}>
                {r.place}
              </span>
            </div>
          );
        })}
      </div>
      <ol className="group" style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label="Rangliste">
        {ranked.map((r) => (
          <li className="rank-row" key={r.item.id}>
            <span className="place">{r.place}</span>
            <span className="avatar sm" style={{ background: avatarColor(r.item.colorIndex) }} aria-hidden="true">
              {initialOf(r.item.name, r.item.colorIndex)}
            </span>
            <span className="row-name">{r.item.name}</span>
            <span className={`score ${r.place === 1 && r.item.score > 0 ? 'lead' : ''}`}>{r.item.score} Pkt.</span>
          </li>
        ))}
      </ol>
    </>
  );
}
