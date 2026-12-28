import { RotateCcw, Search } from 'lucide-react';

export interface FilterState {
  search: string;
  status: string;
  pic: string;
  witel: string;
  tahap: string;
  seleksi: string;
}

interface FiltersBarProps {
  filters: FilterState;
  options: {
    status: string[];
    pic: string[];
    witel: string[];
    tahap: string[];
    seleksi: string[];
  };
  onChange: (next: FilterState) => void;
  onReset: () => void;
}

export function FiltersBar({ filters, options, onChange, onReset }: FiltersBarProps) {
  const hasFilter =
    Boolean(filters.search) ||
    Boolean(filters.status) ||
    Boolean(filters.pic) ||
    Boolean(filters.witel) ||
    Boolean(filters.tahap) ||
    Boolean(filters.seleksi);

  const update = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <section className="card filters-bar" aria-label="Pencarian dan filter">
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
