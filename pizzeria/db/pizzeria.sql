-- ============================================================
--  BASE DE DATOS: PIZZERIA
--  Motor: PostgreSQL
--  Descripción: Esquema completo con tablas, llaves primarias,
--               llaves foráneas, restricciones y datos de ejemplo.
-- ============================================================

-- (Opcional) Crear la base de datos. Ejecuta esta línea conectado a
-- la base "postgres" y luego conéctate a "pizzeria" para correr el resto.
--   CREATE DATABASE pizzeria;
--   \c pizzeria

-- ------------------------------------------------------------
--  Limpieza previa (para poder re-ejecutar el script sin error)
--  El orden importa: primero las tablas "hijas" (con FK).
-- ------------------------------------------------------------
DROP TABLE IF EXISTS multimedia      CASCADE;
DROP TABLE IF EXISTS resenas         CASCADE;
DROP TABLE IF EXISTS detalle_pedido  CASCADE;
DROP TABLE IF EXISTS pedidos         CASCADE;
DROP TABLE IF EXISTS empleados       CASCADE;
DROP TABLE IF EXISTS productos       CASCADE;
DROP TABLE IF EXISTS clientes        CASCADE;

-- ============================================================
--  1. CLIENTES
-- ============================================================
CREATE TABLE clientes (
    id_cliente   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre       VARCHAR(100) NOT NULL,
    telefono     VARCHAR(20),
    correo       VARCHAR(120) UNIQUE,
    foto_perfil  VARCHAR(255)              -- ruta a archivo .png
);

-- ============================================================
--  2. PRODUCTOS
-- ============================================================
CREATE TABLE productos (
    id_producto  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre       VARCHAR(100)  NOT NULL,
    descripcion  TEXT,
    precio       DECIMAL(10,2) NOT NULL CHECK (precio >= 0),
    categoria    VARCHAR(50),
    imagen       VARCHAR(255),             -- ruta a archivo .png
    video_promo  VARCHAR(255)              -- ruta a archivo .mp4
);

-- ============================================================
--  5. EMPLEADOS
-- ============================================================
CREATE TABLE empleados (
    id_empleado         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre              VARCHAR(100) NOT NULL,
    puesto              VARCHAR(60),
    telefono            VARCHAR(20),
    foto                VARCHAR(255),      -- ruta a archivo .png
    capacitacion_video  VARCHAR(255)       -- ruta a archivo .mp4
);

