// Crea filas de demostración en la tabla multimedia que guardan el archivo
// de DOS formas: la RUTA (VARCHAR) y el CONTENIDO binario (BLOB / BYTEA).
//
// Tipos sembrados: mp4, mp3, txt, png, jpeg
// Uso:  node server/seed-blob.js
import path from 'node:path'
import fs from 'node:fs'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.join(__dirname, 'uploads')
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

// ---------- Generador de PNG real (gradiente), sin dependencias ----------
function crc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    let c = (crc ^ buf[i]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const t = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0)
  return Buffer.concat([len, t, data, crc])
}
function makePng(w, h) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type RGB
  const raw = Buffer.alloc(h * (1 + w * 3))
  let o = 0
  for (let y = 0; y < h; y++) {
    raw[o++] = 0 // filtro 0
    for (let x = 0; x < w; x++) {
      raw[o++] = Math.floor((255 * x) / w) // R
      raw[o++] = Math.floor((255 * y) / h) // G
      raw[o++] = 160 // B
    }
  }
  const idat = zlib.deflateSync(raw)
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))])
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  fs.writeFileSync(dest, buf)
  return buf
}

// Asegura que exista el archivo físico y devuelve su buffer
function ensureFile(name, makeBuffer) {
  const p = path.join(UPLOADS_DIR, name)
  if (!fs.existsSync(p)) fs.writeFileSync(p, makeBuffer())
  return fs.readFileSync(p)
}

async function run() {
  // Limpiar demos anteriores para poder re-ejecutar
  await pool.query(`DELETE FROM multimedia WHERE descripcion LIKE 'DEMO BLOB%'`)

  const items = []

  // mp4 y mp3: reutilizamos las muestras descargadas antes (si existen)
  for (const [name, tipo, mime, desc] of [
    ['muestra_promo.mp4', 'mp4', 'video/mp4', 'DEMO BLOB — video'],
    ['muestra_audio.mp3', 'mp3', 'audio/mpeg', 'DEMO BLOB — audio'],
  ]) {
    const p = path.join(UPLOADS_DIR, name)
    if (fs.existsSync(p)) items.push({ name, tipo, mime, desc, buf: fs.readFileSync(p) })
    else console.warn(`  ⚠️  Falta ${name} (corre antes: node server/seed-av.js)`)
  }

  // txt generado
  const txt = ensureFile('demo_nota.txt', () =>
    Buffer.from('Nota de prueba\r\nPizzería — almacenamiento BLOB + ruta.\r\n', 'utf8'),
  )
  items.push({ name: 'demo_nota.txt', tipo: 'txt', mime: 'text/plain', desc: 'DEMO BLOB — texto', buf: txt })

  // png generado localmente
  const png = ensureFile('demo_imagen.png', () => makePng(320, 200))
  items.push({ name: 'demo_imagen.png', tipo: 'png', mime: 'image/png', desc: 'DEMO BLOB — imagen PNG', buf: png })

  // jpeg descargado (con respaldo: si falla, se omite)
  try {
    const buf = await download('https://www.w3schools.com/html/pic_trulli.jpg', path.join(UPLOADS_DIR, 'demo_imagen.jpg'))
    items.push({ name: 'demo_imagen.jpg', tipo: 'jpeg', mime: 'image/jpeg', desc: 'DEMO BLOB — imagen JPEG', buf })
  } catch (err) {
    console.warn(`  ⚠️  No se pudo descargar el JPEG de muestra: ${err.message}`)
  }

  // Insertar cada item guardando RUTA (varchar) + CONTENIDO (blob)
  for (const it of items) {
    await pool.query(
      `INSERT INTO multimedia (tipo, nombre_archivo, ruta, descripcion, mime, contenido)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [it.tipo, it.name, `/uploads/${it.name}`, it.desc, it.mime, it.buf],
    )
    console.log(`  ✓ ${it.tipo.padEnd(4)} ${it.name}  (BLOB ${Math.round(it.buf.length / 1024)} KB + ruta)`)
  }

  console.log(`✅ ${items.length} archivos demo almacenados con BLOB + ruta en la tabla multimedia.`)
  await pool.end()
}

run().catch((err) => {
  console.error('❌ Error:', err.message)
  process.exit(1)
})
