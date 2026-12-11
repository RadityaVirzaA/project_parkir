import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, CircleAlert, Eye, EyeOff } from 'lucide-react';
import { Button, Field, LoadingIndicator, Notice, Wordmark } from '../../components/ui.jsx';
import { RoleArt } from '../../components/role-visuals.jsx';
import { useAuth } from './AuthContext.jsx';
import './login.css';

function Signboard() {
  return (
    <aside className="auth-sign on-asphalt" aria-label="Identitas RUANG.">
      <p className="auth-sign-label" lang="en">Parking Management System</p>
      <div className="auth-sign-content">
        <div className="auth-brand">
          <Wordmark as="p" className="auth-sign-name" />
          <p className="auth-tagline" lang="en">Every space matters.</p>
        </div>
        <RoleArt scene="gateway" className="auth-markings" />
      </div>
      <footer className="auth-sign-footer">Sistem manajemen parkir</footer>
    </aside>
  );
}

function loginErrorMessage(error) {
  if (error.code === 'LOGIN_FAILED') return 'Nama pengguna atau kata sandi salah, atau akun tidak aktif.';
  if (error.code === 'LOGIN_THROTTLED') return 'Terlalu banyak percobaan masuk. Coba lagi sebentar.';
  if (error.status === 400) return 'Periksa kembali nama pengguna dan kata sandi.';
  return 'Masuk belum berhasil. Coba lagi.';
}

export default function LoginPage() {
  const { signIn, sessionMessage } = useAuth();
  // Simpan isian login agar React memperbarui form saat pengguna mengetik. #login #state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const usernameInput = useRef(null);
  const passwordInput = useRef(null);
  const focusTarget = useRef(null);
  const sending = useRef(false);

  useEffect(() => {
    if (sessionMessage && document.activeElement === document.body) usernameInput.current?.focus();
  }, [sessionMessage]);

  useLayoutEffect(() => {
    focusTarget.current?.focus();
    focusTarget.current = null;
  }, [fieldErrors, submitError]);

  function updateField(name, setter, value) {
    setter(value);
    setSubmitError('');
    setFieldErrors(errors => errors[name] ? { ...errors, [name]: '' } : errors);
  }

  async function submit(event) {
    // Tahan pengiriman bawaan form agar halaman tetap terbuka.
    event.preventDefault();
    if (sending.current) return;
    // Rapikan nama pengguna dan periksa isian yang kosong. #login #validasi
    const cleanUsername = username.trim();
    const errors = {};
    if (!cleanUsername) errors.username = 'Masukkan nama pengguna.';
    if (!password) errors.password = 'Masukkan kata sandi.';
    setSubmitError('');
    if (errors.username || errors.password) {
      focusTarget.current = errors.username ? usernameInput.current : passwordInput.current;
      setFieldErrors(errors);
      return;
    }

    sending.current = true;
    setPending(true);
    setVisible(false);
    setFieldErrors({});
    try {
      // Kirim kredensial setelah pemeriksaan form lolos. #login
      await signIn({ username: cleanUsername, password });
    } catch (error) {
      focusTarget.current = passwordInput.current;
      // Ubah galat login menjadi pesan yang dapat dibaca pengguna. #error #pesan-gagal
      setSubmitError(loginErrorMessage(error));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <main className="auth-main">
      <Signboard />
      <section id="konten" className="auth-form" aria-labelledby="login-title" tabIndex={-1}>
        <div className="auth-form-inner">
          <Wordmark as="p" className="auth-form-mark" />
          <header className="auth-form-heading">
            <h1 id="login-title">Masuk</h1>
            <p>Gunakan akun operasional Anda.</p>
          </header>
          {/* Hubungkan form ke submit dan tandai kondisi saat permintaan login berjalan. #login #loading */}
          <form className="form-stack" onSubmit={submit} aria-busy={pending} noValidate>
            <Field id="username" label="Nama pengguna" error={fieldErrors.username}>
              <input
                ref={usernameInput}
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={50}
                value={username}
                onChange={event => updateField('username', setUsername, event.target.value)}
                readOnly={pending}
                required
              />
            </Field>
            <Field
              id="password"
              label="Kata sandi"
              error={fieldErrors.password}
              actionPlacement="inside"
              action={(
                <Button
                  variant="icon"
                  className="auth-toggle"
                  aria-controls="password"
                  aria-label="Tampilkan kata sandi"
                  aria-pressed={visible}
                  onClick={() => setVisible(value => !value)}
                  disabled={pending}
                >
                  {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                </Button>
              )}
            >
              <input
                ref={passwordInput}
                name="password"
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={128}
                value={password}
                onChange={event => updateField('password', setPassword, event.target.value)}
                readOnly={pending}
                required
              />
            </Field>
            <Button className="auth-submit" variant="ink" type="submit" disabled={pending} aria-busy={pending}>
              <span>{pending ? 'Memeriksa akun…' : 'Masuk'}</span>
              {pending ? <LoadingIndicator /> : <ArrowRight className="auth-submit-arrow" size={21} aria-hidden="true" />}
            </Button>
          </form>
          <div className="auth-feedback">
            {submitError ? (
              <Notice tone="error" className="auth-error">
                <CircleAlert size={19} aria-hidden="true" />
                <span>{submitError}</span>
              </Notice>
            ) : sessionMessage && <Notice tone="warning">{sessionMessage}</Notice>}
          </div>
          <p className="sr-only" role="status">{pending ? 'Memeriksa akun…' : ''}</p>
        </div>
      </section>
    </main>
  );
}
