// Descarga archivos de audio/video REALES (de dominio público) y los asigna
// a productos, empleados y reseñas, actualizando también el catálogo multimedia.
//
// Uso:  node server/seed-av.js
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.join(__dirname, 'uploads')
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

// Fuentes de muestra (archivos pequeños y de uso libre)
const SOURCES = {
  promo: { file: 'muestra_promo.mp4', urls: ['https://www.w3schools.com/html/mov_bbb.mp4'] },
  capacitacion: { file: 'muestra_capacitacion.mp4', urls: ['https://www.w3schools.com/html/movie.mp4', 'https://www.w3schools.com/html/mov_bbb.mp4'] },
  audio: { file: 'muestra_audio.mp3', urls: ['https://www.w3schools.com/html/horse.mp3'] },
}

async function download({ file, urls }) {
  const dest = path.join(UPLOADS_DIR, file)
  for (const url of urls) {
    try {
      const res = await fetch(url, { redirect: 'follow' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      fs.writeFileSync(dest, buf)
      console.log(`  ↓ ${file}  (${Math.round(buf.length / 1024)} KB)  desde ${url}`)
      return `/uploads/${file}`
    } catch (err) {
      console.warn(`  ⚠️  Falló ${url}: ${err.message}`)
    }
  }
  throw new Error(`No se pudo descargar ${file}`)
}

async function run() {
  console.log('Descargando muestras…')
  const promoUrl = await download(SOURCES.promo)
  const capUrl = await download(SOURCES.capacitacion)
  const audioUrl = await download(SOURCES.audio)

  // Asignar video promocional a las pizzas
  const r1 = await pool.query(
    `UPDATE productos SET video_promo = $1 WHERE categoria ILIKE 'pizza'`,
    [promoUrl],
  )
  // Video de capacitación a todos los empleados
  const r2 = await pool.query(`UPDATE empleados SET capacitacion_video = $1`, [capUrl])
  // Audio a todas las reseñas
  const r3 = await pool.query(`UPDATE resenas SET audio_resena = $1`, [audioUrl])

  // Actualizar el catálogo multimedia para que apunte a archivos reales
  await pool.query(`UPDATE multimedia SET ruta = $1 WHERE tipo = 'mp4'`, [promoUrl])
  await pool.query(`UPDATE multimedia SET ruta = $1 WHERE tipo = 'mp3'`, [audioUrl])

  console.log(
    `✅ Listo: ${r1.rowCount} producto(s) con video, ${r2.rowCount} empleado(s) con capacitación, ${r3.rowCount} reseña(s) con audio.`,
  )
  await pool.end()
}

run().catch((err) => {
  console.error('❌ Error:', err.message)
  process.exit(1)
})
