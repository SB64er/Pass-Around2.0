export interface Scored {
  id: string | number;
  name: string;
  score: number;
}

export interface Ranked<T extends Scored> {
  item: T;
  /** Platz nach Wettkampf-Rangfolge (Gleichstand = gleicher Platz, z. B. 1, 1, 3). */
  place: number;
}

/** Sortiert absteigend nach Punkten; bei Gleichstand stabil in Originalreihenfolge. */
export function rank<T extends Scored>(items: readonly T[]): Ranked<T>[] {
  const sorted = items.map((item, i) => ({ item, i })).sort((a, b) => b.item.score - a.item.score || a.i - b.i);
  let place = 0;
  let prev: number | null = null;
  return sorted.map(({ item }, k) => {
    if (prev === null || item.score !== prev) place = k + 1;
    prev = item.score;
    return { item, place };
  });
}

export const pointsLabel = (n: number) => `${n} ${n === 1 ? 'Punkt' : 'Punkte'}`;
