-- ============================================================
--  MIGRACIÓN 02 — Almacenamiento BLOB en la tabla MULTIMEDIA
--  Motor: PostgreSQL
--
--  Objetivo: que cada archivo multimedia se pueda almacenar de
--  DOS formas a la vez:
--    1) VARCHAR  -> la ubicación/ruta del archivo (.mp4/.mp3/.txt/.png/.jpeg)
--    2) BYTEA    -> el contenido binario (BLOB) dentro de la base de datos
--
--  Así el mismo video/audio se puede mostrar dos veces:
--  una vez leído desde la RUTA y otra vez leído desde el BLOB.
-- ============================================================

-- Contenido binario (BLOB) y su tipo MIME para poder servirlo
ALTER TABLE multimedia ADD COLUMN IF NOT EXISTS contenido BYTEA;
ALTER TABLE multimedia ADD COLUMN IF NOT EXISTS mime VARCHAR(100);

-- Ampliar los tipos de archivo permitidos (se agregan jpeg/jpg/wav/webm)
ALTER TABLE multimedia DROP CONSTRAINT IF EXISTS multimedia_tipo_check;
ALTER TABLE multimedia ADD CONSTRAINT multimedia_tipo_check
    CHECK (tipo IN ('mp4', 'mp3', 'txt', 'png', 'jpeg', 'jpg', 'wav', 'webm'));

-- Comentarios de documentación (visibles en \d+ multimedia)
COMMENT ON COLUMN multimedia.ruta IS 'Ubicación/URL del archivo (VARCHAR)';
COMMENT ON COLUMN multimedia.contenido IS 'Contenido binario del archivo (BLOB / BYTEA)';
COMMENT ON COLUMN multimedia.mime IS 'Tipo MIME para servir el BLOB (p.ej. video/mp4)';
