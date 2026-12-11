import { Link, Navigate, Outlet, Route, Routes } from 'react-router';
import { Button, LoadingIndicator, Notice } from './components/ui.jsx';
import { WorkLayout } from './components/WorkLayout.jsx';
import { useAuth } from './features/auth/AuthContext.jsx';
import AdminPage from './features/admin/AdminPage.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import EntrancePage from './features/entrance/EntrancePage.jsx';
import ExitPage from './features/exit/ExitPage.jsx';
import OwnerPage from './features/owner/OwnerPage.jsx';
import { roleHomePath } from './lib/roles.js';

function SessionScreen() {
  const { status, sessionMessage, retrySession, signOut } = useAuth();
  return (
    <main id="konten" className="container-wrap foundation" tabIndex={-1}>
      <h1>{status === 'unavailable' ? 'Sesi belum terverifikasi' : 'Memeriksa sesi'}</h1>
      {status === 'unavailable' ? (
        <>
          <Notice tone="error">{sessionMessage}</Notice>
          <div className="row-actions">
            <Button variant="primary" onClick={() => void retrySession()}>Coba lagi</Button>
            <Button onClick={() => void signOut()}>Ganti akun</Button>
          </div>
        </>
      ) : (
        <Notice className="inline-status"><LoadingIndicator /> Menunggu verifikasi akun.</Notice>
      )}
    </main>
  );
}

function StartingRoute({ login = false }) {
  const { status, user } = useAuth();
  // Tunggu hasil pemeriksaan sesi sebelum memilih halaman awal. #sesi
  if (status === 'checking' || status === 'unavailable') return <SessionScreen />;
  // Arahkan akun yang sudah masuk ke halaman kerja sesuai perannya. #pengalihan #peran
  if (status === 'authenticated') return <Navigate to={roleHomePath(user.role)} replace />;
  return login ? <LoginPage /> : <Navigate to="/masuk" replace />;
}

function RequireRole({ role }) {
  const { status, user } = useAuth();
  if (status === 'checking' || status === 'unavailable') return <SessionScreen />;
  // Arahkan pengunjung tanpa sesi ke halaman login. #pengalihan #hak-akses
  if (status !== 'authenticated') return <Navigate to="/masuk" replace />;
  // Tampilkan halaman anak hanya untuk peran yang diizinkan oleh rute. #hak-akses
  if (user.role === role) return <Outlet />;
  return (
    <WorkLayout>
      <section className="work-message">
        <h1>Akses ditolak</h1>
        <Notice tone="error">Akun ini tidak memiliki akses ke halaman tersebut.</Notice>
        <Link className="text-link" to={roleHomePath(user.role)}>Kembali ke halaman kerja</Link>
      </section>
    </WorkLayout>
  );
}

function MissingPage() {
  const { user } = useAuth();
  return (
    <main id="konten" className="container-wrap foundation" tabIndex={-1}>
      <h1>Halaman tidak ditemukan</h1>
      <Link className="text-link" to={roleHomePath(user?.role)}>
        {user ? 'Kembali ke halaman kerja' : 'Masuk'}
      </Link>
    </main>
  );
}

export default function App() {
  return (
    <>
      <a className="skip-link" href="#konten">Lewati navigasi</a>
      {/* Cocokkan URL dengan halaman dan pasang guard pada kelompok rute kerja. #navigasi */}
      <Routes>
        <Route path="/" element={<StartingRoute />} />
        <Route path="/masuk" element={<StartingRoute login />} />
        <Route element={<RequireRole role="petugas_masuk" />}>
          <Route element={<WorkLayout />}>
            <Route path="/petugas-masuk" element={<EntrancePage />} />
          </Route>
        </Route>
        <Route element={<RequireRole role="petugas_keluar" />}>
          <Route element={<WorkLayout />}>
            <Route path="/petugas-keluar" element={<ExitPage />} />
          </Route>
        </Route>
        <Route element={<RequireRole role="admin" />}>
          <Route element={<WorkLayout />}>
            <Route path="/admin" element={<Navigate to="/admin/akun" replace />} />
            <Route path="/admin/akun" element={<AdminPage section="users" />} />
            <Route path="/admin/tarif" element={<AdminPage section="rates" />} />
            <Route path="/admin/area" element={<AdminPage section="areas" />} />
            <Route path="/admin/kendaraan" element={<AdminPage section="vehicles" />} />
            <Route path="/admin/riwayat" element={<AdminPage section="history" />} />
            <Route path="/admin/log" element={<AdminPage section="logs" />} />
          </Route>
        </Route>
        <Route element={<RequireRole role="owner" />}>
          <Route element={<WorkLayout />}>
            <Route path="/owner/pendapatan" element={<OwnerPage />} />
          </Route>
        </Route>
        <Route path="*" element={<MissingPage />} />
      </Routes>
    </>
  );
}
