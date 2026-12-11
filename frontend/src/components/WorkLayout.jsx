import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { CarFront, ClipboardList, History, LogOut, Menu, SquareParking, Tags, Users, X } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { roleHomePath, roles } from '../lib/roles.js';
import { Button, Wordmark } from './ui.jsx';
import './work-layout.css';

const adminNav = [
  ['Akun pengguna', '/admin/akun', Users],
  ['Tarif parkir', '/admin/tarif', Tags],
  ['Area parkir', '/admin/area', SquareParking],
  ['Kendaraan', '/admin/kendaraan', CarFront],
  ['Riwayat parkir', '/admin/riwayat', History],
  ['Log aktivitas', '/admin/log', ClipboardList]
];

function AdminSidebar({ user, signOut }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef(null);
  const { pathname } = useLocation();

  function closeMenu(path) {
    setExpanded(false);
    if (expanded && path === pathname) toggle.current?.focus();
  }

  return (
    <aside className="admin-sidebar on-asphalt no-print" data-expanded={expanded} onKeyDown={event => {
      if (expanded && event.key === 'Escape') {
        setExpanded(false);
        toggle.current?.focus();
      }
    }}>
      <div className="admin-sidebar-header">
        <div>
          <Wordmark as={Link} to={roleHomePath(user.role)} onClick={() => closeMenu(roleHomePath(user.role))} />
          <p className="admin-sidebar-label">Administrasi</p>
        </div>
        <Button ref={toggle} className="work-logout admin-menu-toggle" aria-expanded={expanded}
          aria-controls="admin-sidebar-panel" onClick={() => setExpanded(value => !value)}>
          {expanded ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          Menu
        </Button>
      </div>
      <div id="admin-sidebar-panel" className="admin-sidebar-panel">
        <nav aria-label="Modul Admin">
          <ul className="admin-sidebar-nav">
            {adminNav.map(([label, path, Icon]) => (
              <li key={path}>
                <NavLink end to={path} onClick={() => closeMenu(path)}>
                  <Icon size={19} aria-hidden="true" /> {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="admin-sidebar-account">
          <p className="admin-account-name">{user.username}</p>
          <Button className="work-logout" onClick={() => void signOut()}>
            <LogOut size={17} aria-hidden="true" /> Keluar akun
          </Button>
        </div>
      </div>
    </aside>
  );
}

export function WorkLayout({ children }) {
  const { user, signOut } = useAuth();
  const operator = user.role === 'petugas_masuk' || user.role === 'petugas_keluar';
  const content = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    // Pindahkan fokus dan gulir ke atas setiap kali alamat halaman berubah. #navigasi #efek
    content.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  // Pakai layout dengan sidebar untuk halaman kerja admin. #komponen
  if (user.role === 'admin') {
    return (
      <div className="admin-workspace">
        <AdminSidebar user={user} signOut={signOut} />
        <main id="konten" ref={content} className="work-main admin-work-main" tabIndex={-1}>
          {children ?? <Outlet />}
        </main>
      </div>
    );
  }

  return (
    <>
      <header className="work-header on-asphalt no-print" data-operator={operator || undefined}>
        <div className="container-wrap work-header-inner">
          <div className="work-identity">
            <Wordmark as={Link} to={roleHomePath(user.role)} aria-label="RUANG., halaman kerja" />
            <span className="work-role">{roles[user.role].label}</span>
          </div>
          <div className="work-account">
            <span className="work-username text-meta">{user.username}</span>
            <Button className="work-logout" onClick={() => void signOut()}>Keluar akun</Button>
          </div>
        </div>
      </header>
      <main id="konten" ref={content} className="work-main container-wrap" data-operator={operator || undefined} tabIndex={-1}>
        {/* Tampilkan isi yang diberikan atau halaman anak dari router. #navigasi #komponen */}
        {children ?? <Outlet />}
      </main>
    </>
  );
}
