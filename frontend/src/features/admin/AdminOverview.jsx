import { MetricStrip, RoleArt } from '../../components/role-visuals.jsx';
import { summarizeCapacity } from '../../lib/dashboard.js';
import { isActive } from './adminModel.js';

export function AdminHeading({ id, title, description, headingRef, children }) {
  return (
    <header className="admin-heading on-asphalt">
      <div className="admin-heading-content">
        <h1 id={id} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
        <p className="admin-description">{description}</p>
        {children}
      </div>
      <RoleArt scene="control" className="admin-hero-art" />
    </header>
  );
}

function registeredStatus(rows, label) {
  const all = { label, value: rows.length };
  if (!rows.every(row => [true, false, 1, 0].includes(row.active))) return [all];
  const active = rows.filter(row => isActive(row.active)).length;
  return [all, { label: 'Aktif', value: active }, { label: 'Nonaktif', value: rows.length - active }];
}

export function AdminMetrics({ section, rows }) {
  let items;
  switch (section) {
    case 'users':
      items = registeredStatus(rows, 'Total akun');
      break;
    case 'rates':
      items = registeredStatus(rows, 'Total tarif');
      break;
    case 'areas': {
      const active = summarizeCapacity(rows.filter(row => isActive(row.active)));
      items = [{ label: 'Total area', value: rows.length }];
      if (active) items.push(
        { label: 'Kapasitas aktif', value: active.capacity },
        { label: 'Terisi (area aktif)', value: active.occupied },
        { label: 'Tersedia (area aktif)', value: active.available }
      );
      break;
    }
    case 'vehicles':
      items = [
        { label: 'Kendaraan di halaman', value: rows.length },
        { label: 'Jenis di halaman', value: new Set(rows.map(row => row.vehicle_type)).size }
      ];
      break;
    default:
      return null;
  }
  return <MetricStrip className="admin-metrics" label="Ringkasan pengelolaan" items={items} />;
}
