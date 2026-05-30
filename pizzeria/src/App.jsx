import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { RESOURCES } from './config'
import Sidebar from './components/Sidebar'
import Dashboard from './components/Dashboard'
import DataTable from './components/DataTable'
import RecordForm from './components/RecordForm'
import BlobDemo from './components/BlobDemo'
import './App.css'

// Tablas que se usan como opciones de llave foránea en los formularios
const LOOKUP_TABLES = ['clientes', 'productos', 'pedidos']

export default function App() {
  const [view, setView] = useState('dashboard') // 'dashboard' o clave de recurso
  const [rows, setRows] = useState([])
  const [lookups, setLookups] = useState({})
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [toast, setToast] = useState(null)

  const notify = (text, kind = 'success') => {
    setToast({ text, kind })
    setTimeout(() => setToast(null), 3000)
  }

  // Carga las tablas de lookup (para resolver nombres de FK)
  const loadLookups = useCallback(async () => {
    const entries = await Promise.all(
      LOOKUP_TABLES.map(async (t) => [t, await api.list(t).catch(() => [])]),
    )
    setLookups(Object.fromEntries(entries))
  }, [])

  const loadStats = useCallback(async () => {
    setStats(await api.stats().catch(() => null))
  }, [])

  // Carga los datos del recurso seleccionado
  const loadRows = useCallback(async (key) => {
    setLoading(true)
    setError('')
    try {
      setRows(await api.list(key))
    } catch (err) {
      setError(err.message)
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadLookups()
  }, [loadLookups])

  useEffect(() => {
    if (view === 'dashboard') loadStats()
    else if (view === 'blob') {
      /* la página BLOB carga sus propios datos */
    } else loadRows(view)
  }, [view, loadStats, loadRows])

  const handleNew = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const handleEdit = (row) => {
    setEditing(row)
    setFormOpen(true)
  }

  const handleSave = async (formData) => {
    const pk = RESOURCES[view].pk
    if (editing) {
      await api.update(view, editing[pk], formData)
      notify('Registro actualizado ✅')
    } else {
      await api.create(view, formData)
      notify('Registro creado ✅')
    }
    setFormOpen(false)
    setEditing(null)
    await loadRows(view)
    if (LOOKUP_TABLES.includes(view)) loadLookups()
  }

  const handleDelete = async (row) => {
    const pk = RESOURCES[view].pk
    if (!confirm(`¿Eliminar el registro #${row[pk]}? Esta acción no se puede deshacer.`)) return
    try {
      await api.remove(view, row[pk])
      notify('Registro eliminado 🗑️')
      await loadRows(view)
      if (LOOKUP_TABLES.includes(view)) loadLookups()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div className="layout">
      <Sidebar view={view} onNavigate={setView} />

      <main className="content">
        {view === 'dashboard' ? (
          <Dashboard stats={stats} onNavigate={setView} />
        ) : view === 'blob' ? (
          <BlobDemo notify={notify} />
        ) : loading ? (
          <div className="loader">Cargando…</div>
        ) : error ? (
          <div className="panel">
            <p className="form-error">⚠️ {error}</p>
            <p className="muted">
              ¿Está corriendo el backend? Ejecuta <code>npm run server</code> en otra terminal.
            </p>
          </div>
        ) : (
          <DataTable
            resourceKey={view}
            rows={rows}
            lookups={lookups}
            onNew={handleNew}
            onEdit={handleEdit}
            onDelete={handleDelete}
            notify={notify}
          />
        )}
      </main>

      {formOpen && (
        <RecordForm
          resourceKey={view}
          record={editing}
          lookups={lookups}
          onSave={handleSave}
          onClose={() => {
            setFormOpen(false)
            setEditing(null)
          }}
        />
      )}

      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
    </div>
  )
}
