import api from '../lib/api'
import { obtenerTodasLasPaginas } from './paginacion'
import type { Rubro, RubroAPI, NuevoRubro } from '../types/rubro'

const RUTA_RUBROS = '/scm/rubros/'

/**
 * GET: Obtener todos los rubros del ABM (recorre las páginas del backend)
 */
export async function listarRubros(): Promise<RubroAPI[]> {
  return obtenerTodasLasPaginas<RubroAPI>(RUTA_RUBROS)
}

/**
 * GET: Obtener todos los rubros con el formato que usan Productos y sus selectores
 */
export async function obtenerRubros(): Promise<Rubro[]> {
  const rubros = await listarRubros()
  return rubros.map((r) => ({
    rubro_id: r.id,
    id: r.id,
    nombre: r.nombre,
    descripcion: r.descripcion
  }))
}

/**
 * POST: Crear un rubro
 */
export async function crearRubro(datos: NuevoRubro): Promise<RubroAPI> {
  const respuesta = await api.post<RubroAPI>(RUTA_RUBROS, datos)
  return respuesta.data
}

/**
 * PUT: Modificar un rubro
 */
export async function actualizarRubro(id: number, datos: NuevoRubro): Promise<RubroAPI> {
  const respuesta = await api.put<RubroAPI>(`${RUTA_RUBROS}${id}/`, datos)
  return respuesta.data
}

/**
 * DELETE: Eliminar un rubro
 */
export async function eliminarRubro(id: number): Promise<void> {
  await api.delete(`${RUTA_RUBROS}${id}/`)
}
