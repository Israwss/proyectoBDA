// Conexión a PostgreSQL (pool de conexiones)
import pg from 'pg'

const { Pool } = pg

export const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT) || 5432,
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'admin123',
  database: process.env.PGDATABASE || 'Pizza',
})

// Pequeña verificación al arrancar
pool
  .query('SELECT 1')
  .then(() => console.log('✅ Conectado a PostgreSQL (base: %s)', pool.options.database))
  .catch((err) => {
    console.error('❌ No se pudo conectar a PostgreSQL:', err.message)
    console.error('   Revisa host/usuario/contraseña/base en server/db.js')
  })
