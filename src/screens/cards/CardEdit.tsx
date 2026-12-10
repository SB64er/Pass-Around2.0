import { useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { IconReset, IconTrash } from '../../components/Icons';
import { Screen, TitleBlock } from '../../components/Screen';
import { LIMITS } from '../../config/app';
import { ROUTES } from '../../config/modes';
import { ORIGINAL_CARDS } from '../../data/originalCards';
import { fx } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import {
  CATEGORIES,
  CardValidationError,
  createCard,
  deleteCard,
  isModifiedOriginal,
  updateCard,
  useAllCards,
} from '../../store/cards';
import { confirmDialog, toast } from '../../store/ui';

/** Karte erstellen (/karten/neu) oder bearbeiten/löschen (/karten/:id). */
export default function CardEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const cards = useAllCards();
  const { back } = useNav();
  const existing = id ? cards.find((c) => c.id === id) : undefined;
  const initialTheme = params.get('thema');
  const [text, setText] = useState(existing?.text ?? '');
  const [category, setCategory] = useState(
    existing?.category ?? (CATEGORIES.some((c) => c.id === initialTheme) ? initialTheme! : CATEGORIES[0].id),
  );
  const [error, setError] = useState<string | null>(null);

  if (id && !existing) return <Navigate to={ROUTES.cards} replace />;
  const editing = !!existing;
  const original = existing && !existing.custom ? ORIGINAL_CARDS.find((c) => c.id === existing.id) : undefined;
  const ok = text.trim().length > 0 && text.trim().length <= LIMITS.maxCardLength;
  const dirty = !existing || existing.text !== text.trim() || existing.category !== category;

  const save = () => {
    try {
      if (editing) updateCard(existing.id, text, category);
      else createCard(text, category);
      fx('success');
      toast(editing ? 'Karte gespeichert' : 'Karte erstellt');
      back(ROUTES.cards, { silent: true });
    } catch (e) {
      setError(e instanceof CardValidationError ? e.message : 'Speichern fehlgeschlagen.');
    }
  };

  const remove = async () => {
    if (!existing) return;
    const confirmed = await confirmDialog({
      title: 'Karte löschen?',
      message: existing.custom
        ? 'Diese Karte wird dauerhaft aus allen Spielmodi entfernt.'
        : 'Die Karte wird aus allen Spielmodi entfernt. Über «Ursprünglichen Kartenbestand wiederherstellen» kannst du sie zurückholen.',
      confirmLabel: 'Löschen',
    });
    if (!confirmed) return;
    deleteCard(existing.id);
    toast('Karte gelöscht');
    back(ROUTES.cards, { silent: true });
  };

  const restoreOriginal = () => {
    if (!original) return;
    setText(original.text);
    setCategory(original.category);
    fx();
  };

  return (
    <Screen label={editing ? 'Karte bearbeiten' : 'Karte erstellen'}>
      <TitleBlock eyebrow="Kartenverwaltung" title={editing ? 'Karte bearbeiten' : 'Karte erstellen'} />
      <div className="scroll gap-18">
        <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="label">
            <span>Frage</span>
            <span className="count">
              {text.length} / {LIMITS.maxCardLength}
            </span>
          </span>
          <textarea
            className="text-area"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            maxLength={LIMITS.maxCardLength}
            placeholder="Was möchtest du die Runde fragen?"
            style={{ height: 140, borderRadius: 22, padding: '16px 18px', fontSize: 20, fontWeight: 600, lineHeight: 1.35 }}
          />
        </label>
        {error && (
          <p className="error-note" role="alert">
            {error}
          </p>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="label">Kartenthema</span>
          <div className="theme-chips" role="radiogroup" aria-label="Kartenthema">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c.id}
                role="radio"
                aria-checked={category === c.id}
                className={`theme-chip ${category === c.id ? 'selected' : ''}`}
                onClick={() => {
                  fx();
                  setCategory(c.id);
                }}
              >
                <span className="dot" style={{ background: c.color }} />
                {c.name}
              </button>
            ))}
          </div>
        </div>
        {original && isModifiedOriginal(original.id) && (
          <button type="button" className="link-btn" onClick={restoreOriginal} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <IconReset />
            Originaltext wiederherstellen
          </button>
        )}
        {editing && (
          <button type="button" className="danger-btn" onClick={remove}>
            <IconTrash />
            Karte löschen
          </button>
        )}
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.cards)} />
        <DockPrimary onClick={save} disabled={!ok || !dirty}>
          Sichern
        </DockPrimary>
      </Dock>
    </Screen>
  );
}
