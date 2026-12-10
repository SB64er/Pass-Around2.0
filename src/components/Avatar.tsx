import { avatarColor, initialOf } from '../game/players';

export function Avatar({
  name,
  index,
  size,
  inactive,
}: {
  name: string;
  index: number;
  size?: 'sm';
  inactive?: boolean;
}) {
  return (
    <span
      className={`avatar ${size ?? ''} ${inactive ? 'inactive' : ''}`}
      style={{ background: avatarColor(index) }}
      aria-hidden="true"
    >
      {initialOf(name, index)}
    </span>
  );
}
