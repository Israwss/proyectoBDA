import { useEffect, useRef, useState } from 'react'
import { RESOURCES } from '../config'
import { api } from '../api'

// Convierte un timestamp de la BD a valor para <input type="datetime-local">
function toDatetimeLocal(value) {
  if (!value) return ''
  const d = new Date(value)
  if (isNaN(d)) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function toDateInput(value) {
  if (!value) return ''
  return String(value).slice(0, 10)
}

export default function RecordForm({ resourceKey, record, lookups, onSave, onClose }) {
  const resource = RESOURCES[resourceKey]
  const isEdit = Boolean(record)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const initial = {}
    for (const f of resource.fields) {
      let v = record ? record[f.name] : ''
      if (f.type === 'datetime') v = toDatetimeLocal(v)
      else if (f.type === 'date') v = toDateInput(v)
      initial[f.name] = v ?? ''
    }
    setForm(initial)
  }, [resourceKey, record, resource.fields])

  const set = (name, value) => setForm((prev) => ({ ...prev, [name]: value }))

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave(form)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>
            {resource.icon} {isEdit ? 'Editar' : 'Nuevo'} — {resource.label}
          </h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>

        <form className="form" onSubmit={submit}>
          <div className="form-grid">
            {resource.fields.map((f) => (
              <div
                key={f.name}
                className={`field ${f.type === 'textarea' ? 'field-wide' : ''}`}
              >
                <label htmlFor={f.name}>
                  {f.label} {f.required && <span className="req">*</span>}
                </label>
                {renderInput(f, form[f.name] ?? '', set, lookups)}
              </div>
            ))}
          </div>

          {error && <p className="form-error">⚠️ {error}</p>}

          <footer className="modal-foot">
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn primary" disabled={saving}>
              {saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}

function renderInput(f, value, set, lookups) {
  const common = {
    id: f.name,
    value,
    required: f.required,
    placeholder: f.placeholder || '',
    onChange: (e) => set(f.name, e.target.value),
  }

  switch (f.type) {
    case 'textarea':
      return <textarea {...common} rows={3} />
    case 'number':
      return <input type="number" step={f.step || '1'} {...common} />
    case 'email':
      return <input type="email" {...common} />
    case 'datetime':
      return <input type="datetime-local" {...common} />
    case 'date':
      return <input type="date" {...common} />
    case 'select':
      return (
        <select {...common}>
          <option value="">— Selecciona —</option>
          {f.options.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      )
    case 'fk': {
      const items = lookups[f.ref] || []
      const refPk = RESOURCES[f.ref].pk
      return (
        <select {...common}>
          <option value="">— Selecciona —</option>
          {items.map((it) => (
            <option key={it[refPk]} value={it[refPk]}>
              #{it[refPk]} · {it[f.refLabel]}
            </option>
          ))}
        </select>
      )
    }
    case 'file':
      return <MediaField field={f} value={value} onChange={(v) => set(f.name, v)} />
    default:
      return <input type="text" {...common} />
  }
}

// Campo de carga de archivo con vista previa
function MediaField({ field, value, onChange }) {
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [err, setErr] = useState('')

  const pick = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setErr('')
    try {
      const { url } = await api.upload(file)
      onChange(url)
    } catch (ex) {
      setErr(ex.message)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="media-field">
      {value ? (
        <div className="media-preview">
          <MediaThumb media={field.media} url={value} />
          <a href={value} target="_blank" rel="noreferrer" className="media-link">
            {value.split('/').pop()}
          </a>
          <button type="button" className="icon-btn del" title="Quitar" onClick={() => onChange('')}>
            ✕
          </button>
        </div>
      ) : (
        <p className="muted small">Sin archivo</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={field.accept}
        style={{ display: 'none' }}
        onChange={pick}
      />
      <button
        type="button"
        className="btn ghost small"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
      >
        {uploading ? 'Subiendo…' : value ? 'Cambiar archivo' : '📎 Subir archivo'}
      </button>
      {err && <span className="form-error small">{err}</span>}
    </div>
  )
}

export function MediaThumb({ media, url }) {
  if (!url) return null
  if (media === 'image') return <img className="thumb" src={url} alt="" />
  if (media === 'audio') return <audio className="thumb-audio" src={url} controls />
  if (media === 'video') return <video className="thumb" src={url} muted />
  return <span className="thumb thumb-file">📄</span>
}
