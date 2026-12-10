import { useMemo, useState } from 'react';
import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { IconChevronRight, IconSearch, IconX } from '../../components/Icons';
import { Screen, TitleBlock } from '../../components/Screen';
import { ROUTES } from '../../config/modes';
import { fx } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import { CATEGORIES, isModifiedOriginal, resetCards, useAllCards, useCardOverrides } from '../../store/cards';
import { confirmDialog, toast } from '../../store/ui';

const FILTER_KEY = 'pa.cards.filter';

/** Kartenübersicht mit Suche, Themenfilter und Wiederherstellung des Originalbestands. */
export default function Cards() {
  const cards = useAllCards();
  const overrides = useCardOverrides();
  const { go, back } = useNav();
  const [search, setSearch] = useState('');
  const [filter, setFilterState] = useState<string>(() => sessionStorage.getItem(FILTER_KEY) ?? 'all');
  const setFilter = (f: string) => {
    setFilterState(f);
    try {
      sessionStorage.setItem(FILTER_KEY, f);
    } catch {
      /* ignorieren */
    }
  };

  const term = search.trim().toLowerCase();
  const sections = useMemo(
    () =>
      CATEGORIES.filter((c) => filter === 'all' || filter === c.id)
        .map((c) => ({
          cat: c,
          rows: cards.filter((x) => x.category === c.id && (!term || x.text.toLowerCase().includes(term))),
        }))
        .filter((s) => s.rows.length > 0),
    [cards, filter, term],
  );
  const hasChanges =
    overrides.custom.length > 0 || overrides.deleted.length > 0 || Object.keys(overrides.edited).length > 0;

  const restore = async () => {
    const ok = await confirmDialog({
      title: 'Originalkarten wiederherstellen?',
      message: 'Alle Änderungen, gelöschten Karten und eigenen Karten werden zurückgesetzt.',
      confirmLabel: 'Zurücksetzen',
    });
    if (ok) {
      resetCards();
      fx('success');
      toast('Ursprünglicher Kartenbestand wiederhergestellt');
    }
  };

  return (
    <Screen label="Kartenverwaltung">
      <TitleBlock eyebrow={`${cards.length} ${cards.length === 1 ? 'Karte' : 'Karten'}`} title="Karten" />
      <div style={{ padding: '0 20px 12px', flexShrink: 0 }}>
        <label className="search glass">
          <IconSearch />
          <span className="sr-only">Karten durchsuchen</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Karten durchsuchen"
            enterKeyHint="search"
          />
          {search && (
            <button type="button" className="clear-btn" aria-label="Suche löschen" onClick={() => setSearch('')}>
              <IconX />
            </button>
          )}
        </label>
      </div>
      <div className="filters" role="toolbar" aria-label="Nach Kartenthema filtern">
        {[{ id: 'all', name: 'Alle', color: '' }, ...CATEGORIES].map((c) => (
          <button
            type="button"
            key={c.id}
            className={`chip ${filter === c.id ? 'selected' : ''}`}
            aria-pressed={filter === c.id}
            onClick={() => {
              fx();
              setFilter(c.id);
            }}
          >
            {c.color && <span className="dot" style={{ background: c.color }} />}
            {c.name}
          </button>
        ))}
      </div>
      <div className="scroll gap-20">
        {sections.map(({ cat, rows }) => (
          <section key={cat.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="section-head">
              <h2 className="name" style={{ margin: 0 }}>
                <span className="dot" style={{ background: cat.color }} />
                {cat.name}
              </h2>
              <span className="cnt">
                {rows.length} {rows.length === 1 ? 'Karte' : 'Karten'}
              </span>
            </div>
            <div className="group r20">
              {rows.map((c) => (
                <button type="button" key={c.id} className="card-row" onClick={() => go(ROUTES.cardEdit(c.id))}>
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="q">{c.text}</span>
                    {c.custom && <span className="badge">Eigene Karte</span>}
                    {!c.custom && isModifiedOriginal(c.id, overrides) && <span className="badge">Bearbeitet</span>}
                  </span>
                  <IconChevronRight size={16} className="chev" />
                </button>
              ))}
            </div>
          </section>
        ))}
        {sections.length === 0 && (
          <div className="empty">
            <strong>Keine Karten gefunden</strong>
            <span>Passe die Suche an oder erstelle mit «Neue Karte» eine eigene Frage.</span>
          </div>
        )}
        {hasChanges && (
          <button type="button" className="link-btn" onClick={restore}>
            Ursprünglichen Kartenbestand wiederherstellen
          </button>
        )}
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.home)} />
        <DockPrimary onClick={() => go(filter !== 'all' ? `${ROUTES.cardNew}?thema=${filter}` : ROUTES.cardNew)}>
          Neue Karte
        </DockPrimary>
      </Dock>
    </Screen>
  );
}
