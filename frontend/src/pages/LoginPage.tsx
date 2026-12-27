import { FormEvent, useState } from 'react';
import { AlertCircle, Loader2, Lock } from 'lucide-react';
import { api } from '../api/client';
import { AuthUser } from '../modules/otomasi/tracking-email-mitra/types';

interface LoginPageProps {
  onSuccess: (user: AuthUser) => void;
  initialMessage?: string;
}

export function LoginPage({ onSuccess, initialMessage }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialMessage || '');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Mohon isi username dan password Anda.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.login(username.trim(), password);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal login. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell">
      <section className="login-brand">
        <div className="brand-mark">
          <div className="brand-mark-icon">OBL</div>
          <div className="brand-mark-text">
            <strong>OBL Management System</strong>
            <span>Telkom Indonesia · RSO I TREG III</span>
          </div>
        </div>

        <div className="login-brand-copy">
          <h1>Platform Internal Monitoring &amp; Otomasi Pengadaan</h1>
          <p>
            Kelola permintaan dokumen mitra P3 (SPH) dan P7 (SKM), pantau status balasan
            email, serta siapkan fondasi analitik OBL dalam satu tempat yang rapi dan aman.
          </p>
        </div>

        <div className="login-brand-footer">
          Database utama: Google Sheets · Semua aktivitas tombol tercatat otomatis di Audit_Log
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <h2>Masuk ke Akun Anda</h2>
          <p className="subtitle">
            Gunakan akun tim yang sudah didaftarkan (admin atau nama drafter).
          </p>

          {error && (
            <div className="alert alert-error" style={{ marginBottom: 18 }}>
              <div className="alert-body">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="username">Username</label>
              <input
                id="username"
                className="input"
                type="text"
                autoComplete="username"
                placeholder="Contoh: Lutfi atau admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                autoFocus
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan password Anda"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: 8 }}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Memeriksa akun...
                </>
              ) : (
                <>
                  <Lock size={15} />
                  Masuk
                </>
              )}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
