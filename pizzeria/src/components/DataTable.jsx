import { useEffect, useMemo, useState } from 'react'
import { RESOURCES } from '../config'
import { api } from '../api'
import { MediaThumb } from './RecordForm'

const PAGE_SIZE = 8

// Da formato a un valor de celda según el tipo de campo
function formatCell(field, value, lookups) {
  if (field.type === 'file') {
    if (!value) return <span className="muted">—</span>
    return (
      <a href={value} target="_blank" rel="noreferrer" className="cell-media" title={value}>
        <MediaThumb media={field.media} url={value} />
      </a>
    )
  }
  if (value === null || value === undefined || value === '') return <span className="muted">—</span>

  if (field.type === 'fk') {
    const items = lookups[field.ref] || []
    const refPk = RESOURCES[field.ref].pk
    const found = items.find((it) => String(it[refPk]) === String(value))
    return found ? `#${value} · ${found[field.refLabel]}` : `#${value}`
  }
  if (field.type === 'datetime') return new Date(value).toLocaleString('es-MX')
  if (field.type === 'date') return String(value).slice(0, 10)
  if (field.name === 'calificacion') return '⭐'.repeat(Number(value))
  if (field.type === 'number' && /precio|total|subtotal/.test(field.name)) {
    return `$${Number(value).toFixed(2)}`
  }
  const str = String(value)
  return str.length > 60 ? str.slice(0, 60) + '…' : str
}

const ESTADO_CLASS = {
  pendiente: 'badge gray',
  en_preparacion: 'badge amber',
  en_camino: 'badge blue',
  entregado: 'badge green',
  cancelado: 'badge red',
}

// Descarga un texto como archivo .txt
function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

export default function DataTable({ resourceKey, rows, lookups, onNew, onEdit, onDelete, notify }) {
  const resource = RESOURCES[resourceKey]
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    if (!query.trim()) return rows
    const q = query.toLowerCase()
    return rows.filter((r) =>
      Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q)),
    )
  }, [rows, query])

  // Volver a la página 1 cuando cambian los datos o la búsqueda
  useEffect(() => setPage(1), [resourceKey, query, rows.length])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const pageRows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  // Exporta los registros filtrados a un .txt con columnas alineadas
  const exportTxt = () => {
    const cols = [resource.pk, ...resource.fields.map((f) => f.name)]
    const widths = cols.map((c) =>
      Math.max(c.length, ...filtered.map((r) => String(r[c] ?? '').length)),
    )
    const fmtRow = (vals) => vals.map((v, i) => String(v ?? '').padEnd(widths[i])).join('  ')
    const lines = [
      `PIZZERÍA — ${resource.label}`,
      `Exportado: ${new Date().toLocaleString('es-MX')}   Registros: ${filtered.length}`,
      '',
      fmtRow(cols),
      widths.map((w) => '-'.repeat(w)).join('  '),
      ...filtered.map((r) => fmtRow(cols.map((c) => r[c]))),
    ]
    downloadText(`${resourceKey}.txt`, lines.join('\r\n'))
  }

  // Genera y descarga el recibo de un pedido
  const exportRecibo = async (row) => {
    try {
      const { texto } = await api.recibo(row[resource.pk])
      downloadText(`recibo_pedido_${row[resource.pk]}.txt`, texto)
      notify?.('Recibo generado y registrado en multimedia 🧾')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>
            {resource.icon} {resource.label}
          </h2>
          <p className="subtitle">{resource.subtitle}</p>
        </div>
        <div className="panel-actions">
          <input
            className="search"
            placeholder="🔍 Buscar…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="btn ghost" onClick={exportTxt} title="Exportar a .txt">
            ⬇️ TXT
          </button>
          <button className="btn primary" onClick={onNew}>
            + Nuevo
          </button>
        </div>
      </header>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{resource.pk}</th>
              {resource.fields.map((f) => (
                <th key={f.name}>{f.label}</th>
              ))}
              <th className="col-actions">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={resource.fields.length + 2} className="empty">
                  No hay registros{query ? ' que coincidan con la búsqueda' : ' todavía'}.
                </td>
              </tr>
            )}
            {pageRows.map((row) => (
              <tr key={row[resource.pk]}>
                <td className="pk">#{row[resource.pk]}</td>
                {resource.fields.map((f) => (
                  <td key={f.name}>
                    {f.name === 'estado' && row[f.name] ? (
                      <span className={ESTADO_CLASS[row[f.name]] || 'badge gray'}>
                        {row[f.name]}
                      </span>
                    ) : (
                      formatCell(f, row[f.name], lookups)
                    )}
                  </td>
                ))}
                <td className="col-actions">
                  {resourceKey === 'pedidos' && (
                    <button
                      className="icon-btn"
                      title="Generar recibo .txt"
                      onClick={() => exportRecibo(row)}
                    >
                      🧾
                    </button>
                  )}
                  <button className="icon-btn edit" title="Editar" onClick={() => onEdit(row)}>
                    ✏️
                  </button>
                  <button
                    className="icon-btn del"
                    title="Eliminar"
                    onClick={() => onDelete(row)}
                  >
                    🗑️
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <footer className="panel-foot">
        <span>
          {filtered.length} registro(s) · página {current} de {totalPages}
        </span>
        {totalPages > 1 && (
          <div className="pager">
            <button
              className="btn ghost small"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              ‹ Anterior
            </button>
            <button
              className="btn ghost small"
              disabled={current === totalPages}
              onClick={() => setPage(current + 1)}
            >
              Siguiente ›
            </button>
          </div>
        )}
      </footer>
    </section>
  )
}
