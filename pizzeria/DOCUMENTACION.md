# 🍕 Sistema CRUD — Base de Datos «Pizza»

**Documentación técnica del proyecto**
Materia: Bases de Datos · Autor: Israel Martínez · Fecha: mayo 2026

---

## Índice

1. [Objetivo](#1-objetivo)
2. [Arquitectura general](#2-arquitectura-general)
3. [Modelo de la base de datos](#3-modelo-de-la-base-de-datos)
4. [El CRUD: endpoints y código](#4-el-crud-endpoints-y-código)
5. [Carga de archivos multimedia](#5-carga-de-archivos-multimedia)
6. [⭐ Almacenamiento BLOB vs Ruta (parte destacada)](#6--almacenamiento-blob-vs-ruta-parte-destacada)
7. [Pruebas](#7-pruebas)
8. [Cómo ejecutar el proyecto](#8-cómo-ejecutar-el-proyecto)
9. [Conclusiones](#9-conclusiones)

---

## 1. Objetivo

Construir una aplicación web con operaciones **CRUD** (Crear, Leer, Actualizar, Eliminar)
sobre una base de datos **PostgreSQL** de una pizzería, con 7 tablas relacionadas y
manejo de archivos multimedia (imágenes, video, audio y texto).

Se demuestra además el **almacenamiento dual de archivos**:

- Como **VARCHAR** → se guarda la *ubicación/ruta* del archivo (`.mp4`, `.mp3`, `.txt`, `.png`, `.jpeg`).
- Como **BLOB (BYTEA)** → se guarda el *contenido binario completo* dentro de la base de datos.

El mismo video se reproduce **dos veces** (uno desde la ruta y otro desde el BLOB) y el
mismo audio se escucha **dos veces**, comprobando que ambos mecanismos funcionan.

---

## 2. Arquitectura general

```
┌────────────────────┐      HTTP/JSON      ┌────────────────────┐      SQL       ┌──────────────┐
│   Frontend React    │  ───────────────►  │   Backend Express   │  ───────────► │  PostgreSQL   │
│   (Vite, puerto     │  ◄───────────────  │   (Node, puerto     │  ◄─────────── │  base «Pizza» │
│    5173)            │   /api  /uploads   │    3001)            │   (pg pool)    │              │
└────────────────────┘                     └────────────────────┘                └──────────────┘
```

| Capa | Tecnología | Responsabilidad |
|------|-----------|-----------------|
| Frontend | React 19 + Vite | Interfaz, formularios, tablas, vistas |
| Backend | Node + Express + `multer` | API REST, carga de archivos, lógica BLOB |
| Base de datos | PostgreSQL + driver `pg` | Persistencia de datos y BLOBs |

El frontend nunca habla directo con PostgreSQL (un navegador no puede). Las peticiones
`/api` y `/uploads` se redirigen al backend mediante el *proxy* de Vite:

```js
// vite.config.js
server: {
  proxy: {
    '/api': 'http://localhost:3001',
    '/uploads': 'http://localhost:3001',
  },
}
```

---

## 3. Modelo de la base de datos

Siete tablas con sus llaves foráneas:

```
clientes ──< pedidos ──< detalle_pedido >── productos
   │                                            │
   └──────────────< resenas >───────────────────┘
empleados        multimedia (catálogo central de archivos)
```

### Conexión (`server/db.js`)

```js
import pg from 'pg'
const { Pool } = pg

export const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT) || 5432,
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'admin123',
  database: process.env.PGDATABASE || 'Pizza',
})
```

### Creación de tablas (extracto de `db/pizzeria.sql`)

```sql
CREATE TABLE clientes (
    id_cliente   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre       VARCHAR(100) NOT NULL,
    telefono     VARCHAR(20),
    correo       VARCHAR(120) UNIQUE,
    foto_perfil  VARCHAR(255)              -- ruta a archivo .png
);

CREATE TABLE pedidos (
    id_pedido     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cliente    INTEGER NOT NULL,
    fecha         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total         DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
    estado        VARCHAR(30)  NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente','en_preparacion','en_camino','entregado','cancelado')),
    tipo_entrega  VARCHAR(20)  NOT NULL DEFAULT 'domicilio',
    CONSTRAINT fk_pedidos_cliente
        FOREIGN KEY (id_cliente) REFERENCES clientes (id_cliente)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE multimedia (
    id_multimedia  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo           VARCHAR(10) NOT NULL,
    nombre_archivo VARCHAR(150) NOT NULL,
    ruta           VARCHAR(255) NOT NULL,    -- ① ubicación (VARCHAR)
    descripcion    VARCHAR(255),
    fecha_subida   DATE NOT NULL DEFAULT CURRENT_DATE,
    id_referencia  INTEGER
);
```

> El script completo (las 7 tablas, restricciones `CHECK`, índices y datos de ejemplo)
> está en [`db/pizzeria.sql`](db/pizzeria.sql).

---

## 4. El CRUD: endpoints y código

La API expone un CRUD **genérico** para las 7 tablas. Una "lista blanca" valida el nombre
de tabla y las columnas permitidas, evitando inyección SQL; los valores siempre van como
parámetros (`$1, $2, …`).

### Definición de tablas permitidas (`server/index.js`)

```js
const TABLES = {
  clientes:       { pk: 'id_cliente',   cols: ['nombre','telefono','correo','foto_perfil'] },
  productos:      { pk: 'id_producto',  cols: ['nombre','descripcion','precio','categoria','imagen','video_promo'] },
  empleados:      { pk: 'id_empleado',  cols: ['nombre','puesto','telefono','foto','capacitacion_video'] },
  pedidos:        { pk: 'id_pedido',    cols: ['id_cliente','fecha','total','estado','tipo_entrega'] },
  detalle_pedido: { pk: 'id_detalle',   cols: ['id_pedido','id_producto','cantidad','subtotal'] },
  resenas:        { pk: 'id_resena',    cols: ['id_cliente','id_producto','calificacion','comentario','audio_resena'] },
  multimedia:     { pk: 'id_multimedia',cols: ['tipo','nombre_archivo','ruta','descripcion','fecha_subida','id_referencia'] },
}
```

### Endpoints CRUD

| Operación | Método y ruta | SQL ejecutado |
|-----------|---------------|---------------|
| **Leer todos** | `GET /api/:table` | `SELECT * FROM ...` |
| **Leer uno** | `GET /api/:table/:id` | `SELECT * FROM ... WHERE pk = $1` |
| **Crear** | `POST /api/:table` | `INSERT INTO ... VALUES (...)` |
| **Actualizar** | `PUT /api/:table/:id` | `UPDATE ... SET ... WHERE pk = $1` |
| **Eliminar** | `DELETE /api/:table/:id` | `DELETE FROM ... WHERE pk = $1` |

### Código de Crear y Actualizar

```js
// CREAR  POST /api/:table
app.post('/api/:table', resolveTable, async (req, res) => {
  const entries = req.tableDef.cols
    .filter((c) => req.body[c] !== '' && req.body[c] !== undefined && req.body[c] !== null)
    .map((c) => [c, req.body[c]])

  const cols = entries.map(([c]) => c)
  const vals = entries.map(([, v]) => v)
  const params = cols.map((_, i) => `$${i + 1}`)

  const { rows } = await pool.query(
    `INSERT INTO ${req.tableName} (${cols.join(', ')}) VALUES (${params.join(', ')}) RETURNING *`,
    vals,
  )
  res.status(201).json(rows[0])
})

// ACTUALIZAR  PUT /api/:table/:id
app.put('/api/:table/:id', resolveTable, async (req, res) => {
  const cols = req.tableDef.cols.filter((c) => c in req.body)
  const sets = cols.map((c, i) => `${c} = $${i + 1}`)
  const vals = cols.map((c) => clean(req.body[c]))

  const { rows } = await pool.query(
    `UPDATE ${req.tableName} SET ${sets.join(', ')} WHERE ${req.tableDef.pk} = $${cols.length + 1} RETURNING *`,
    [...vals, req.params.id],
  )
  res.json(rows[0])
})
```

### Frontend — cliente de API (`src/api.js`)

```js
export const api = {
  list:   (table)      => fetch(`/api/${table}`).then(handle),
  get:    (table, id)  => fetch(`/api/${table}/${id}`).then(handle),
  create: (table, b)   => fetch(`/api/${table}`,      { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(b) }).then(handle),
  update: (table,id,b) => fetch(`/api/${table}/${id}`, { method:'PUT',  headers:{'Content-Type':'application/json'}, body:JSON.stringify(b) }).then(handle),
  remove: (table, id)  => fetch(`/api/${table}/${id}`, { method:'DELETE' }).then(handle),
}
```

La interfaz muestra cada tabla con búsqueda, **paginación** (8 por página), formularios en
modal (con `<select>` para llaves foráneas), exportación a `.txt` y generación de recibos.

---

## 5. Carga de archivos multimedia

Se usa `multer` para recibir archivos. El endpoint guarda el archivo en `server/uploads/`
y lo sirve como estático en `/uploads/...`:

```js
app.use('/uploads', express.static(UPLOADS_DIR))

const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } })

app.post('/api/upload', upload.single('file'), (req, res) => {
  res.json({ url: `/uploads/${req.file.filename}`, nombre: req.file.originalname })
})
```

En los formularios, los campos de foto/video/audio son botones de carga con vista previa,
y en las tablas se muestran miniaturas, reproductor de audio y video.

---

## 6. ⭐ Almacenamiento BLOB vs Ruta (parte destacada)

> **Requisito:** que cada archivo se almacene como **BLOB** (binario en la base) **y** como
> **VARCHAR** (la ruta del `.mp4/.mp3/.txt/.png/.jpeg`), de modo que el mismo video se vea
> dos veces y el mismo audio se escuche dos veces.

### 6.1 Migración: se añade la columna BINARIA

La tabla `multimedia` se amplía con una columna `contenido BYTEA` (el BLOB) y `mime`:

```sql
-- db/02_blob.sql
ALTER TABLE multimedia ADD COLUMN IF NOT EXISTS contenido BYTEA;   -- ② BLOB binario
ALTER TABLE multimedia ADD COLUMN IF NOT EXISTS mime VARCHAR(100); -- tipo MIME para servirlo

-- Se amplían los tipos de archivo permitidos
ALTER TABLE multimedia DROP CONSTRAINT IF EXISTS multimedia_tipo_check;
ALTER TABLE multimedia ADD CONSTRAINT multimedia_tipo_check
    CHECK (tipo IN ('mp4', 'mp3', 'txt', 'png', 'jpeg', 'jpg', 'wav', 'webm'));
```

Resultado: cada fila de `multimedia` guarda **las dos cosas a la vez**:

| Columna | Tipo | Qué guarda |
|---------|------|-----------|
| `ruta` | `VARCHAR(255)` | **① La ubicación** del archivo, ej. `/uploads/muestra_promo.mp4` |
| `contenido` | `BYTEA` | **② El contenido binario completo** (el BLOB) |
| `mime` | `VARCHAR(100)` | El tipo MIME (`video/mp4`, `audio/mpeg`, `image/png`…) |

### 6.2 Subida que guarda BLOB + ruta a la vez

`multer` en memoria entrega el `buffer` del archivo, que se escribe en disco (ruta) y se
inserta como `BYTEA` (BLOB) en la misma fila:

```js
const uploadMem = multer({ storage: multer.memoryStorage() })

app.post('/api/multimedia/blob-upload', uploadMem.single('file'), async (req, res) => {
  const tipo = tipoDesdeNombre(req.file.originalname)        // mp4, mp3, png, jpeg, txt...
  const mime = req.file.mimetype

  // 1) Guardar el archivo físico  -> la RUTA (VARCHAR)
  const filename = `${Date.now()}_${safe}${ext}`
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), req.file.buffer)
  const ruta = `/uploads/${filename}`

  // 2) Guardar el contenido binario -> el BLOB (BYTEA) en la misma fila
  const { rows } = await pool.query(
    `INSERT INTO multimedia (tipo, nombre_archivo, ruta, descripcion, mime, contenido)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${MM_SELECT}`,
    [tipo, req.file.originalname, ruta, req.body.descripcion, mime, req.file.buffer],
  )
  res.status(201).json(rows[0])
})
```

### 6.3 Servir el BLOB directamente desde la base de datos

Este endpoint **no lee ningún archivo**: lee el binario desde la columna `BYTEA` y lo
envía con su tipo MIME, de modo que el navegador lo reproduce como si fuera un archivo:

```js
app.get('/api/multimedia/:id/blob', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT contenido, mime, nombre_archivo FROM multimedia WHERE id_multimedia = $1',
    [req.params.id],
  )
  res.set('Content-Type', rows[0].mime)
  res.send(rows[0].contenido)   // Buffer (BYTEA) -> binario
})
```

> **Detalle importante:** los listados (`GET /api/multimedia`) **no** devuelven el binario
> (sería enorme). En su lugar devuelven una bandera `tiene_blob` y el tamaño `blob_bytes`:
> ```js
> const MM_SELECT = `id_multimedia, tipo, nombre_archivo, ruta, descripcion,
>    fecha_subida, id_referencia, mime,
>    (contenido IS NOT NULL) AS tiene_blob, octet_length(contenido) AS blob_bytes`
> ```

### 6.4 Doble visualización en el frontend (`src/components/BlobDemo.jsx`)

La página **«Demo BLOB»** muestra cada archivo en dos columnas: a la izquierda servido
desde la **ruta** y a la derecha desde el **BLOB**. Es la misma información obtenida por
dos caminos distintos:

```jsx
<div className="blob-pair">
  <div className="blob-col">
    <p>① Desde RUTA (VARCHAR)</p>
    <Media tipo={r.tipo} src={r.ruta} />               {/* /uploads/archivo.mp4 */}
  </div>
  <div className="blob-col">
    <p>② Desde BLOB (BYTEA en BD)</p>
    <Media tipo={r.tipo} src={api.blobUrl(r.id_multimedia)} /> {/* /api/multimedia/9/blob */}
  </div>
</div>
```

donde `Media` elige el elemento HTML según el tipo:

```jsx
function Media({ tipo, src }) {
  if (['mp4','webm'].includes(tipo)) return <video src={src} controls />
  if (['mp3','wav'].includes(tipo))  return <audio src={src} controls />
  if (['png','jpeg','jpg'].includes(tipo)) return <img src={src} alt="" />
  return <a href={src} target="_blank">📄 abrir archivo</a>
}
```

**Efecto visible:** el video de promoción aparece **dos veces** (una desde el archivo y otra
desde el BLOB) y la reseña de audio se escucha **dos veces**. Así se comprueba que ambos
mecanismos de almacenamiento son válidos y equivalentes.

---

## 7. Pruebas

Todas las pruebas se ejecutaron contra la base real «Pizza» con el servidor en
`http://localhost:3001`.

### 7.1 Conexión y conteos (`GET /api/stats`)

```json
{ "clientes": 4, "productos": 5, "empleados": 3, "pedidos": 3,
  "detalle_pedido": 4, "resenas": 3, "multimedia": 7, "ingresos": 671 }
```

### 7.2 Ciclo CRUD completo sobre `clientes`

```
POST   /api/clientes        -> CREADO id=5 nombre=Cliente Prueba
PUT    /api/clientes/5      -> ACTUALIZADO telefono=5500000000
DELETE /api/clientes/5      -> ELIMINADO ok
```

### 7.3 Carga de archivo y recibo de pedido

```
POST /api/upload            -> UPLOAD ok -> /uploads/1780130472279_prueba_upload.txt
GET  /uploads/...           -> STATIC GET -> HTTP 200
GET  /api/pedidos/1/recibo  -> archivo /uploads/recibo_pedido_1_...txt
```

Recibo generado (también registrado automáticamente en la tabla `multimedia`):

```
==========================================
            🍕  PIZZERÍA
         RECIBO DE COMPRA
==========================================
Pedido #:    1
Fecha:       28/5/2026, 1:30:00 p.m.
Cliente:     Ana Torres
Entrega:     domicilio
Estado:      entregado
==========================================
Cant  Producto                  Subtotal
------------------------------------------
1    Pizza Margarita             $149.00
1    Refresco 600ml               $25.00
------------------------------------------
TOTAL:                             $174.00
==========================================
```

### 7.4 ⭐ Prueba del BLOB — listado (sin binario, con bandera y tamaño)

```
id_multimedia tipo nombre_archivo    mime       tiene_blob blob_bytes
------------- ---- --------------    ----       ---------- ----------
            9 mp4  muestra_promo.mp4 video/mp4        True     788493
           10 mp3  muestra_audio.mp3 audio/mpeg       True      28915
           11 txt  demo_nota.txt     text/plain       True         59
           12 png  demo_imagen.png   image/png        True     105931
           13 jpeg demo_imagen.jpg   image/jpeg       True     109517
```

### 7.5 ⭐ Prueba del BLOB — servir el binario desde la base de datos

```
id  9 [mp4]  -> HTTP 200, Content-Type=video/mp4,                 770 KB
id 10 [mp3]  -> HTTP 200, Content-Type=audio/mpeg,                 28 KB
id 11 [txt]  -> HTTP 200, Content-Type=text/plain; charset=utf-8,   0 KB
id 12 [png]  -> HTTP 200, Content-Type=image/png,                 103 KB
id 13 [jpeg] -> HTTP 200, Content-Type=image/jpeg,                107 KB
```

### 7.6 ⭐ Prueba del BLOB — subida que guarda ruta + binario

```
POST /api/multimedia/blob-upload
  id_multimedia  : 14
  tipo           : png
  nombre_archivo : demo_blob_test.png
  ruta           : /uploads/1780131658932_demo_blob_test.png   ← ① ubicación (VARCHAR)
  mime           : image/png
  tiene_blob     : True                                         ← ② binario guardado (BLOB)
  blob_bytes     : 105931
Verificar:  GET /api/multimedia/14/blob -> HTTP 200, image/png, 103 KB
```

✅ Se confirma que cada archivo queda almacenado **simultáneamente** como ruta (VARCHAR)
y como contenido binario (BLOB/BYTEA), y que ambos se pueden visualizar/reproducir.

---

## 8. Cómo ejecutar el proyecto

Requisitos: **Node.js** y **PostgreSQL** con la base `Pizza` creada.

```powershell
# 1) Instalar dependencias
cd pizzeria
npm install

# 2) Crear las tablas y datos de ejemplo (solo la primera vez)
#    Ejecuta db/pizzeria.sql en tu base «Pizza»
node server/run-sql.js db/pizzeria.sql      # (o ejecútalo desde tu cliente SQL)

# 3) Aplicar la migración BLOB
node server/run-sql.js db/02_blob.sql

# 4) (Opcional) Sembrar multimedia de muestra
node server/seed-media.js     # imágenes ficticias de clientes/productos/empleados
node server/seed-av.js        # videos .mp4 y audio .mp3 reales
node server/seed-blob.js      # filas demo con BLOB + ruta (mp4, mp3, png, jpeg, txt)

# 5) Arrancar backend + frontend juntos
npm start
```

Abrir el navegador en `http://localhost:5173`. La sección **«Demo BLOB»** (en el menú
lateral) muestra la doble visualización.

### Estructura de archivos

```
pizzeria/
├── db/
│   ├── pizzeria.sql          # esquema + datos de ejemplo
│   └── 02_blob.sql           # migración BLOB (BYTEA + mime)
├── server/
│   ├── db.js                 # conexión PostgreSQL
│   ├── index.js              # API REST + CRUD + carga + endpoints BLOB
│   ├── run-sql.js            # ejecuta archivos .sql
│   ├── seed-media.js         # genera imágenes ficticias
│   ├── seed-av.js            # descarga audio/video reales
│   ├── seed-blob.js          # siembra filas con BLOB + ruta
│   └── uploads/              # archivos físicos servidos en /uploads
└── src/
    ├── api.js                # cliente fetch de la API
    ├── config.js             # definición de campos de cada tabla
    ├── App.jsx               # orquestación de la interfaz
    └── components/
        ├── Sidebar.jsx  Dashboard.jsx  DataTable.jsx
        ├── RecordForm.jsx    # formulario + carga de archivos
        └── BlobDemo.jsx      # ⭐ doble visualización BLOB vs ruta
```

---

## 9. Conclusiones

- Se implementó un **CRUD completo** sobre 7 tablas relacionadas en PostgreSQL, con
  validaciones, llaves foráneas y una interfaz visual con paginación, búsqueda y exportación.
- Se manejaron **archivos multimedia** reales (imágenes, video, audio, texto).
- Se cumplió el requisito clave de **almacenamiento dual**: cada archivo se guarda como
  **ruta (VARCHAR)** y como **BLOB (BYTEA)**, y la página de demostración prueba que el
  mismo video se ve dos veces y el mismo audio se escucha dos veces.
- **Ruta vs BLOB — comparación:** guardar la *ruta* mantiene la base ligera y es ideal para
  archivos grandes (el archivo vive en disco); guardar el *BLOB* centraliza todo en la base
  (respaldos íntegros, transacciones), a costa de mayor tamaño de la base de datos. Tener
  ambos permite comparar las dos estrategias.

---

*Documento generado para la materia de Bases de Datos — proyecto Pizzería.*
