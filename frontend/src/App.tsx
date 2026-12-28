import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from './api/client';
import { ComingSoon } from './components/ComingSoon';
import { Layout, RouteKey, SimpleHeader } from './components/Layout';
import { TrackingEmailMitraPage } from './modules/otomasi/tracking-email-mitra/TrackingEmailMitraPage';
import { AuthUser } from './modules/otomasi/tracking-email-mitra/types';
import { LoginPage } from './pages/LoginPage';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionMessage, setSessionMessage] = useState('');
  const [activeRoute, setActiveRoute] = useState<RouteKey>('tracking-email-mitra');

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Tetap keluar di sisi tampilan
    }
    setUser(null);
    setSessionMessage('');
    setActiveRoute('tracking-email-mitra');
  };

  const handleSessionExpired = (msg?: string) => {
    setUser(null);
    setSessionMessage(msg || 'Sesi login Anda berakhir. Silakan login kembali.');
  };

  if (checking) {
    return (
      <div className="loading-screen">
        <Loader2 size={28} className="spin" color="var(--telkom-red)" />
        <span>Memeriksa sesi login...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        initialMessage={sessionMessage}
        onSuccess={(loggedInUser) => {
          setSessionMessage('');
          setUser(loggedInUser);
        }}
      />
    );
  }

  const renderPage = () => {
    if (activeRoute === 'tracking-email-mitra') {
      return <TrackingEmailMitraPage user={user} onSessionExpired={handleSessionExpired} />;
    }

    if (activeRoute.startsWith('monitoring-obl-')) {
      const idx = activeRoute.replace('monitoring-obl-', '');
      return (
        <>
          <SimpleHeader
            title={`Monitoring OBL ${idx}`}
            subtitle="Modul Analitik — masih dalam tahap persiapan"
          />
          <ComingSoon
            category="Analitik · Monitoring OBL"
            title={`Monitoring OBL ${idx}`}
            onBackToActive={() => setActiveRoute('tracking-email-mitra')}
          />
        </>
      );
    }

    if (activeRoute === 'npk') {
      return (
        <>
          <SimpleHeader title="NPK" subtitle="Modul Analitik — masih dalam tahap persiapan" />
          <ComingSoon
            category="Analitik"
            title="NPK"
            onBackToActive={() => setActiveRoute('tracking-email-mitra')}
          />
        </>
      );
    }

    if (activeRoute === 'precise') {
      return (
        <>
          <SimpleHeader title="PRECISE" subtitle="Modul Analitik — masih dalam tahap persiapan" />
          <ComingSoon
            category="Analitik"
            title="PRECISE"
            onBackToActive={() => setActiveRoute('tracking-email-mitra')}
          />
        </>
      );
    }

    return (
      <>
        <SimpleHeader title="Handover PM" subtitle="Modul Otomasi — masih dalam tahap persiapan" />
        <ComingSoon
          category="Otomasi"
          title="Handover PM"
          onBackToActive={() => setActiveRoute('tracking-email-mitra')}
        />
      </>
    );
  };

  return (
    <Layout
      user={user}
      activeRoute={activeRoute}
      onNavigate={setActiveRoute}
      onLogout={handleLogout}
    >
      {renderPage()}
    </Layout>
  );
}
