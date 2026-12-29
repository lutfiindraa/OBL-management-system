import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  Crown,
  History,
  Loader2,
  Pencil,
  RefreshCw,
  Shield,
  UserCheck,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import {
  AuthUser,
  TrackingAuditEntry,
  UserAuditEntry,
  UserRole,
  UserStatus
} from '../modules/otomasi/tracking-email-mitra/types';

interface AdminPageProps {
  currentUser: AuthUser;
  onSessionExpired: (msg?: string) => void;
  onCurrentUserChanged: () => Promise<void>;
  onPendingCountChange: (count: number) => void;
}

type AdminTab = 'users' | 'audit-users' | 'audit-tracking';
type StatusFilter = 'all' | UserStatus;

const ROLE_LABEL: Record<UserRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  drafter: 'Drafter',
  viewer: 'Viewer'
};

const STATUS_LABEL: Record<UserStatus, string> = {
  pending: 'Menunggu',
  active: 'Aktif',
  disabled: 'Nonaktif',
  rejected: 'Ditolak'
};

export function AdminPage({
  currentUser,
  onSessionExpired,
  onCurrentUserChanged,
  onPendingCountChange
}: AdminPageProps) {
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [picList, setPicList] = useState<string[]>([]);
  const [userAuditLogs, setUserAuditLogs] = useState<UserAuditEntry[]>([]);
  const [trackingAuditLogs, setTrackingAuditLogs] = useState<TrackingAuditEntry[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [loading, setLoading] = useState(true);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal Pre-register User
  const [addOpen, setAddOpen] = useState(false);
  const [addEmail, setAddEmail] = useState('');
  const [addName, setAddName] = useState('');
  const [addRole, setAddRole] = useState<Exclude<UserRole, 'owner'>>('viewer');
  const [addPic, setAddPic] = useState('');
  const [addSubmitting, setAddSubmitting] = useState(false);

  // Modal Ubah Role & PIC
  const [editTarget, setEditTarget] = useState<AuthUser | null>(null);
  const [editRole, setEditRole] = useState<Exclude<UserRole, 'owner'>>('viewer');
  const [editPic, setEditPic] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Modal Pindahkan Ownership (khusus Owner)
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTargetEmail, setTransferTargetEmail] = useState('');
  const [transferConfirmEmail, setTransferConfirmEmail] = useState('');
  const [transferSubmitting, setTransferSubmitting] = useState(false);

  const isOwner = currentUser.role === 'owner';

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : fallback
      });
    },
    [onSessionExpired]
  );

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminListUsers();
      setUsers(res.users || []);
      setPicList(res.picList || []);
      onPendingCountChange(res.pendingCount ?? (res.users || []).filter((u) => u.status === 'pending').length);
    } catch (err) {
      handleApiError(err, 'Gagal memuat daftar user.');
    } finally {
      setLoading(false);
    }
  }, [handleApiError, onPendingCountChange]);

  const loadUserAudit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminListUserAudit(150);
      setUserAuditLogs(res.logs || []);
    } catch (err) {
      handleApiError(err, 'Gagal memuat audit log user.');
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  const loadTrackingAudit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminListTrackingAudit(150);
      setTrackingAuditLogs(res.logs || []);
    } catch (err) {
      handleApiError(err, 'Gagal memuat audit log tracking.');
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    if (tab === 'users') void loadUsers();
    else if (tab === 'audit-users') void loadUserAudit();
    else void loadTrackingAudit();
  }, [tab, loadUsers, loadUserAudit, loadTrackingAudit]);

  const statusCounts = useMemo(() => {
    const counts = { all: users.length, pending: 0, active: 0, disabled: 0, rejected: 0 };
    users.forEach((u) => {
      if (u.status in counts) counts[u.status]++;
    });
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    if (statusFilter === 'all') return users;
    return users.filter((u) => u.status === statusFilter);
  }, [users, statusFilter]);

  const eligibleTransferTargets = useMemo(() => {
    return users.filter(
      (u) => u.status === 'active' && u.role !== 'owner' && u.email !== currentUser.email
    );
  }, [users, currentUser.email]);

  const handleQuickStatus = async (
    target: AuthUser,
    nextStatus: UserStatus,
    successMsg: string
  ) => {
    setNotice(null);
    setBusyEmail(target.email);
    try {
      await api.adminUpdateUser(target.email, { status: nextStatus });
      setNotice({ type: 'success', message: successMsg });
      await loadUsers();
    } catch (err) {
      handleApiError(err, 'Gagal memperbarui status user.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!addEmail.trim()) {
      setNotice({ type: 'error', message: 'Email wajib diisi.' });
      return;
    }
    if (addRole === 'drafter' && !addPic) {
      setNotice({ type: 'error', message: 'Pilih nama PIC untuk role Drafter.' });
      return;
    }
    setAddSubmitting(true);
    try {
      await api.adminCreateUser({
        email: addEmail.trim().toLowerCase(),
        name: addName.trim() || undefined,
        role: addRole,
        picName: addRole === 'drafter' ? addPic : ''
      });
      setNotice({
        type: 'success',
        message: `Email ${addEmail.trim().toLowerCase()} berhasil didaftarkan sebagai ${ROLE_LABEL[addRole]} (aktif).`
      });
      setAddOpen(false);
      setAddEmail('');
      setAddName('');
      setAddRole('viewer');
      setAddPic('');
      await loadUsers();
    } catch (err) {
      handleApiError(err, 'Gagal mendaftarkan user baru.');
    } finally {
      setAddSubmitting(false);
    }
  };

  const openEditModal = (u: AuthUser) => {
    if (u.role === 'owner') return;
    setEditTarget(u);
    setEditRole(u.role);
    setEditPic(u.picName || picList[0] || '');
  };

  const handleSaveRole = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (editRole === 'drafter' && !editPic) {
      setNotice({ type: 'error', message: 'Pilih nama PIC untuk role Drafter.' });
      return;
    }
    setEditSubmitting(true);
    try {
      await api.adminUpdateUser(editTarget.email, {
        role: editRole,
        picName: editRole === 'drafter' ? editPic : ''
      });
      setNotice({
        type: 'success',
        message: `Role ${editTarget.email} diperbarui menjadi ${ROLE_LABEL[editRole]}.`
      });
      const updatedSelf = editTarget.email === currentUser.email;
      setEditTarget(null);
      if (updatedSelf) {
        await onCurrentUserChanged();
      } else {
        await loadUsers();
      }
    } catch (err) {
      handleApiError(err, 'Gagal memperbarui role user.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleTransferOwnership = async (e: FormEvent) => {
    e.preventDefault();
    if (!transferTargetEmail) return;
    if (transferConfirmEmail.trim().toLowerCase() !== transferTargetEmail.toLowerCase()) {
      setNotice({
        type: 'error',
        message: 'Email konfirmasi tidak cocok dengan email tujuan.'
      });
      return;
    }
    setTransferSubmitting(true);
    try {
      await api.adminTransferOwnership({
        targetEmail: transferTargetEmail,
        confirmEmail: transferConfirmEmail.trim().toLowerCase()
      });
      setTransferOpen(false);
      setTransferTargetEmail('');
      setTransferConfirmEmail('');
      setNotice({
        type: 'success',
        message: `Ownership berhasil dipindahkan ke ${transferTargetEmail}. Akun Anda kini berperan sebagai Admin.`
      });
      await onCurrentUserChanged();
      await loadUsers();
    } catch (err) {
      handleApiError(err, 'Gagal memindahkan ownership.');
    } finally {
      setTransferSubmitting(false);
    }
  };

  const handleRefresh = () => {
    if (tab === 'users') void loadUsers();
    else if (tab === 'audit-users') void loadUserAudit();
    else void loadTrackingAudit();
  };

  return (
    <>
      <header className="topbar">
        <div className="topbar-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Shield size={20} color="var(--telkom-red)" />
          <div>
            <h1>Manajemen User &amp; Akses</h1>
            <p>
              Kelola persetujuan Login Google, role tim, tautan PIC Drafter, dan audit log keamanan.
            </p>
          </div>
        </div>

        <div className="topbar-right">
          <button type="button" className="btn btn-secondary" disabled={loading} onClick={handleRefresh}>
            {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            Refresh
          </button>

          {isOwner && tab === 'users' && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={eligibleTransferTargets.length === 0}
              onClick={() => {
                setTransferTargetEmail(eligibleTransferTargets[0]?.email || '');
                setTransferConfirmEmail('');
                setTransferOpen(true);
              }}
              title={
                eligibleTransferTargets.length === 0
                  ? 'Belum ada akun aktif lain untuk menerima ownership'
                  : 'Pindahkan ownership web app ke akun aktif lain'
              }
            >
              <ArrowRightLeft size={14} />
              Pindahkan Ownership
            </button>
          )}

          {tab === 'users' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setAddRole('viewer');
                setAddPic(picList[0] || '');
                setAddOpen(true);
              }}
            >
              <UserPlus size={15} />
              Daftarkan User
            </button>
          )}
        </div>
      </header>

      <div className="page-body">
        {notice && (
          <div className={`alert alert-${notice.type}`} role="status">
            <div className="alert-body">
              {notice.type === 'error' ? (
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              ) : (
                <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              )}
              <span>{notice.message}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setNotice(null)}
              aria-label="Tutup pesan"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div className="admin-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            className={`admin-tab ${tab === 'users' ? 'active' : ''}`}
            onClick={() => setTab('users')}
          >
            <Users size={15} />
            <span>Daftar User</span>
            {statusCounts.pending > 0 && (
              <span className="nav-badge-count">{statusCounts.pending}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audit-users'}
            className={`admin-tab ${tab === 'audit-users' ? 'active' : ''}`}
            onClick={() => setTab('audit-users')}
          >
            <History size={15} />
            <span>Audit Log User</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audit-tracking'}
            className={`admin-tab ${tab === 'audit-tracking' ? 'active' : ''}`}
            onClick={() => setTab('audit-tracking')}
          >
            <History size={15} />
            <span>Audit Log Tracking</span>
          </button>
        </div>

        {tab === 'users' && (
          <>
            <section className="admin-status-strip">
              {(['all', 'pending', 'active', 'disabled', 'rejected'] as StatusFilter[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`admin-status-chip ${statusFilter === st ? 'active' : ''} ${
                    st === 'pending' && statusCounts.pending > 0 ? 'has-pending' : ''
                  }`}
                  onClick={() => setStatusFilter(st)}
                >
                  <span>{st === 'all' ? 'Semua' : STATUS_LABEL[st]}</span>
                  <strong>{statusCounts[st]}</strong>
                </button>
              ))}
            </section>

            <section className="card">
              <div className="table-header-row">
                <strong>Akun Pengguna ({filteredUsers.length})</strong>
                <span className="table-count">
                  Disimpan di spreadsheet user terpisah (hanya akun utama)
                </span>
              </div>

              <div className="table-wrap">
                {loading ? (
                  <div className="empty-state">
                    <Loader2 size={24} className="spin" color="var(--telkom-red)" />
                    <p style={{ marginTop: 10 }}>Memuat daftar user...</p>
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="empty-state">
                    <Users size={28} />
                    <h3>Tidak ada user pada filter ini</h3>
                    <p>Pilih filter status lain atau daftarkan email user baru.</p>
                  </div>
                ) : (
                  <table className="data-table admin-table">
                    <thead>
                      <tr>
                        <th style={{ width: '21%' }}>Nama</th>
                        <th style={{ width: '23%' }}>Email Google</th>
                        <th style={{ width: '11%' }}>Role</th>
                        <th style={{ width: '11%' }}>Status</th>
                        <th style={{ width: '10%' }}>PIC Drafter</th>
                        <th style={{ width: '12%' }}>Login Terakhir</th>
                        <th style={{ width: '12%' }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => {
                        const isSelf = u.email === currentUser.email;
                        const isTargetOwner = u.role === 'owner';
                        const isRowBusy = busyEmail === u.email;

                        return (
                          <tr key={u.email}>
                            <td>
                              <div className="cell-project-title" style={{ marginBottom: 0 }}>
                                {u.name || '-'}
                                {isSelf && (
                                  <span className="badge badge-blue" style={{ marginLeft: 6 }}>
                                    Anda
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ wordBreak: 'break-all' }}>{u.email}</td>
                            <td>
                              <span
                                className={`badge ${
                                  u.role === 'owner'
                                    ? 'badge-purple'
                                    : u.role === 'admin'
                                      ? 'badge-blue'
                                      : u.role === 'drafter'
                                        ? 'badge-green'
                                        : 'badge-gray'
                                }`}
                              >
                                {u.role === 'owner' && (
                                  <Crown size={11} style={{ marginRight: 4 }} />
                                )}
                                {ROLE_LABEL[u.role]}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  u.status === 'active'
                                    ? 'badge-green'
                                    : u.status === 'pending'
                                      ? 'badge-yellow'
                                      : u.status === 'rejected'
                                        ? 'badge-red'
                                        : 'badge-gray'
                                }`}
                              >
                                {STATUS_LABEL[u.status]}
                              </span>
                            </td>
                            <td>{u.role === 'drafter' ? u.picName || '-' : '-'}</td>
                            <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {u.lastLoginAt || 'Belum pernah'}
                            </td>
                            <td>
                              {isTargetOwner ? (
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    color: 'var(--text-muted)',
                                    fontStyle: 'italic'
                                  }}
                                >
                                  Dilindungi
                                </span>
                              ) : (
                                <div className="icon-actions" style={{ gap: 4 }}>
                                  {u.status === 'pending' && (
                                    <>
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        disabled={isRowBusy}
                                        title="Setujui akun (aktif sebagai Viewer)"
                                        onClick={() =>
                                          void handleQuickStatus(
                                            u,
                                            'active',
                                            `Akun ${u.email} disetujui dan aktif sebagai Viewer.`
                                          )
                                        }
                                        style={{ color: '#15803d', borderColor: '#bbf7d0' }}
                                      >
                                        <UserCheck size={15} />
                                      </button>
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        disabled={isRowBusy}
                                        title="Tolak akun"
                                        onClick={() =>
                                          void handleQuickStatus(
                                            u,
                                            'rejected',
                                            `Permintaan akses ${u.email} ditolak.`
                                          )
                                        }
                                        style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                                      >
                                        <Ban size={15} />
                                      </button>
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    className="icon-btn"
                                    disabled={isRowBusy}
                                    title="Ubah Role / PIC Drafter"
                                    onClick={() => openEditModal(u)}
                                  >
                                    <Pencil size={14} />
                                  </button>

                                  {u.status === 'active' && !isSelf && (
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      disabled={isRowBusy}
                                      title="Nonaktifkan akun"
                                      onClick={() =>
                                        void handleQuickStatus(
                                          u,
                                          'disabled',
                                          `Akun ${u.email} dinonaktifkan.`
                                        )
                                      }
                                      style={{ color: '#b45309' }}
                                    >
                                      <Ban size={14} />
                                    </button>
                                  )}

                                  {(u.status === 'disabled' || u.status === 'rejected') && (
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      disabled={isRowBusy}
                                      title="Aktifkan kembali akun"
                                      onClick={() =>
                                        void handleQuickStatus(
                                          u,
                                          'active',
                                          `Akun ${u.email} diaktifkan kembali.`
                                        )
                                      }
                                      style={{ color: '#15803d' }}
                                    >
                                      <UserCheck size={14} />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </>
        )}

        {tab === 'audit-users' && (
          <section className="card">
            <div className="table-header-row">
              <strong>Audit Log Perubahan User ({userAuditLogs.length})</strong>
              <span className="table-count">Tab Audit_Log_User di spreadsheet user terpisah</span>
            </div>
            <div className="table-wrap">
              {loading ? (
                <div className="empty-state">
                  <Loader2 size={24} className="spin" color="var(--telkom-red)" />
                </div>
              ) : userAuditLogs.length === 0 ? (
                <div className="empty-state">
                  <p>Belum ada catatan perubahan user.</p>
                </div>
              ) : (
                <table className="data-table admin-table">
                  <thead>
                    <tr>
                      <th style={{ width: '16%' }}>Waktu</th>
                      <th style={{ width: '21%' }}>Aktor</th>
                      <th style={{ width: '16%' }}>Aksi</th>
                      <th style={{ width: '21%' }}>Target Email</th>
                      <th style={{ width: '26%' }}>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userAuditLogs.map((log, i) => (
                      <tr key={`${log.waktu}-${i}`}>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.waktu}</td>
                        <td style={{ wordBreak: 'break-all' }}>{log.aktor}</td>
                        <td>
                          <span className="badge badge-gray">{log.aksi}</span>
                        </td>
                        <td style={{ wordBreak: 'break-all' }}>{log.targetEmail}</td>
                        <td style={{ fontSize: 12 }}>{log.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {tab === 'audit-tracking' && (
          <section className="card">
            <div className="table-header-row">
              <strong>Audit Log Tracking Email Mitra ({trackingAuditLogs.length})</strong>
              <span className="table-count">Tab Audit_Log di spreadsheet utama</span>
            </div>
            <div className="table-wrap">
              {loading ? (
                <div className="empty-state">
                  <Loader2 size={24} className="spin" color="var(--telkom-red)" />
                </div>
              ) : trackingAuditLogs.length === 0 ? (
                <div className="empty-state">
                  <p>Belum ada catatan aktivitas tracking.</p>
                </div>
              ) : (
                <table className="data-table admin-table">
                  <thead>
                    <tr>
                      <th style={{ width: '16%' }}>Waktu</th>
                      <th style={{ width: '22%' }}>User</th>
                      <th style={{ width: '16%' }}>Aksi</th>
                      <th style={{ width: '20%' }}>Target</th>
                      <th style={{ width: '26%' }}>Hasil</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trackingAuditLogs.map((log, i) => (
                      <tr key={`${log.waktu}-${i}`}>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.waktu}</td>
                        <td style={{ wordBreak: 'break-all' }}>{log.user}</td>
                        <td>
                          <span className="badge badge-gray">{log.aksi}</span>
                        </td>
                        <td style={{ wordBreak: 'break-all' }}>{log.target}</td>
                        <td style={{ fontSize: 12 }}>{log.hasil}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Modal Daftarkan Email Lebih Dulu */}
      {addOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="add-user-title">
          <div className="modal modal-sm">
            <div className="modal-header">
              <h3 id="add-user-title">Daftarkan User Baru</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <form className="modal-form" onSubmit={handleCreateUser}>
              <div className="modal-body">
                <div className="field">
                  <label htmlFor="new-user-email">Email Google *</label>
                  <input
                    id="new-user-email"
                    type="email"
                    className="input"
                    placeholder="nama@gmail.com"
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    disabled={addSubmitting}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-user-name">Nama (opsional)</label>
                  <input
                    id="new-user-name"
                    type="text"
                    className="input"
                    placeholder="Akan terisi otomatis saat login pertama"
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    disabled={addSubmitting}
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-user-role">Role *</label>
                  <select
                    id="new-user-role"
                    className="select"
                    value={addRole}
                    onChange={(e) => setAddRole(e.target.value as Exclude<UserRole, 'owner'>)}
                    disabled={addSubmitting}
                  >
                    <option value="viewer">Viewer (hanya lihat)</option>
                    <option value="drafter">Drafter (kelola draft &amp; baris belum terkirim)</option>
                    <option value="admin">Admin (akses penuh + kelola user)</option>
                  </select>
                </div>
                {addRole === 'drafter' && (
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="new-user-pic">Tautkan ke PIC Drafter *</label>
                    <select
                      id="new-user-pic"
                      className="select"
                      value={addPic}
                      onChange={(e) => setAddPic(e.target.value)}
                      disabled={addSubmitting}
                      required
                    >
                      <option value="">-- Pilih PIC dari CFG.PIC_DRAFTER --</option>
                      {picList.map((pic) => (
                        <option key={pic} value={pic}>
                          {pic}
                        </option>
                      ))}
                    </select>
                    <span className="hint">
                      Saat Drafter menambah baris, kolom PIC Drafter akan terisi otomatis.
                    </span>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setAddOpen(false)}
                  disabled={addSubmitting}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={addSubmitting}>
                  {addSubmitting ? <Loader2 size={14} className="spin" /> : 'Simpan & Aktifkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ubah Role & PIC */}
      {editTarget && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="edit-role-title">
          <div className="modal modal-sm">
            <div className="modal-header">
              <h3 id="edit-role-title">Ubah Role User</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditTarget(null)}
              >
                <X size={17} />
              </button>
            </div>
            <form className="modal-form" onSubmit={handleSaveRole}>
              <div className="modal-body">
                <div className="confirm-target-box" style={{ marginBottom: 14 }}>
                  <div>
                    <span>Nama</span>
                    <strong>{editTarget.name || '-'}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{editTarget.email}</strong>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="edit-user-role">Role</label>
                  <select
                    id="edit-user-role"
                    className="select"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as Exclude<UserRole, 'owner'>)}
                    disabled={editSubmitting}
                  >
                    <option value="viewer">Viewer</option>
                    <option value="drafter">Drafter</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                {editRole === 'drafter' && (
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="edit-user-pic">PIC Drafter *</label>
                    <select
                      id="edit-user-pic"
                      className="select"
                      value={editPic}
                      onChange={(e) => setEditPic(e.target.value)}
                      disabled={editSubmitting}
                      required
                    >
                      <option value="">-- Pilih PIC --</option>
                      {picList.map((pic) => (
                        <option key={pic} value={pic}>
                          {pic}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditTarget(null)}
                  disabled={editSubmitting}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={editSubmitting}>
                  {editSubmitting ? <Loader2 size={14} className="spin" /> : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pindahkan Ownership (Khusus Owner) */}
      {transferOpen && isOwner && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="transfer-title">
          <div className="modal modal-sm">
            <div className="modal-header">
              <h3 id="transfer-title">Pindahkan Ownership Web App</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setTransferOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <form className="modal-form" onSubmit={handleTransferOwnership}>
              <div className="modal-body">
                <div className="alert alert-warning" style={{ marginBottom: 14 }}>
                  <div className="alert-body">
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Setelah dipindahkan, akun Anda otomatis turun menjadi <b>Admin</b>. Ini hanya memindahkan ownership di website, bukan kepemilikan Google Sheet, Apps Script, atau Gmail.
                    </span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="transfer-target">Akun Aktif Tujuan *</label>
                  <select
                    id="transfer-target"
                    className="select"
                    value={transferTargetEmail}
                    onChange={(e) => {
                      setTransferTargetEmail(e.target.value);
                      setTransferConfirmEmail('');
                    }}
                    disabled={transferSubmitting}
                    required
                  >
                    {eligibleTransferTargets.map((u) => (
                      <option key={u.email} value={u.email}>
                        {u.name} ({u.email}) — {ROLE_LABEL[u.role]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="transfer-confirm">
                    Ketik ulang email tujuan untuk konfirmasi *
                  </label>
                  <input
                    id="transfer-confirm"
                    type="email"
                    className="input"
                    placeholder={transferTargetEmail}
                    value={transferConfirmEmail}
                    onChange={(e) => setTransferConfirmEmail(e.target.value)}
                    disabled={transferSubmitting}
                    required
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setTransferOpen(false)}
                  disabled={transferSubmitting}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn btn-danger"
                  disabled={
                    transferSubmitting ||
                    !transferTargetEmail ||
                    transferConfirmEmail.trim().toLowerCase() !== transferTargetEmail.toLowerCase()
                  }
                >
                  {transferSubmitting ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    'Ya, Pindahkan Ownership'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
