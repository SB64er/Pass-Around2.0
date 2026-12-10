import { Dock, DockBack } from '../../components/Dock';
import { IconChevronRight, IconHaptic, IconSound } from '../../components/Icons';
import { Logo } from '../../components/Logo';
import { Screen, TitleBlock } from '../../components/Screen';
import { Switch } from '../../components/Switch';
import { APP_VERSION } from '../../config/app';
import { INFO } from '../../config/info';
import { ROUTES, type InfoTopic } from '../../config/modes';
import { fx, hapticsSupported, playTick, vibrate } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import { CATEGORIES, useAllCards } from '../../store/cards';
import {
  isCategoryEnabled,
  setAllCategories,
  setCategoryEnabled,
  updateSettings,
  useSettings,
  type Appearance,
} from '../../store/settings';

export default function Settings() {
  const s = useSettings();
  const cards = useAllCards();
  const { go, back } = useNav();
  const canVibrate = hapticsSupported();
  const allOn = s.disabledCategories.length === 0;
  const activeCount = CATEGORIES.filter((c) => isCategoryEnabled(s, c.id)).length;

  return (
    <Screen label="Einstellungen">
      <TitleBlock title="Einstellungen" />
      <div className="scroll" style={{ gap: 0 }}>
        <h2 className="set-head">
          <span>Kartenthemen</span>
          <button
            type="button"
            onClick={() => {
              fx();
              setAllCategories(!allOn, CATEGORIES.map((c) => c.id));
            }}
          >
            {allOn ? 'Alle aus' : 'Alle an'}
          </button>
        </h2>
        <div className="group r20">
          {CATEGORIES.map((c) => {
            const on = isCategoryEnabled(s, c.id);
            const n = cards.filter((x) => x.category === c.id).length;
            return (
              <div className="set-row" key={c.id}>
                <span className="dot" style={{ width: 10, height: 10, borderRadius: 5, background: c.color }} />
                <span className="grow">
                  <span>{c.name}</span>
                  <span className="sub">
                    {n} {n === 1 ? 'Karte' : 'Karten'}
                  </span>
                </span>
                <Switch
                  label={c.name}
                  checked={on}
                  onChange={(v) => {
                    fx();
                    setCategoryEnabled(c.id, v);
                  }}
                />
              </div>
            );
          })}
        </div>
        <p className="set-note" role={activeCount === 0 ? 'alert' : undefined} style={activeCount === 0 ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>
          {activeCount === 0
            ? 'Alle Kartenthemen sind deaktiviert – aktiviere mindestens eines, um zu spielen.'
            : 'Gilt für One Card, Wild Cards und Best Answer – lokal und online.'}
        </p>

        <h2 className="set-head">Erscheinungsbild</h2>
        <div className="group r20" style={{ padding: 10 }}>
          <div className="segmented" role="group" aria-label="Erscheinungsbild">
            {(
              [
                ['dark', 'Dunkel'],
                ['light', 'Hell'],
              ] as [Appearance, string][]
            ).map(([v, label]) => (
              <button
                type="button"
                key={v}
                aria-pressed={s.appearance === v}
                onClick={() => {
                  fx();
                  updateSettings({ appearance: v });
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <h2 className="set-head">Feedback</h2>
        <div className="group r20">
          <div className="set-row">
            <span className="set-icon" style={{ background: '#FF453A' }}>
              <IconSound />
            </span>
            <span className="grow">Soundeffekte</span>
            <Switch
              label="Soundeffekte"
              checked={s.sound}
              onChange={(v) => {
                updateSettings({ sound: v });
                if (v) playTick();
              }}
            />
          </div>
          <div className="set-row">
            <span className="set-icon" style={{ background: '#5E5CE6' }}>
              <IconHaptic />
            </span>
            <span className="grow">
              <span>Haptisches Feedback</span>
              {!canVibrate && <span className="sub">Auf diesem Gerät nicht verfügbar</span>}
            </span>
            <Switch
              label="Haptisches Feedback"
              checked={s.haptic && canVibrate}
              disabled={!canVibrate}
              onChange={(v) => {
                updateSettings({ haptic: v });
                if (v) vibrate(12);
              }}
            />
          </div>
        </div>

        <h2 className="set-head">App-Informationen</h2>
        <div className="group r20">
          {(Object.keys(INFO) as InfoTopic[]).map((t) => (
            <button type="button" key={t} className="set-row" onClick={() => go(ROUTES.info(t))}>
              <span className="grow">{INFO[t].title}</span>
              <IconChevronRight size={16} className="chev" />
            </button>
          ))}
          <div className="set-row">
            <span className="grow">Version</span>
            <span style={{ color: 'var(--text2)' }}>{APP_VERSION}</span>
          </div>
        </div>

        <div className="app-foot">
          <Logo size={40} arrow={false} />
          <strong>Pass Around</strong>
          <span>Ab 18 · Gib die Karte weiter.</span>
        </div>
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.home)} />
      </Dock>
    </Screen>
  );
}
