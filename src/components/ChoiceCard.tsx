import type { ReactNode } from 'react';
import { IconCheck, IconChevronRight } from './Icons';

export function ChoiceCard({
  icon,
  name,
  desc,
  onClick,
  selected,
  selectable,
  disabled,
}: {
  icon: ReactNode;
  name: string;
  desc: string;
  onClick: () => void;
  selected?: boolean;
  selectable?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`choice ${selected ? 'selected' : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selectable ? !!selected : undefined}
    >
      <span className="choice-icon">{icon}</span>
      <span className="choice-body">
        <span className="choice-name">{name}</span>
        <span className="choice-desc">{desc}</span>
      </span>
      {selectable ? (
        <span className="check">
          <IconCheck />
        </span>
      ) : (
        <IconChevronRight className="chev" />
      )}
    </button>
  );
}
