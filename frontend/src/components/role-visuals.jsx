import gateway from '../assets/roles/gateway.svg';
import arrival from '../assets/roles/arrival.svg';
import departure from '../assets/roles/departure.svg';
import control from '../assets/roles/control.svg';
import insight from '../assets/roles/insight.svg';
import './role-visuals.css';

const art = { gateway, arrival, departure, control, insight };

export function RoleArt({ scene, className = '' }) {
  return <img className={`role-art no-print ${className}`} src={art[scene]}
    width={620} height={scene === 'control' ? 482 : 434} alt="" aria-hidden="true" />;
}

export function MetricStrip({ label, items, className = '' }) {
  return (
    <dl className={`metric-strip ${className}`} aria-label={label}>
      {items.map(({ label: name, value }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd className="type-code">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
