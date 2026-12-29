import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from './api/client';
import { ComingSoon } from './components/ComingSoon';
import { Layout, RouteKey, SimpleHeader } from './components/Layout';
import { ProfileModal } from './components/ProfileModal';
import { TrackingEmailMitraPage } from './modules/otomasi/tracking-email-mitra/TrackingEmailMitraPage';
import { AuthUser } from './modules/otomasi/tracking-email-mitra/types';
import { AccountStatusPage } from './pages/AccountStatusPage';
import { AdminPage } from './pages/AdminPage';
import { LoginPage } from './pages/LoginPage';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionMessage, setSessionMessage] = useState('');
  const [activeRoute, setActiveRoute] = useState<RouteKey>('tracking-email-mitra');
  const [pendingCount, setPendingCount] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);

  const refreshMe = useCallback(async () => {
    try {
      const res = await api.getMe();
      setUser(res.user);
      if (res.user.status === 'active' && (res.user.role === 'owner' || res.user.role === 'admin')) {
        try {
          const usersRes = await api.adminListUsers();
          setPendingCount(usersRes.pendingCount ?? 0);
        } catch {
          // abaikan error badge
        }
      } else {
        setPendingCount(0);
        if (activeRoute === 'admin') setActiveRoute('tracking-email-mitra');
      }
    } catch {
      setUser(null);
      setPendingCount(0);
    }
  }, [activeRoute]);

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then(async (res) => {
        if (!active) return;
        setUser(res.user);
        if (
          res.user.status === 'active' &&
          (res.user.role === 'owner' || res.user.role === 'admin')
        ) {
          try {
            const usersRes = await api.adminListUsers();
            if (active) setPendingCount(usersRes.pendingCount ?? 0);
          } catch {
            // abaikan
          }
        }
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
    setPendingCount(0);
    setSessionMessage('');
    setActiveRoute('tracking-email-mitra');
  };

  const handleSessionExpired = useCallback((msg?: string) => {
    setUser(null);
    setPendingCount(0);
    setSessionMessage(msg || 'Sesi login Anda berakhir. Silakan login kembali dengan Google.');
  }, []);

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
        onSuccess={async (loggedInUser) => {
          setSessionMessage('');
          setUser(loggedInUser);
          setActiveRoute('tracking-email-mitra');
          if (
            loggedInUser.status === 'active' &&
            (loggedInUser.role === 'owner' || loggedInUser.role === 'admin')
          ) {
            try {
              const usersRes = await api.adminListUsers();
              setPendingCount(usersRes.pendingCount ?? 0);
            } catch {
              // abaikan
            }
          }
        }}
      />
    );
  }

  // Akun pending, rejected, atau disabled tidak boleh mengakses sidebar maupun data apa pun
  if (user.status !== 'active') {
    return (
      <AccountStatusPage
        user={user}
        onRefreshStatus={refreshMe}
        onLogout={handleLogout}
      />
    );
  }

  const canSeeAdmin = user.role === 'owner' || user.role === 'admin';

  const renderPage = () => {
    if (activeRoute === 'admin' && canSeeAdmin) {
      return (
        <AdminPage
          currentUser={user}
          onSessionExpired={handleSessionExpired}
          onCurrentUserChanged={refreshMe}
          onPendingCountChange={setPendingCount}
        />
      );
    }

    if (activeRoute === 'tracking-email-mitra') {
      return (
        <TrackingEmailMitraPage
          user={user}
          onSessionExpired={handleSessionExpired}
          onAccountBlocked={refreshMe}
          onOpenProfile={() => setProfileOpen(true)}
        />
      );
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
    <>
      <Layout
        user={user}
        activeRoute={activeRoute}
        pendingCount={pendingCount}
        onNavigate={setActiveRoute}
        onOpenProfile={() => setProfileOpen(true)}
        onLogout={handleLogout}
      >
        {renderPage()}
      </Layout>

      <ProfileModal
        open={profileOpen}
        user={user}
        onClose={() => setProfileOpen(false)}
        onUpdated={(updatedUser) => setUser(updatedUser)}
        onSessionExpired={handleSessionExpired}
      />
    </>
  );
}
