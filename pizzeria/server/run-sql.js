// Ejecuta un archivo .sql contra la base de datos.
// Uso:  node server/run-sql.js db/02_blob.sql
import fs from 'node:fs'
import { pool } from './db.js'

const file = process.argv[2]
if (!file) {
  console.error('Uso: node server/run-sql.js <archivo.sql>')
  process.exit(1)
}

const sql = fs.readFileSync(file, 'utf8')
try {
  await pool.query(sql)
  console.log(`✅ Ejecutado: ${file}`)
} catch (err) {
  console.error(`❌ Error ejecutando ${file}:`, err.message)
  process.exitCode = 1
} finally {
  await pool.end()
}
