import { RotateCcw, Search } from 'lucide-react';
import { formatMonthLabel } from './dateUtils';

export interface FilterState {
  tahun: string;
  bulan: string;
  search: string;
  status: string;
  pic: string;
  witel: string;
  tahap: string;
  seleksi: string;
}

interface FiltersBarProps {
  filters: FilterState;
  defaultYear: string;
  options: {
    tahun: string[];
    bulan: string[];
    status: string[];
    pic: string[];
    witel: string[];
    tahap: string[];
    seleksi: string[];
  };
  onChange: (next: FilterState) => void;
  onReset: () => void;
}

export function FiltersBar({ filters, defaultYear, options, onChange, onReset }: FiltersBarProps) {
  const hasFilter =
    filters.tahun !== defaultYear ||
    Boolean(filters.bulan) ||
    Boolean(filters.search) ||
    Boolean(filters.status) ||
    Boolean(filters.pic) ||
    Boolean(filters.witel) ||
    Boolean(filters.tahap) ||
    Boolean(filters.seleksi);

  const update = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    if (key === 'tahun') {
      onChange({ ...filters, tahun: value, bulan: '' });
      return;
    }
    onChange({ ...filters, [key]: value });
  };

  return (
    <section className="card filters-bar" aria-label="Pencarian dan filter">
      <div className="filter-item filter-compact">
        <label className="filter-label" htmlFor="filter-tahun">
          Tahun
        </label>
        <select
          id="filter-tahun"
          className="select"
          value={filters.tahun}
          onChange={(e) => update('tahun', e.target.value)}
        >
          <option value="all">Semua Tahun</option>
          {options.tahun.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-item filter-compact">
        <label className="filter-label" htmlFor="filter-bulan">
          Bulan
        </label>
        <select
          id="filter-bulan"
          className="select"
          value={filters.bulan}
          onChange={(e) => update('bulan', e.target.value)}
        >
          <option value="">Semua Bulan</option>
          {options.bulan.map((v) => (
            <option key={v} value={v}>
              {formatMonthLabel(v)}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-search">
        <label className="filter-label" htmlFor="filter-search">
          Pencarian
        </label>
        <div className="search-wrap">
          <Search size={15} />
          <input
            id="filter-search"
            type="text"
            className="input"
            placeholder="Cari ID_Kirim, No., customer, perihal, mitra, email..."
            value={filters.search}
            onChange={(e) => update('search', e.target.value)}
          />
        </div>
      </div>

      <div className="filter-item">
        <label className="filter-label" htmlFor="filter-status">
          Status
        </label>
        <select
          id="filter-status"
          className="select"
          value={filters.status}
          onChange={(e) => update('status', e.target.value)}
        >
          <option value="">Semua Status</option>
          {options.status.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-item">
        <label className="filter-label" htmlFor="filter-pic">
          PIC Drafter
        </label>
        <select
          id="filter-pic"
          className="select"
          value={filters.pic}
          onChange={(e) => update('pic', e.target.value)}
        >
          <option value="">Semua PIC</option>
          {options.pic.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-item">
        <label className="filter-label" htmlFor="filter-witel">
          Witel
        </label>
        <select
          id="filter-witel"
          className="select"
          value={filters.witel}
          onChange={(e) => update('witel', e.target.value)}
        >
          <option value="">Semua Witel</option>
          {options.witel.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-item">
        <label className="filter-label" htmlFor="filter-tahap">
          Tahap
        </label>
        <select
          id="filter-tahap"
          className="select"
          value={filters.tahap}
          onChange={(e) => update('tahap', e.target.value)}
        >
          <option value="">Semua Tahap</option>
          {options.tahap.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-item">
        <label className="filter-label" htmlFor="filter-seleksi">
          Hasil Seleksi
        </label>
        <select
          id="filter-seleksi"
          className="select"
          value={filters.seleksi}
          onChange={(e) => update('seleksi', e.target.value)}
        >
          <option value="">Semua Seleksi</option>
          {options.seleksi.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {hasFilter && (
        <button type="button" className="btn btn-secondary" onClick={onReset}>
          <RotateCcw size={14} />
          Reset
        </button>
      )}
    </section>
  );
}
