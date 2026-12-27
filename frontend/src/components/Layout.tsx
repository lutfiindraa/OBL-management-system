import { useState, ReactNode } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  LogOut,
  Mail,
  Send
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
  | 'precise';

interface LayoutProps {
  user: AuthUser;
  activeRoute: RouteKey;
  onNavigate: (route: RouteKey) => void;
  onLogout: () => void;
  children: ReactNode;
}

const OBL_SUBPAGES: Array<{ key: RouteKey; label: string }> = [
  { key: 'monitoring-obl-1', label: 'Monitoring OBL 1' },
  { key: 'monitoring-obl-2', label: 'Monitoring OBL 2' },
  { key: 'monitoring-obl-3', label: 'Monitoring OBL 3' },
  { key: 'monitoring-obl-4', label: 'Monitoring OBL 4' },
  { key: 'monitoring-obl-5', label: 'Monitoring OBL 5' },
  { key: 'monitoring-obl-6', label: 'Monitoring OBL 6' }
];

export function Layout({ user, activeRoute, onNavigate, onLogout, children }: LayoutProps) {
  const [oblOpen, setOblOpen] = useState<boolean>(activeRoute.startsWith('monitoring-obl'));
  const initials = (user.displayName || user.username || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="brand-mark">
            <div className="brand-mark-icon">OBL</div>
            <div className="brand-mark-text">
              <strong>OBL Management</strong>
              <span>RSO I TREG III</span>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {/* ANALITIK */}
          <div>
            <div className="nav-section-label">Analitik</div>
            <div className="nav-list">
              <button
                type="button"
                className={`nav-item ${activeRoute.startsWith('monitoring-obl') ? 'active' : ''}`}
                onClick={() => setOblOpen((prev) => !prev)}
              >
                <span className="nav-item-left">
                  <BarChart3 size={17} />
                  <span>Monitoring OBL</span>
                </span>
                {oblOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>

              {oblOpen && (
                <div className="nav-sublist">
                  {OBL_SUBPAGES.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`nav-subitem ${activeRoute === item.key ? 'active' : ''}`}
                      onClick={() => onNavigate(item.key)}
                    >
                      <span>{item.label}</span>
                      <span className="nav-pill-soon">Segera</span>
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                className={`nav-item ${activeRoute === 'npk' ? 'active' : ''}`}
                onClick={() => onNavigate('npk')}
              >
                <span className="nav-item-left">
                  <FileSpreadsheet size={17} />
                  <span>NPK</span>
                </span>
                <span className="nav-pill-soon">Segera</span>
              </button>

              <button
                type="button"
                className={`nav-item ${activeRoute === 'precise' ? 'active' : ''}`}
                onClick={() => onNavigate('precise')}
              >
                <span className="nav-item-left">
                  <FileCheck2 size={17} />
                  <span>PRECISE</span>
                </span>
                <span className="nav-pill-soon">Segera</span>
              </button>
            </div>
          </div>

          {/* OTOMASI */}
          <div>
            <div className="nav-section-label">Otomasi</div>
            <div className="nav-list">
              <button
                type="button"
                className={`nav-item ${activeRoute === 'tracking-email-mitra' ? 'active' : ''}`}
                onClick={() => onNavigate('tracking-email-mitra')}
              >
                <span className="nav-item-left">
                  <Mail size={17} />
                  <span>Tracking Email Mitra</span>
                </span>
              </button>

              <button
                type="button"
                className={`nav-item ${activeRoute === 'handover-pm' ? 'active' : ''}`}
                onClick={() => onNavigate('handover-pm')}
              >
                <span className="nav-item-left">
                  <Send size={17} />
                  <span>Handover PM</span>
                </span>
                <span className="nav-pill-soon">Segera</span>
              </button>
            </div>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="user-box">
            <div className="user-info">
              <div className="user-avatar">{initials}</div>
              <div className="user-meta">
                <strong>{user.displayName}</strong>
                <span>{user.role}</span>
              </div>
            </div>
            <button
              type="button"
              className="btn-logout"
              onClick={onLogout}
              title="Keluar dari aplikasi"
            >
              <LogOut size={14} />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {children}
      </main>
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
