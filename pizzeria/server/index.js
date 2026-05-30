// API REST con CRUD genérico para la base de datos Pizza
import express from 'express'
import cors from 'cors'
import multer from 'multer'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.join(__dirname, 'uploads')
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

const app = express()
app.use(cors())
app.use(express.json())

// Archivos subidos: accesibles en http://localhost:3001/uploads/<archivo>
app.use('/uploads', express.static(UPLOADS_DIR))

// ------------------------------------------------------------
//  Carga de archivos (imágenes, audio, video, txt)
// ------------------------------------------------------------
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    // Nombre único, conservando la extensión original
    const ext = path.extname(file.originalname)
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-z0-9_-]+/gi, '_')
      .slice(0, 40)
    cb(null, `${Date.now()}_${base}${ext.toLowerCase()}`)
  },
})
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } }) // 50 MB

// Multer en memoria: nos da el buffer para guardarlo como BLOB en la BD
const uploadMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } })

app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No se recibió ningún archivo' })
  res.json({
    url: `/uploads/${req.file.filename}`,
    nombre: req.file.originalname,
    size: req.file.size,
  })
})

// Extensión -> tipo permitido en la tabla multimedia
function tipoDesdeNombre(nombre) {
  const ext = path.extname(nombre).slice(1).toLowerCase()
  return ['mp4', 'mp3', 'txt', 'png', 'jpeg', 'jpg', 'wav', 'webm'].includes(ext) ? ext : 'txt'
}

// Columnas de multimedia SIN el binario (para no mandar el BLOB en los listados JSON)
const MM_SELECT =
  `id_multimedia, tipo, nombre_archivo, ruta, descripcion, fecha_subida, id_referencia, mime,
   (contenido IS NOT NULL) AS tiene_blob, octet_length(contenido) AS blob_bytes`

// ------------------------------------------------------------
//  SUBIR archivo a MULTIMEDIA guardando BLOB + RUTA a la vez
//  POST /api/multimedia/blob-upload
// ------------------------------------------------------------
app.post('/api/multimedia/blob-upload', uploadMem.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No se recibió ningún archivo' })
    const original = req.file.originalname
    const tipo = tipoDesdeNombre(original)
    const mime = req.file.mimetype || 'application/octet-stream'

    // 1) Guardar el archivo físico (la RUTA en VARCHAR)
    const ext = path.extname(original)
    const safe = path.basename(original, ext).replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40)
    const filename = `${Date.now()}_${safe}${ext.toLowerCase()}`
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), req.file.buffer)
    const ruta = `/uploads/${filename}`

    // 2) Guardar el contenido binario (el BLOB en BYTEA) en la misma fila
    const { rows } = await pool.query(
      `INSERT INTO multimedia (tipo, nombre_archivo, ruta, descripcion, mime, contenido)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${MM_SELECT}`,
      [tipo, original, ruta, req.body.descripcion || `Archivo ${tipo} con BLOB`, mime, req.file.buffer],
    )
    res.status(201).json(rows[0])
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  SERVIR el BLOB desde la base de datos
//  GET /api/multimedia/:id/blob
// ------------------------------------------------------------
app.get('/api/multimedia/:id/blob', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT contenido, mime, nombre_archivo FROM multimedia WHERE id_multimedia = $1',
      [req.params.id],
    )
    if (!rows.length || !rows[0].contenido) {
      return res.status(404).json({ error: 'Esta fila no tiene BLOB almacenado' })
    }
    res.set('Content-Type', rows[0].mime || 'application/octet-stream')
    res.set('Content-Disposition', `inline; filename="${rows[0].nombre_archivo}"`)
    res.send(rows[0].contenido) // Buffer -> binario
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  Definición de tablas: llave primaria + columnas editables.
//  Sirve como "lista blanca" para evitar inyección de nombres.
// ------------------------------------------------------------
const TABLES = {
  clientes: {
    pk: 'id_cliente',
    cols: ['nombre', 'telefono', 'correo', 'foto_perfil'],
  },
  productos: {
    pk: 'id_producto',
    cols: ['nombre', 'descripcion', 'precio', 'categoria', 'imagen', 'video_promo'],
  },
  empleados: {
    pk: 'id_empleado',
    cols: ['nombre', 'puesto', 'telefono', 'foto', 'capacitacion_video'],
  },
  pedidos: {
    pk: 'id_pedido',
    cols: ['id_cliente', 'fecha', 'total', 'estado', 'tipo_entrega'],
  },
  detalle_pedido: {
    pk: 'id_detalle',
    cols: ['id_pedido', 'id_producto', 'cantidad', 'subtotal'],
  },
  resenas: {
    pk: 'id_resena',
    cols: ['id_cliente', 'id_producto', 'calificacion', 'comentario', 'audio_resena'],
  },
  multimedia: {
    pk: 'id_multimedia',
    cols: ['tipo', 'nombre_archivo', 'ruta', 'descripcion', 'fecha_subida', 'id_referencia'],
  },
}

