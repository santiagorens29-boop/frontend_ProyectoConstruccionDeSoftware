import api from '../lib/api'
import { obtenerTodasLasPaginas } from './paginacion'
import type {
  Producto,
  NuevoProducto,
  MovimientoInventario
} from '../types/producto'

const RUTA_PRODUCTOS = '/scm/productos/'

// Tipo auxiliar requerido por OrdenesDeCompras y ProveedoresView
export interface ProductoProveedor {
  id: number
  nombre: string
  codigo?: string
  precio?: number
  rubro?: number | string
}

function mapearProductoDesdeBackend(item: any): Producto {
  const id = item.id ?? item.producto_id
  const rubroId = item.rubro ?? item.rubro_id ?? 0

  return {
    id,
    producto_id: id,
    codigo: item.codigo || `ART-${id}`,
    nombre: item.nombre || '',
    descripcion: item.descripcion || '',
    rubro: rubroId,
    rubro_id: rubroId,
    rubro_nombre: item.rubro_nombre,
    stock_actual: item.stock_actual ?? item.stockactual ?? 0,
    stockactual: item.stock_actual ?? item.stockactual ?? 0,
    stock_minimo: item.stock_minimo ?? item.stockminreposicion ?? 0,
    stockminreposicion: item.stock_minimo ?? item.stockminreposicion ?? 0,
    necesita_reposicion: item.necesita_reposicion,
    activo: item.activo !== false
  }
}

// El back pagina de a 20: se recorren todas las páginas para no cortar el catálogo.
export async function obtenerProductos(): Promise<Producto[]> {
  const items = await obtenerTodasLasPaginas<any>(RUTA_PRODUCTOS)
  return items.map(mapearProductoDesdeBackend)
}

export async function crearProducto(datos: NuevoProducto & { codigo?: string }): Promise<Producto> {
  // El código (ART-0001, ART-0002...) lo asigna el back: es el único que puede
  // garantizar que no se repita cuando dos personas dan de alta a la vez.
  const payload = {
    ...(datos.codigo ? { codigo: datos.codigo } : {}),
    nombre: datos.nombre,
    descripcion: datos.descripcion,
    rubro: datos.rubro_id,
    stock_minimo: datos.stockminreposicion
  }

  const respuesta = await api.post(RUTA_PRODUCTOS, payload)
  return mapearProductoDesdeBackend(respuesta.data)
}

export async function actualizarProducto(id: number, datos: Partial<Producto>): Promise<Producto> {
  const payload: any = {}
  if (datos.codigo !== undefined) payload.codigo = datos.codigo
  if (datos.nombre !== undefined) payload.nombre = datos.nombre
  if (datos.descripcion !== undefined) payload.descripcion = datos.descripcion
  if (datos.rubro_id !== undefined) payload.rubro = datos.rubro_id
  if (datos.stockminreposicion !== undefined) payload.stock_minimo = datos.stockminreposicion

  const respuesta = await api.patch(`${RUTA_PRODUCTOS}${id}/`, payload)
  return mapearProductoDesdeBackend(respuesta.data)
}

// Baja lógica: el back marca activo=false. Si la rechaza (ej. 409 por stock
// disponible) el error sube tal cual para mostrar el motivo real.
export async function inactivarProducto(id: number): Promise<void> {
  await api.delete(`${RUTA_PRODUCTOS}${id}/`)
}

export async function obtenerMovimientosPorProducto(productoId: number): Promise<MovimientoInventario[]> {
  const items = await obtenerTodasLasPaginas<any>(
    `/scm/movimientos-inventario/?producto=${productoId}`
  )

  return items.map((m: any) => ({
    movimientoinventario_id: m.id ?? m.movimientoinventario_id,
    producto_id: m.producto ?? m.producto_id,
    usuario_id: m.usuario ?? m.usuario_id ?? 1,
    tipo: m.tipo,
    cantidad: m.cantidad,
    fecha: m.fecha ? new Date(m.fecha).toLocaleString('es-AR') : '',
    observacion: m.observacion || ''
  }))
}

// Función auxiliar exportada para las vistas de compras y proveedores
export async function obtenerProductosProveedor(): Promise<ProductoProveedor[]> {
  const productos = await obtenerProductos()
  return productos.map(p => ({
    id: p.id ?? p.producto_id,
    nombre: p.nombre,
    codigo: p.codigo,
    rubro: p.rubro_nombre ?? p.rubro_id
  }))
}
