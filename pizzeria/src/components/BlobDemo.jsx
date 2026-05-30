import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

// Renderiza un medio según su tipo, dada una URL (puede ser ruta o BLOB)
function Media({ tipo, src }) {
  if (['mp4', 'webm'].includes(tipo)) return <video className="blob-media" src={src} controls />
  if (['mp3', 'wav'].includes(tipo)) return <audio className="blob-audio" src={src} controls />
  if (['png', 'jpeg', 'jpg'].includes(tipo)) return <img className="blob-media" src={src} alt="" />
  return (
    <a className="blob-file" href={src} target="_blank" rel="noreferrer">
      📄 abrir archivo
    </a>
  )
}

export default function BlobDemo({ notify }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef(null)

  const load = async () => {
    setLoading(true)
    const all = await api.list('multimedia').catch(() => [])
    setRows(all.filter((r) => r.tiene_blob))
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const onPick = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await api.uploadBlob(file)
      notify?.('Archivo guardado como BLOB + ruta ✅')
      await load()
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>🧬 Demostración BLOB vs Ruta</h2>
          <p className="subtitle">
            Cada archivo se guarda dos veces: como <b>ruta (VARCHAR)</b> y como{' '}
            <b>contenido binario (BLOB / BYTEA)</b>. Aquí se muestra el mismo medio reproducido
            desde ambos orígenes.
          </p>
        </div>
        <div className="panel-actions">
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*,audio/*,.txt"
            style={{ display: 'none' }}
            onChange={onPick}
          />
          <button
            className="btn primary"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? 'Subiendo…' : '📎 Subir (BLOB + ruta)'}
          </button>
        </div>
      </header>

      {loading ? (
        <div className="loader">Cargando…</div>
      ) : rows.length === 0 ? (
        <p className="muted">
          No hay archivos con BLOB todavía. Sube uno o ejecuta{' '}
          <code>node server/seed-blob.js</code>.
        </p>
      ) : (
        <div className="blob-grid">
          {rows.map((r) => (
            <article className="blob-card" key={r.id_multimedia}>
              <div className="blob-card-head">
                <span className="badge blue">{r.tipo}</span>
                <strong>{r.nombre_archivo}</strong>
                <span className="muted small">
                  #{r.id_multimedia} · {r.blob_bytes ? Math.round(r.blob_bytes / 1024) + ' KB' : ''}
                </span>
              </div>

              <div className="blob-pair">
                <div className="blob-col">
                  <p className="blob-tag varchar">① Desde RUTA (VARCHAR)</p>
                  <Media tipo={r.tipo} src={r.ruta} />
                  <code className="blob-src">{r.ruta}</code>
                </div>
                <div className="blob-col">
                  <p className="blob-tag blob">② Desde BLOB (BYTEA en BD)</p>
                  <Media tipo={r.tipo} src={api.blobUrl(r.id_multimedia)} />
                  <code className="blob-src">/api/multimedia/{r.id_multimedia}/blob</code>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
