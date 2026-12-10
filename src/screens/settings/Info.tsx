import { Navigate, useParams } from 'react-router-dom';
import { Dock, DockBack } from '../../components/Dock';
import { Screen, TitleBlock } from '../../components/Screen';
import { APP_VERSION } from '../../config/app';
import { INFO } from '../../config/info';
import { ROUTES, type InfoTopic } from '../../config/modes';
import { useNav } from '../../lib/nav';

export default function Info() {
  const { topic } = useParams();
  const { back } = useNav();
  const info = INFO[topic as InfoTopic];
  if (!info) return <Navigate to={ROUTES.settings} replace />;
  return (
    <Screen label={info.title}>
      <TitleBlock eyebrow="App-Informationen" title={info.title} />
      <div className="scroll">
        {info.age && (
          <div className="age-card">
            <strong>18+</strong>
            <span>Pass Around ist ausschliesslich für Erwachsene gedacht.</span>
          </div>
        )}
        {info.items.map((i) => (
          <section className="info-card" key={i.h}>
            <h2>{i.h}</h2>
            <p>{i.p}</p>
          </section>
        ))}
        {topic === 'ueber' && (
          <section className="info-card">
            <h2>Version</h2>
            <p>{APP_VERSION}</p>
          </section>
        )}
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.settings)} />
      </Dock>
    </Screen>
  );
}
