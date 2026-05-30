import { RESOURCES, RESOURCE_ORDER } from '../config'

export default function Sidebar({ view, onNavigate }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-logo">🍕</span>
        <div>
          <h1>Pizzería</h1>
          <small>Panel de administración</small>
        </div>
      </div>

      <nav className="nav">
        <button
          className={`nav-item ${view === 'dashboard' ? 'active' : ''}`}
          onClick={() => onNavigate('dashboard')}
        >
          <span className="nav-icon">📊</span> Dashboard
        </button>

        <p className="nav-section">Tablas</p>
        {RESOURCE_ORDER.map((key) => (
          <button
            key={key}
            className={`nav-item ${view === key ? 'active' : ''}`}
            onClick={() => onNavigate(key)}
          >
            <span className="nav-icon">{RESOURCES[key].icon}</span>
            {RESOURCES[key].label}
          </button>
        ))}

        <p className="nav-section">Demostración</p>
        <button
          className={`nav-item ${view === 'blob' ? 'active' : ''}`}
          onClick={() => onNavigate('blob')}
        >
          <span className="nav-icon">🧬</span> Demo BLOB
        </button>
      </nav>

      <div className="sidebar-foot">PostgreSQL · base «Pizza»</div>
    </aside>
  )
}