// Middleware: valida que :table exista en la lista blanca
function resolveTable(req, res, next) {
  const def = TABLES[req.params.table]
  if (!def) return res.status(404).json({ error: `Tabla desconocida: ${req.params.table}` })
  req.tableDef = def
  req.tableName = req.params.table
  next()
}

// Convierte '' en null para columnas opcionales
const clean = (v) => (v === '' || v === undefined ? null : v)

// ------------------------------------------------------------
//  Estadísticas para el dashboard
// ------------------------------------------------------------
app.get('/api/stats', async (_req, res) => {
  try {
    const result = {}
    for (const name of Object.keys(TABLES)) {
      const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM ${name}`)
      result[name] = rows[0].n
    }
    // Ingresos totales de pedidos entregados/activos
    const { rows: ing } = await pool.query(
      `SELECT COALESCE(SUM(total), 0)::float AS ingresos FROM pedidos WHERE estado <> 'cancelado'`,
    )
    result.ingresos = ing[0].ingresos
    res.json(result)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  RECIBO de un pedido  GET /api/pedidos/:id/recibo
//  Genera un .txt, lo guarda en /uploads y lo registra en multimedia.
// ------------------------------------------------------------
app.get('/api/pedidos/:id/recibo', async (req, res) => {
  try {
    const id = req.params.id
    const { rows: ped } = await pool.query(
      `SELECT p.*, c.nombre AS cliente, c.telefono
         FROM pedidos p JOIN clientes c ON c.id_cliente = p.id_cliente
        WHERE p.id_pedido = $1`,
      [id],
    )
    if (!ped.length) return res.status(404).json({ error: 'Pedido no encontrado' })
    const p = ped[0]

    const { rows: items } = await pool.query(
      `SELECT d.cantidad, d.subtotal, pr.nombre, pr.precio
         FROM detalle_pedido d JOIN productos pr ON pr.id_producto = d.id_producto
        WHERE d.id_pedido = $1
        ORDER BY d.id_detalle`,
      [id],
    )

    const line = '='.repeat(42)
    const L = []
    L.push(line)
    L.push('            🍕  PIZZERÍA'.padEnd(42))
    L.push('         RECIBO DE COMPRA')
    L.push(line)
    L.push(`Pedido #:    ${p.id_pedido}`)
    L.push(`Fecha:       ${new Date(p.fecha).toLocaleString('es-MX')}`)
    L.push(`Cliente:     ${p.cliente}`)
    L.push(`Teléfono:    ${p.telefono || '-'}`)
    L.push(`Entrega:     ${p.tipo_entrega}`)
    L.push(`Estado:      ${p.estado}`)
    L.push(line)
    L.push('Cant  Producto                  Subtotal')
    L.push('-'.repeat(42))
    for (const it of items) {
      const cant = String(it.cantidad).padEnd(5)
      const nom = String(it.nombre).slice(0, 22).padEnd(24)
      const sub = `$${Number(it.subtotal).toFixed(2)}`.padStart(11)
      L.push(`${cant}${nom}${sub}`)
    }
    L.push('-'.repeat(42))
    L.push(`TOTAL:`.padEnd(30) + `$${Number(p.total).toFixed(2)}`.padStart(12))
    L.push(line)
    L.push('     ¡Gracias por su preferencia!')
    L.push(line)
    const texto = L.join('\r\n')

    // Guardar archivo y registrar en multimedia
    const filename = `recibo_pedido_${id}_${Date.now()}.txt`
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), texto, 'utf8')
    const url = `/uploads/${filename}`
    await pool.query(
      `INSERT INTO multimedia (tipo, nombre_archivo, ruta, descripcion, id_referencia)
       VALUES ('txt', $1, $2, $3, $4)`,
      [filename, url, `Recibo exportado del pedido #${id}`, Number(id)],
    )

    res.json({ url, texto })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  LISTAR  GET /api/:table
// ------------------------------------------------------------
app.get('/api/:table', resolveTable, async (req, res) => {
  try {
    // En multimedia no devolvemos el BLOB (sería enorme); solo si existe
    const cols = req.tableName === 'multimedia' ? MM_SELECT : '*'
    const { rows } = await pool.query(
      `SELECT ${cols} FROM ${req.tableName} ORDER BY ${req.tableDef.pk} ASC`,
    )
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  OBTENER UNO  GET /api/:table/:id
// ------------------------------------------------------------
app.get('/api/:table/:id', resolveTable, async (req, res) => {
  try {
    const cols = req.tableName === 'multimedia' ? MM_SELECT : '*'
    const { rows } = await pool.query(
      `SELECT ${cols} FROM ${req.tableName} WHERE ${req.tableDef.pk} = $1`,
      [req.params.id],
    )
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' })
    res.json(rows[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  CREAR  POST /api/:table
// ------------------------------------------------------------
app.post('/api/:table', resolveTable, async (req, res) => {
  try {
    // Solo columnas permitidas que vengan con valor
    const entries = req.tableDef.cols
      .filter((c) => req.body[c] !== '' && req.body[c] !== undefined && req.body[c] !== null)
      .map((c) => [c, req.body[c]])

    if (!entries.length) return res.status(400).json({ error: 'Sin datos para insertar' })

    const cols = entries.map(([c]) => c)
    const vals = entries.map(([, v]) => v)
    const params = cols.map((_, i) => `$${i + 1}`)

    const { rows } = await pool.query(
      `INSERT INTO ${req.tableName} (${cols.join(', ')}) VALUES (${params.join(', ')}) RETURNING *`,
      vals,
    )
    res.status(201).json(rows[0])
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  ACTUALIZAR  PUT /api/:table/:id
// ------------------------------------------------------------
app.put('/api/:table/:id', resolveTable, async (req, res) => {
  try {
    const cols = req.tableDef.cols.filter((c) => c in req.body)
    if (!cols.length) return res.status(400).json({ error: 'Sin datos para actualizar' })

    const sets = cols.map((c, i) => `${c} = $${i + 1}`)
    const vals = cols.map((c) => clean(req.body[c]))

    const { rows } = await pool.query(
      `UPDATE ${req.tableName} SET ${sets.join(', ')}
       WHERE ${req.tableDef.pk} = $${cols.length + 1} RETURNING *`,
      [...vals, req.params.id],
    )
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' })
    res.json(rows[0])
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ------------------------------------------------------------
//  ELIMINAR  DELETE /api/:table/:id
// ------------------------------------------------------------
app.delete('/api/:table/:id', resolveTable, async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM ${req.tableName} WHERE ${req.tableDef.pk} = $1`,
      [req.params.id],
    )
    if (!rowCount) return res.status(404).json({ error: 'No encontrado' })
    res.json({ ok: true })
  } catch (err) {
    // Errores típicos: violación de llave foránea (registro en uso)
    res.status(400).json({ error: err.message })
  }
})

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`🍕 API escuchando en http://localhost:${PORT}`))
