// Definición de cada recurso (tabla): cómo se lista y cómo se edita.
// Tipos de campo soportados en el formulario:
//   text | textarea | number | email | select | datetime | date | fk

export const RESOURCES = {
  clientes: {
    label: 'Clientes',
    icon: '🧑',
    pk: 'id_cliente',
    subtitle: 'Personas que realizan pedidos',
    fields: [
      { name: 'nombre', label: 'Nombre', type: 'text', required: true },
      { name: 'telefono', label: 'Teléfono', type: 'text' },
      { name: 'correo', label: 'Correo', type: 'email' },
      { name: 'foto_perfil', label: 'Foto de perfil', type: 'file', media: 'image', accept: 'image/*' },
    ],
  },
  productos: {
    label: 'Productos',
    icon: '🍕',
    pk: 'id_producto',
    subtitle: 'Menú de la pizzería',
    fields: [
      { name: 'nombre', label: 'Nombre', type: 'text', required: true },
      { name: 'descripcion', label: 'Descripción', type: 'textarea' },
      { name: 'precio', label: 'Precio', type: 'number', step: '0.01', required: true },
      { name: 'categoria', label: 'Categoría', type: 'text', placeholder: 'Pizza, Bebida...' },
      { name: 'imagen', label: 'Imagen', type: 'file', media: 'image', accept: 'image/*' },
      { name: 'video_promo', label: 'Video promo', type: 'file', media: 'video', accept: 'video/*' },
    ],
  },
  empleados: {
    label: 'Empleados',
    icon: '👨‍🍳',
    pk: 'id_empleado',
    subtitle: 'Personal de la pizzería',
    fields: [
      { name: 'nombre', label: 'Nombre', type: 'text', required: true },
      { name: 'puesto', label: 'Puesto', type: 'text', placeholder: 'Pizzero, Cajera...' },
      { name: 'telefono', label: 'Teléfono', type: 'text' },
      { name: 'foto', label: 'Foto', type: 'file', media: 'image', accept: 'image/*' },
      { name: 'capacitacion_video', label: 'Video capacitación', type: 'file', media: 'video', accept: 'video/*' },
    ],
  },
  pedidos: {
    label: 'Pedidos',
    icon: '🧾',
    pk: 'id_pedido',
    subtitle: 'Órdenes de los clientes',
    fields: [
      { name: 'id_cliente', label: 'Cliente', type: 'fk', ref: 'clientes', refLabel: 'nombre', required: true },
      { name: 'fecha', label: 'Fecha', type: 'datetime' },
      { name: 'total', label: 'Total', type: 'number', step: '0.01' },
      {
        name: 'estado', label: 'Estado', type: 'select',
        options: ['pendiente', 'en_preparacion', 'en_camino', 'entregado', 'cancelado'],
      },
      {
        name: 'tipo_entrega', label: 'Tipo de entrega', type: 'select',
        options: ['domicilio', 'recoger', 'local'],
      },
    ],
  },
  detalle_pedido: {
    label: 'Detalle de pedidos',
    icon: '📦',
    pk: 'id_detalle',
    subtitle: 'Productos dentro de cada pedido',
    fields: [
      { name: 'id_pedido', label: 'Pedido', type: 'fk', ref: 'pedidos', refLabel: 'id_pedido', required: true },
      { name: 'id_producto', label: 'Producto', type: 'fk', ref: 'productos', refLabel: 'nombre', required: true },
      { name: 'cantidad', label: 'Cantidad', type: 'number', required: true },
      { name: 'subtotal', label: 'Subtotal', type: 'number', step: '0.01', required: true },
    ],
  },
  resenas: {
    label: 'Reseñas',
    icon: '⭐',
    pk: 'id_resena',
    subtitle: 'Opiniones de los clientes',
    fields: [
      { name: 'id_cliente', label: 'Cliente', type: 'fk', ref: 'clientes', refLabel: 'nombre', required: true },
      { name: 'id_producto', label: 'Producto', type: 'fk', ref: 'productos', refLabel: 'nombre', required: true },
      {
        name: 'calificacion', label: 'Calificación (1-5)', type: 'select',
        options: ['1', '2', '3', '4', '5'], required: true,
      },
      { name: 'comentario', label: 'Comentario', type: 'textarea' },
      { name: 'audio_resena', label: 'Audio reseña', type: 'file', media: 'audio', accept: 'audio/*' },
    ],
  },
  multimedia: {
    label: 'Multimedia',
    icon: '🎬',
    pk: 'id_multimedia',
    subtitle: 'Catálogo central de archivos',
    fields: [
      { name: 'tipo', label: 'Tipo', type: 'select', options: ['mp4', 'mp3', 'png', 'txt'], required: true },
      { name: 'nombre_archivo', label: 'Nombre del archivo', type: 'text', required: true },
      { name: 'ruta', label: 'Archivo (ruta)', type: 'file', media: 'file' },
      { name: 'descripcion', label: 'Descripción', type: 'text' },
      { name: 'fecha_subida', label: 'Fecha de subida', type: 'date' },
      { name: 'id_referencia', label: 'ID de referencia', type: 'number' },
    ],
  },
}

export const RESOURCE_ORDER = [
  'clientes',
  'productos',
  'empleados',
  'pedidos',
  'detalle_pedido',
  'resenas',
  'multimedia',
]
