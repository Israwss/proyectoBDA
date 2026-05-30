// Genera imágenes ficticias (SVG) para clientes, productos y empleados,
// las guarda en server/uploads y actualiza la ruta en la base de datos.
//
// Uso:  node server/seed-media.js
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.join(__dirname, 'uploads')
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

// Paleta de fondos; se elige según el nombre para que sea estable
const PALETTES = [
  ['#e63946', '#f4a261'],
  ['#2a9d8f', '#8ecae6'],
  ['#6a4c93', '#b298dc'],
  ['#f4a261', '#e9c46a'],
  ['#118ab2', '#06d6a0'],
  ['#ef476f', '#ffd166'],
]

function hash(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0
  return h
}

function initials(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
}

// Escapa texto para incrustarlo en SVG
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function makeSvg({ emoji, label, sub }) {
  const [c1, c2] = PALETTES[hash(label) % PALETTES.length]
  const id = 'g' + (hash(label) % 9999)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" rx="36" fill="url(#${id})"/>
  <circle cx="200" cy="160" r="96" fill="rgba(255,255,255,0.18)"/>
  <text x="200" y="195" font-size="120" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
  <text x="200" y="312" font-size="34" font-family="Segoe UI, Arial" font-weight="700"
        fill="#fff" text-anchor="middle">${esc(label)}</text>
  ${sub ? `<text x="200" y="350" font-size="20" font-family="Segoe UI, Arial"
        fill="rgba(255,255,255,0.85)" text-anchor="middle">${esc(sub)}</text>` : ''}
</svg>`
}

function write(filename, svg) {
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), svg, 'utf8')
  return `/uploads/${filename}`
}

const EMP_EMOJI = { pizzero: '👨‍🍳', cajera: '🧑‍💼', cajero: '🧑‍💼', repartidor: '🛵' }
const PROD_EMOJI = { pizza: '🍕', bebida: '🥤', entrada: '🍞', postre: '🍰' }

async function run() {
  let total = 0

  // Clientes -> avatar con iniciales
  const { rows: clientes } = await pool.query('SELECT id_cliente, nombre FROM clientes')
  for (const c of clientes) {
    const url = write(`cliente_${c.id_cliente}.svg`, makeSvg({ emoji: '🧑', label: initials(c.nombre), sub: c.nombre.split(' ')[0] }))
    await pool.query('UPDATE clientes SET foto_perfil = $1 WHERE id_cliente = $2', [url, c.id_cliente])
    total++
  }

  // Empleados -> avatar según puesto
  const { rows: empleados } = await pool.query('SELECT id_empleado, nombre, puesto FROM empleados')
  for (const e of empleados) {
    const emoji = EMP_EMOJI[(e.puesto || '').toLowerCase()] || '🧑‍🍳'
    const url = write(`empleado_${e.id_empleado}.svg`, makeSvg({ emoji, label: e.nombre.split(' ')[0], sub: e.puesto }))
    await pool.query('UPDATE empleados SET foto = $1 WHERE id_empleado = $2', [url, e.id_empleado])
    total++
  }

  // Productos -> imagen según categoría
  const { rows: productos } = await pool.query('SELECT id_producto, nombre, categoria FROM productos')
  for (const pr of productos) {
    const emoji = PROD_EMOJI[(pr.categoria || '').toLowerCase()] || '🍽️'
    const url = write(`producto_${pr.id_producto}.svg`, makeSvg({ emoji, label: pr.nombre, sub: pr.categoria }))
    await pool.query('UPDATE productos SET imagen = $1 WHERE id_producto = $2', [url, pr.id_producto])
    total++
  }

  console.log(`✅ ${total} imágenes ficticias generadas en server/uploads y rutas actualizadas en la BD.`)
  await pool.end()
}

run().catch((err) => {
  console.error('❌ Error generando imágenes:', err.message)
  process.exit(1)
})
