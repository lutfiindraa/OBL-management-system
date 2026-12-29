import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { AuthUser } from '../modules/otomasi/tracking-email-mitra/types';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            el: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              width?: number;
              locale?: string;
            }
          ) => void;
        };
      };
    };
  }
}

interface LoginPageProps {
  onSuccess: (user: AuthUser) => void;
  initialMessage?: string;
}

const GOOGLE_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

export function LoginPage({ onSuccess, initialMessage }: LoginPageProps) {
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [gsiReady, setGsiReady] = useState(false);
  const [error, setError] = useState(initialMessage || '');

  const isClientConfigured = Boolean(GOOGLE_CLIENT_ID && !GOOGLE_CLIENT_ID.includes('GANTI_'));

  useEffect(() => {
    setError(initialMessage || '');
  }, [initialMessage]);

  useEffect(() => {
    if (!isClientConfigured) return;

    let cancelled = false;
    let pollTimer: number | undefined;

    const handleCredential = async (response: { credential?: string }) => {
      const credential = String(response?.credential || '').trim();
      if (!credential) {
        setError('Login Google tidak mengembalikan token. Silakan coba lagi.');
        return;
      }
      setError('');
      setLoading(true);
      try {
        const res = await api.googleLogin(credential);
        if (!cancelled) onSuccess(res.user);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal verifikasi login Google.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    const initGoogle = () => {
      if (cancelled || !window.google?.accounts?.id || !buttonContainerRef.current) return false;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential,
        auto_select: false,
        cancel_on_tap_outside: true
      });
      buttonContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(buttonContainerRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text: 'signin_with',
        width: 320,
        locale: 'id'
      });
      setGsiReady(true);
      return true;
    };

    if (!initGoogle()) {
      pollTimer = window.setInterval(() => {
        if (initGoogle() && pollTimer !== undefined) {
          window.clearInterval(pollTimer);
        }
      }, 200);
    }

    return () => {
      cancelled = true;
      if (pollTimer !== undefined) window.clearInterval(pollTimer);
    };
  }, [isClientConfigured, onSuccess]);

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
          Database utama: Google Sheets · Akses dikendalikan melalui Login Google &amp; persetujuan Admin
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <h2>Masuk dengan Google</h2>
          <p className="subtitle">
            Gunakan akun Google Anda. Akun baru akan masuk status <b>Menunggu Persetujuan</b> hingga diaktifkan oleh Admin.
          </p>

          {!isClientConfigured && (
            <div className="alert alert-warning" style={{ marginBottom: 18 }}>
              <div className="alert-body">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <code>VITE_GOOGLE_CLIENT_ID</code> belum diatur di <code>frontend/.env</code>.
                  Isi terlebih dahulu lalu jalankan ulang dev server.
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="alert alert-error" style={{ marginBottom: 18 }}>
              <div className="alert-body">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            </div>
          )}

          <div className="google-login-box">
            {loading ? (
              <div className="google-login-loading">
                <Loader2 size={18} className="spin" color="var(--telkom-red)" />
                <span>Memverifikasi akun Google...</span>
              </div>
            ) : (
              <div ref={buttonContainerRef} className="google-button-mount" />
            )}
            {isClientConfigured && !gsiReady && !loading && (
              <div className="google-login-loading" style={{ fontSize: 12.5 }}>
                <Loader2 size={15} className="spin" />
                <span>Memuat tombol Sign in with Google...</span>
              </div>
            )}
          </div>

          <div className="login-security-note">
            <ShieldCheck size={16} />
            <span>
              Sesi login berlaku otomatis selama 24 jam dengan cookie aman HttpOnly dan perlindungan CSRF.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