-- ============================================================
--  3. PEDIDOS   (FK -> clientes)
-- ============================================================
CREATE TABLE pedidos (
    id_pedido     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cliente    INTEGER NOT NULL,
    fecha         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total         DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
    estado        VARCHAR(30)  NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente','en_preparacion','en_camino','entregado','cancelado')),
    tipo_entrega  VARCHAR(20)  NOT NULL DEFAULT 'domicilio'
                  CHECK (tipo_entrega IN ('domicilio','recoger','local')),
    CONSTRAINT fk_pedidos_cliente
        FOREIGN KEY (id_cliente) REFERENCES clientes (id_cliente)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- ============================================================
--  4. DETALLE_PEDIDO   (FK -> pedidos, FK -> productos)
-- ============================================================
CREATE TABLE detalle_pedido (
    id_detalle   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_pedido    INTEGER NOT NULL,
    id_producto  INTEGER NOT NULL,
    cantidad     INTEGER NOT NULL CHECK (cantidad > 0),
    subtotal     DECIMAL(10,2) NOT NULL CHECK (subtotal >= 0),
    CONSTRAINT fk_detalle_pedido
        FOREIGN KEY (id_pedido) REFERENCES pedidos (id_pedido)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_detalle_producto
        FOREIGN KEY (id_producto) REFERENCES productos (id_producto)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- ============================================================
--  6. RESEÑAS   (FK -> clientes, FK -> productos)
-- ============================================================
CREATE TABLE resenas (
    id_resena     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cliente    INTEGER NOT NULL,
    id_producto   INTEGER NOT NULL,
    calificacion  INTEGER NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
    comentario    TEXT,
    audio_resena  VARCHAR(255),            -- ruta a archivo .mp3
    CONSTRAINT fk_resena_cliente
        FOREIGN KEY (id_cliente) REFERENCES clientes (id_cliente)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_resena_producto
        FOREIGN KEY (id_producto) REFERENCES productos (id_producto)
        ON UPDATE CASCADE ON DELETE CASCADE
);

-- ============================================================
--  7. MULTIMEDIA
--  Catálogo central de archivos. id_referencia es una referencia
--  "lógica" (no FK fija) porque puede apuntar a distintas tablas
--  según el tipo de archivo.
-- ============================================================
CREATE TABLE multimedia (
    id_multimedia  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo           VARCHAR(10) NOT NULL CHECK (tipo IN ('mp4','mp3','png','txt')),
    nombre_archivo VARCHAR(150) NOT NULL,
    ruta           VARCHAR(255) NOT NULL,
    descripcion    VARCHAR(255),
    fecha_subida   DATE NOT NULL DEFAULT CURRENT_DATE,
    id_referencia  INTEGER                  -- id de la fila relacionada (cliente/producto/empleado/reseña)
);

-- Índices útiles para consultas frecuentes
CREATE INDEX idx_pedidos_cliente    ON pedidos (id_cliente);
CREATE INDEX idx_detalle_pedido     ON detalle_pedido (id_pedido);
CREATE INDEX idx_detalle_producto   ON detalle_pedido (id_producto);
CREATE INDEX idx_resenas_producto   ON resenas (id_producto);
CREATE INDEX idx_multimedia_tipo    ON multimedia (tipo);

-- ============================================================
--  DATOS DE EJEMPLO
-- ============================================================

-- Clientes
INSERT INTO clientes (nombre, telefono, correo, foto_perfil) VALUES
('Ana Torres',      '5512345678', 'ana.torres@mail.com',   'clientes/ana.png'),
('Luis Hernández',  '5523456789', 'luis.h@mail.com',       'clientes/luis.png'),
('María Gómez',     '5534567890', 'maria.gomez@mail.com',  'clientes/maria.png'),
('Carlos Ruiz',     '5545678901', 'carlos.ruiz@mail.com',  'clientes/carlos.png');

-- Productos
INSERT INTO productos (nombre, descripcion, precio, categoria, imagen, video_promo) VALUES
('Pizza Margarita',  'Salsa de tomate, mozzarella fresca y albahaca.', 149.00, 'Pizza',   'productos/margarita.png', 'productos/margarita.mp4'),
('Pizza Pepperoni',  'Doble pepperoni y queso mozzarella.',            169.00, 'Pizza',   'productos/pepperoni.png', 'productos/pepperoni.mp4'),
('Pizza Hawaiana',   'Jamón, piña y queso.',                           159.00, 'Pizza',   'productos/hawaiana.png',  NULL),
('Refresco 600ml',   'Bebida gaseosa fría.',                            25.00, 'Bebida',  'productos/refresco.png',  NULL),
('Pan de ajo',       'Pan horneado con mantequilla de ajo.',            45.00, 'Entrada', 'productos/panajo.png',    NULL);

-- Empleados
INSERT INTO empleados (nombre, puesto, telefono, foto, capacitacion_video) VALUES
('Pedro Sánchez',  'Pizzero',    '5550001111', 'empleados/pedro.png',  'empleados/cap_pizzero.mp4'),
('Laura Méndez',   'Cajera',     '5550002222', 'empleados/laura.png',  'empleados/cap_caja.mp4'),
('Jorge Ramírez',  'Repartidor', '5550003333', 'empleados/jorge.png',  NULL);

-- Pedidos
INSERT INTO pedidos (id_cliente, fecha, total, estado, tipo_entrega) VALUES
(1, '2026-05-28 13:30:00', 174.00, 'entregado',      'domicilio'),
(2, '2026-05-29 19:15:00', 338.00, 'en_camino',      'domicilio'),
(3, '2026-05-30 12:00:00', 159.00, 'en_preparacion', 'recoger');

-- Detalle de pedidos
-- Pedido 1: 1 Margarita + 1 Refresco = 149 + 25 = 174
INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, subtotal) VALUES
(1, 1, 1, 149.00),
(1, 4, 1,  25.00),
-- Pedido 2: 2 Pepperoni = 338
(2, 2, 2, 338.00),
-- Pedido 3: 1 Hawaiana = 159
(3, 3, 1, 159.00);

-- Reseñas
INSERT INTO resenas (id_cliente, id_producto, calificacion, comentario, audio_resena) VALUES
(1, 1, 5, 'Excelente pizza, llegó caliente.',     'resenas/ana_margarita.mp3'),
(2, 2, 4, 'Muy buena pero un poco grasosa.',      'resenas/luis_pepperoni.mp3'),
(3, 3, 3, 'Estaba bien, esperaba más piña.',      NULL);

-- Multimedia (catálogo central)
INSERT INTO multimedia (tipo, nombre_archivo, ruta, descripcion, id_referencia) VALUES
('png', 'ana.png',             'clientes/ana.png',            'Foto de perfil del cliente Ana',          1),
('png', 'margarita.png',       'productos/margarita.png',     'Imagen del producto Pizza Margarita',     1),
('mp4', 'margarita.mp4',       'productos/margarita.mp4',     'Video promocional Pizza Margarita',       1),
('png', 'pedro.png',           'empleados/pedro.png',         'Foto del empleado Pedro',                 1),
('mp4', 'cap_pizzero.mp4',     'empleados/cap_pizzero.mp4',   'Video de capacitación de pizzero',        1),
('mp3', 'ana_margarita.mp3',   'resenas/ana_margarita.mp3',   'Reseña de voz de Ana sobre Margarita',    1),
('txt', 'recibo_pedido_1.txt', 'logs/recibo_pedido_1.txt',    'Recibo exportado del pedido 1',           1);

-- ============================================================
--  FIN DEL SCRIPT
-- ============================================================
