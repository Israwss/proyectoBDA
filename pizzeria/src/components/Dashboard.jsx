import { RESOURCES, RESOURCE_ORDER } from '../config'

export default function Dashboard({ stats, onNavigate }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>📊 Dashboard</h2>
          <p className="subtitle">Resumen general de la pizzería</p>
        </div>
      </header>

      <div className="stat-grid">
        <div className="stat-card featured">
          <span className="stat-icon">💰</span>
          <div>
            <p className="stat-label">Ingresos (pedidos activos)</p>
            <p className="stat-value">
              ${stats ? Number(stats.ingresos || 0).toFixed(2) : '—'}
            </p>
          </div>
        </div>

        {RESOURCE_ORDER.map((key) => (
          <button key={key} className="stat-card" onClick={() => onNavigate(key)}>
            <span className="stat-icon">{RESOURCES[key].icon}</span>
            <div>
              <p className="stat-label">{RESOURCES[key].label}</p>
              <p className="stat-value">{stats ? (stats[key] ?? 0) : '—'}</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}
