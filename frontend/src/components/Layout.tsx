import { useEffect, useState, ReactNode } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  LogOut,
  Mail,
  Send,
  Shield
} from 'lucide-react';
import { AuthUser } from '../modules/otomasi/tracking-email-mitra/types';

export type RouteKey =
  | 'tracking-email-mitra'
  | 'handover-pm'
  | 'monitoring-obl-1'
  | 'monitoring-obl-2'
  | 'monitoring-obl-3'
  | 'monitoring-obl-4'
  | 'monitoring-obl-5'
  | 'monitoring-obl-6'
  | 'npk'
  | 'precise'
  | 'admin';

interface LayoutProps {
  user: AuthUser;
  activeRoute: RouteKey;
  pendingCount?: number;
  onNavigate: (route: RouteKey) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'obl_sidebar_collapsed';

const OBL_SUBPAGES: Array<{ key: RouteKey; label: string }> = [
  { key: 'monitoring-obl-1', label: 'Monitoring OBL 1' },
  { key: 'monitoring-obl-2', label: 'Monitoring OBL 2' },
  { key: 'monitoring-obl-3', label: 'Monitoring OBL 3' },
  { key: 'monitoring-obl-4', label: 'Monitoring OBL 4' },
  { key: 'monitoring-obl-5', label: 'Monitoring OBL 5' },
  { key: 'monitoring-obl-6', label: 'Monitoring OBL 6' }
];

export function Layout({
  user,
  activeRoute,
  pendingCount = 0,
  onNavigate,
  onOpenProfile,
  onLogout,
  children
}: LayoutProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [oblOpen, setOblOpen] = useState<boolean>(activeRoute.startsWith('monitoring-obl'));
  const displayName = user.name || user.email;
  const initials = displayName.slice(0, 2).toUpperCase();
  const canSeeAdmin = user.role === 'owner' || user.role === 'admin';

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // abaikan jika localStorage diblokir
    }
  }, [collapsed]);

  const handleOblClick = () => {
    if (collapsed) {
      onNavigate('monitoring-obl-1');
    } else {
      setOblOpen((prev) => !prev);
    }
  };

  return (
    <div className="app-shell">
      <div className={`sidebar-shell ${collapsed ? 'collapsed' : ''}`}>
        <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
          <div className="sidebar-header">
            <div className="brand-mark" title={collapsed ? 'OBL Management — RSO I TREG III' : undefined}>
              <div className="brand-mark-icon">OBL</div>
              {!collapsed && (
                <div className="brand-mark-text">
                  <strong>OBL Management</strong>
                  <span>RSO I TREG III</span>
                </div>
              )}
            </div>
          </div>

          <nav className="sidebar-nav">
            {/* ANALITIK */}
            <div>
              {!collapsed && <div className="nav-section-label">Analitik</div>}
              <div className="nav-list">
                <button
                  type="button"
                  className={`nav-item ${activeRoute.startsWith('monitoring-obl') ? 'active' : ''}`}
                  onClick={handleOblClick}
                  title="Monitoring OBL"
                >
                  <span className="nav-item-left">
                    <BarChart3 size={18} />
                    {!collapsed && <span>Monitoring OBL</span>}
                  </span>
                  {!collapsed && (oblOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />)}
                </button>

                {!collapsed && oblOpen && (
                  <div className="nav-sublist">
                    {OBL_SUBPAGES.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className={`nav-subitem ${activeRoute === item.key ? 'active' : ''}`}
                        onClick={() => onNavigate(item.key)}
                        title={item.label}
                      >
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className={`nav-item ${activeRoute === 'npk' ? 'active' : ''}`}
                  onClick={() => onNavigate('npk')}
                  title="NPK"
                >
                  <span className="nav-item-left">
                    <FileSpreadsheet size={18} />
                    {!collapsed && <span>NPK</span>}
                  </span>
                </button>

                <button
                  type="button"
                  className={`nav-item ${activeRoute === 'precise' ? 'active' : ''}`}
                  onClick={() => onNavigate('precise')}
                  title="PRECISE"
                >
                  <span className="nav-item-left">
                    <FileCheck2 size={18} />
                    {!collapsed && <span>PRECISE</span>}
                  </span>
                </button>
              </div>
            </div>

            {/* OTOMASI */}
            <div>
              {!collapsed && <div className="nav-section-label">Otomasi</div>}
              <div className="nav-list">
                <button
                  type="button"
                  className={`nav-item ${activeRoute === 'tracking-email-mitra' ? 'active' : ''}`}
                  onClick={() => onNavigate('tracking-email-mitra')}
                  title="Tracking Email Mitra"
                >
                  <span className="nav-item-left">
                    <Mail size={18} />
                    {!collapsed && <span>Tracking Email Mitra</span>}
                  </span>
                </button>

                <button
                  type="button"
                  className={`nav-item ${activeRoute === 'handover-pm' ? 'active' : ''}`}
                  onClick={() => onNavigate('handover-pm')}
                  title="Handover PM"
                >
                  <span className="nav-item-left">
                    <Send size={18} />
                    {!collapsed && <span>Handover PM</span>}
                  </span>
                </button>
              </div>
            </div>

            {/* ADMIN (hanya Owner dan Admin) */}
            {canSeeAdmin && (
              <div>
                {!collapsed && <div className="nav-section-label">Pengaturan</div>}
                <div className="nav-list">
                  <button
                    type="button"
                    className={`nav-item ${activeRoute === 'admin' ? 'active' : ''}`}
                    onClick={() => onNavigate('admin')}
                    title="Admin"
                  >
                    <span className="nav-item-left">
                      <Shield size={18} />
                      {!collapsed && <span>Admin</span>}
                    </span>
                    {!collapsed && pendingCount > 0 && (
                      <span className="nav-badge-count">{pendingCount}</span>
                    )}
                  </button>
                </div>
              </div>
            )}
          </nav>

          <div className="sidebar-footer">
            <div className="user-box">
              <button
                type="button"
                className="user-info user-profile-btn"
                onClick={onOpenProfile}
                title={`${displayName} (${user.email} · ${user.role}) — Klik untuk atur profil & Link Gmail Delegasi`}
              >
                <div className="user-avatar">{initials}</div>
                {!collapsed && (
                  <div className="user-meta">
                    <strong>{displayName}</strong>
                    <span>{user.role} · Profil</span>
                  </div>
                )}
              </button>
              <button
                type="button"
                className="btn-logout"
                onClick={onLogout}
                title="Keluar dari aplikasi"
                aria-label="Keluar"
              >
                <LogOut size={14} />
                {!collapsed && <span>Keluar</span>}
              </button>
            </div>
          </div>
        </aside>

        <button
          type="button"
          className="sidebar-edge-toggle"
          onClick={() => setCollapsed((prev) => !prev)}
          title={collapsed ? 'Perluas navigasi' : 'Ciutkan navigasi'}
          aria-label={collapsed ? 'Perluas navigasi' : 'Ciutkan navigasi'}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      <main className="main-area">{children}</main>
    </div>
  );
}

export function SimpleHeader({
  title,
  subtitle
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="topbar">
      <div className="topbar-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <ClipboardList size={20} color="var(--telkom-red)" />
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
    </header>
  );
}
