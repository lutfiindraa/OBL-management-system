import { useState } from 'react';
import { Ban, Clock, Loader2, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { AuthUser } from '../modules/otomasi/tracking-email-mitra/types';

interface AccountStatusPageProps {
  user: AuthUser;
  onRefreshStatus: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function AccountStatusPage({
  user,
  onRefreshStatus,
  onLogout
}: AccountStatusPageProps) {
  const [checking, setChecking] = useState(false);

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await onRefreshStatus();
    } finally {
      setChecking(false);
    }
  };

  let icon = <Clock size={28} />;
  let badgeClass = 'status-pill-pending';
  let title = 'Menunggu Persetujuan Admin';
  let description =
    'Akun Google Anda berhasil masuk dan telah tercatat. Demi keamanan, Anda belum dapat melihat data atau melakukan aksi apa pun sampai Admin menyetujui akun Anda.';

  if (user.status === 'rejected') {
    icon = <Ban size={28} />;
    badgeClass = 'status-pill-rejected';
    title = 'Akses Akun Ditolak';
    description =
      'Permintaan akses untuk akun Google ini ditolak oleh Admin. Hubungi Owner atau Admin tim jika Anda seharusnya memiliki akses.';
  } else if (user.status === 'disabled') {
    icon = <ShieldAlert size={28} />;
    badgeClass = 'status-pill-disabled';
    title = 'Akun Dinonaktifkan';
    description =
      'Akun Anda saat ini sedang dinonaktifkan oleh Admin sehingga seluruh akses ke dashboard dan otomasi ditutup sementara.';
  }

  return (
    <div className="status-page-shell">
      <div className="status-page-card">
        <div className={`status-page-icon ${badgeClass}`}>{icon}</div>
        <h2>{title}</h2>
        <p>{description}</p>

        <div className="status-account-box">
          <div>
            <span>Nama</span>
            <strong>{user.name || '-'}</strong>
          </div>
          <div>
            <span>Email Google</span>
            <strong>{user.email}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong style={{ textTransform: 'capitalize' }}>
              {user.status === 'pending'
                ? 'Menunggu Persetujuan'
                : user.status === 'rejected'
                  ? 'Ditolak'
                  : 'Dinonaktifkan'}
            </strong>
          </div>
        </div>

        <div className="status-page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={checking}
            onClick={handleRefresh}
          >
            {checking ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            Cek Status Terbaru
          </button>
          <button type="button" className="btn btn-primary" onClick={onLogout}>
            <LogOut size={14} />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
}
