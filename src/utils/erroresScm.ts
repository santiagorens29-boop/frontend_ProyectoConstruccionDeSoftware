import axios from 'axios'

// Lector único de errores para las pantallas de SCM (Productos, Rubros y
// Cargar Stock). Muestra siempre lo que respondió el back, con el nombre del
// campo que falló, y distingue los problemas de conexión de los del servidor.
// Nunca devuelve un texto vacío ni "[object Object]".

export interface ErrorScm {
  /** Texto completo para mostrar (popup o banner). */
  mensaje: string
  /** Mensajes por campo del formulario, para mostrar debajo de cada input. */
  campos: Record<string, string>
}

// Nombres legibles de los campos que devuelve el back. Incluye los de Compras
// porque Cargar Stock crea órdenes de compra.
const ETIQUETAS: Record<string, string> = {
  nombre: 'Nombre',
  descripcion: 'Descripción',
  codigo: 'Código',
  precio: 'Precio',
  rubro: 'Rubro',
  stock_minimo: 'Stock mínimo',
  producto: 'Producto',
  producto_id: 'Producto',
  tipo: 'Tipo de movimiento',
  cantidad: 'Cantidad',
  observacion: 'Observación',
  proveedor: 'Proveedor',
  fecha: 'Fecha',
  total: 'Total',
  estado: 'Estado',
  detalles: 'Renglones',
  precio_unitario: 'Precio unitario'
}

const CAMPOS_GENERALES = new Set(['detail', 'non_field_errors'])

interface Encontrado {
  campo: string
  texto: string
  etiqueta: string
}

function etiquetaDe(campo: string): string {
  return ETIQUETAS[campo] ?? campo.replace(/_/g, ' ').replace(/^./, (l) => l.toUpperCase())
}

// Recorre la respuesta del back (strings, listas y objetos anidados, como los
// renglones de una orden de compra) y junta cada mensaje con su campo.
function recorrer(valor: unknown, campo: string, prefijo: string, salida: Encontrado[]) {
  if (valor == null) return
  if (Array.isArray(valor)) {
    valor.forEach((item, indice) => {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        recorrer(item, campo, `${prefijo}Renglón ${indice + 1} · `, salida)
      } else {
        recorrer(item, campo, prefijo, salida)
      }
    })
    return
  }
  if (typeof valor === 'object') {
    Object.entries(valor as Record<string, unknown>).forEach(([clave, item]) => {
      recorrer(item, CAMPOS_GENERALES.has(clave) ? campo : clave, prefijo, salida)
    })
    return
  }
  const texto = String(valor).trim()
  if (!texto) return
  const etiqueta = campo && !CAMPOS_GENERALES.has(campo) ? etiquetaDe(campo) : ''
  salida.push({ campo, texto, etiqueta: prefijo + etiqueta })
}

// Agrega el nombre del campo solo si el mensaje no lo dice ya
// ("El rubro elegido no existe." no necesita "Rubro: ").
function conEtiqueta({ texto, etiqueta }: Encontrado): string {
  if (!etiqueta) return texto
  const [renglon, nombre] = etiqueta.includes(' · ') ? etiqueta.split(' · ') : ['', etiqueta]
  const yaLoNombra = nombre && texto.toLowerCase().includes(nombre.toLowerCase())
  const partes = [renglon, yaLoNombra ? '' : nombre].filter(Boolean).join(' · ')
  return partes ? `${partes}: ${texto}` : texto
}

function sinDetalle(status: number): string {
  if (status === 502 || status === 503 || status === 504) {
    return `El servidor no está disponible en este momento (error ${status}). Intentá de nuevo en unos minutos.`
  }
  if (status >= 500) {
    return `Error interno del servidor (${status}). Avisá a sistemas.`
  }
  return `El servidor rechazó la operación (error ${status}) sin indicar el motivo.`
}

/**
 * Lee un error de la API.
 * @param camposFormulario relaciona el campo del back con el del formulario
 *   (ej. { stock_minimo: 'stockminreposicion' }) para mostrarlo debajo del input.
 */
export function leerErrorScm(error: unknown, camposFormulario: Record<string, string> = {}): ErrorScm {
  const campos: Record<string, string> = {}

  if (!axios.isAxiosError(error)) {
    const mensaje = error instanceof Error && error.message ? error.message : String(error)
    return { mensaje: `Error inesperado en la pantalla: ${mensaje}`, campos }
  }

  if (!error.response) {
    const mensaje =
      error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT'
        ? 'El servidor tardó demasiado en responder. Intentá de nuevo.'
        : 'No se pudo conectar con el servidor. Revisá tu conexión a internet o que el servidor esté funcionando.'
    return { mensaje, campos }
  }

  const { status, data } = error.response
  const encontrados: Encontrado[] = []
  if (data && typeof data === 'object') recorrer(data, '', '', encontrados)

  if (encontrados.length === 0) {
    return { mensaje: sinDetalle(status), campos }
  }

  for (const item of encontrados) {
    const destino = camposFormulario[item.campo]
    if (destino && !item.etiqueta.includes(' · ')) {
      campos[destino] = [campos[destino], item.texto].filter(Boolean).join(' ')
    }
  }
  return { mensaje: encontrados.map(conEtiqueta).join(' '), campos }
}

/** Solo el texto del error, para popups y banners. */
export function mensajeErrorScm(error: unknown): string {
  return leerErrorScm(error).mensaje
}
