import { describe, expect, it } from 'vitest';
import { draw, makeBag, poolKey } from './bag';
import type { PoolCard } from './types';

const pool = (n: number): PoolCard[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, text: `Frage ${i}`, deck: 'D', color: '#000' }));

describe('Kartenstapel', () => {
  it('keine Wiederholung, bevor alle Karten gezogen wurden', () => {
    const bag = makeBag(pool(20));
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) seen.add(poolKey(draw(bag)!));
    expect(seen.size).toBe(20);
  });
  it('neuer Durchgang wiederholt die letzte Karte nicht direkt', () => {
    for (let run = 0; run < 200; run++) {
      const bag = makeBag(pool(3));
      let last = '';
      for (let i = 0; i < 12; i++) {
        const k = poolKey(draw(bag)!);
        expect(k).not.toBe(last);
        last = k;
      }
    }
  });
  it('leerer Pool liefert null', () => {
    expect(draw(makeBag([]))).toBeNull();
  });
  it('ausgeschlossene Karten werden übersprungen', () => {
    const bag = makeBag(pool(3));
    const ex = [poolKey(pool(3)[0]), poolKey(pool(3)[1])];
    expect(draw(bag, ex)!.id).toBe('c2');
  });
  it('doppelte Karten im Pool werden nur einmal gezählt', () => {
    expect(makeBag([...pool(2), ...pool(2)]).pool.length).toBe(2);
  });
});
