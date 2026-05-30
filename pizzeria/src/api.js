// Cliente de API: envoltorio sencillo sobre fetch hacia /api
const BASE = '/api'

async function handle(res) {
  if (!res.ok) {
    let msg = `Error ${res.status}`
    try {
      const data = await res.json()
      if (data.error) msg = data.error
    } catch {
      /* respuesta sin JSON */
    }
    throw new Error(msg)
  }
  // DELETE puede devolver { ok: true }
  return res.status === 204 ? null : res.json()
}

export const api = {
  list: (table) => fetch(`${BASE}/${table}`).then(handle),
  get: (table, id) => fetch(`${BASE}/${table}/${id}`).then(handle),
  create: (table, body) =>
    fetch(`${BASE}/${table}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(handle),
  update: (table, id, body) =>
    fetch(`${BASE}/${table}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(handle),
  remove: (table, id) =>
    fetch(`${BASE}/${table}/${id}`, { method: 'DELETE' }).then(handle),
  stats: () => fetch(`${BASE}/stats`).then(handle),

  // Sube un archivo y devuelve { url, nombre, size }
  upload: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return fetch(`${BASE}/upload`, { method: 'POST', body: fd }).then(handle)
  },

  // Genera el recibo .txt de un pedido -> { url, texto }
  recibo: (idPedido) => fetch(`${BASE}/pedidos/${idPedido}/recibo`).then(handle),

  // Sube un archivo a multimedia guardando BLOB + ruta
  uploadBlob: (file, descripcion) => {
    const fd = new FormData()
    fd.append('file', file)
    if (descripcion) fd.append('descripcion', descripcion)
    return fetch(`${BASE}/multimedia/blob-upload`, { method: 'POST', body: fd }).then(handle)
  },

  // URL para servir el BLOB de una fila multimedia desde la base de datos
  blobUrl: (id) => `${BASE}/multimedia/${id}/blob`,
}

