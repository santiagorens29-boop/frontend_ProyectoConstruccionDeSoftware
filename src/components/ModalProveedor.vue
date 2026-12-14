<script setup lang="ts">
import { vTextoLimpio } from '../directives/textoLimpio'
import { computed, nextTick, ref, watch } from 'vue'
import { filtrarContactoProveedor, type CampoContactoProveedor, importeValido, normalizarProveedor, validarCamposProveedor } from '../utils/validacionesCompras'
import type { Proveedor, NuevoProveedor } from '../types/proveedor'
import type { ProductoProveedor } from '../services/productosService'

interface Props {
  mostrar: boolean
  proveedorAEditar: Proveedor | null
  productos: ProductoProveedor[]
  guardando: boolean
  error: string
  erroresCampos?: Record<string, string>
}
const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'cerrar'): void
  (e: 'limpiar-error', campo: string): void
  (e: 'guardar', proveedor: NuevoProveedor): void
}>()
const formularioVacio = (): NuevoProveedor => ({
  nombre: '', apellido: '', cuit: '', email: '', telefono: '', direccion: '', productos: []
})
const formulario = ref<NuevoProveedor>(formularioVacio())
const preciosCompra = ref<Record<number, number | string | null>>({})
const productosNoDisponibles = computed(() => formulario.value.productos.filter(id => !props.productos.some(p => p.id === id)))
const busquedaProducto = ref('')
const busquedaAsignados = ref('')
const filtroAsignados = computed(() => busquedaAsignados.value.trim().toLowerCase())
const paso = ref<1 | 2>(1)
const camposDatos = ['nombre', 'apellido', 'cuit', 'email', 'telefono', 'direccion']
const erroresLocales = ref<Record<string, string>>({})
const avisoProductos = ref<HTMLElement | null>(null)
const errores = computed(() => ({ ...props.erroresCampos, ...erroresLocales.value }))
function limpiarError(evento: Event) {
  const campo = (evento.target as HTMLElement).dataset.campoError
  if (!campo) return
  delete erroresLocales.value[campo]
  emit('limpiar-error', campo)
}
type CampoOrdenProducto = 'codigo' | 'nombre' | 'rubro'
type TablaProductos = 'asignados' | 'disponibles'
const columnasProductos: { campo: CampoOrdenProducto; etiqueta: string }[] = [
  { campo: 'codigo', etiqueta: 'Código' },
  { campo: 'nombre', etiqueta: 'Producto' },
  { campo: 'rubro', etiqueta: 'Rubro' }
]
const ordenProductos = ref<Record<TablaProductos, { campo: CampoOrdenProducto; ascendente: boolean }>>({
  asignados: { campo: 'nombre', ascendente: true },
  disponibles: { campo: 'nombre', ascendente: true }
})
function ordenarPor(tabla: TablaProductos, campo: CampoOrdenProducto) {
  const orden = ordenProductos.value[tabla]
  orden.ascendente = orden.campo === campo ? !orden.ascendente : true
  orden.campo = campo
}
function ariaOrden(tabla: TablaProductos, campo: CampoOrdenProducto) {
  const orden = ordenProductos.value[tabla]
  return orden.campo !== campo ? 'none' : orden.ascendente ? 'ascending' : 'descending'
}
function ordenarProductos(productos: ProductoProveedor[], tabla: TablaProductos) {
  const orden = ordenProductos.value[tabla]
  return [...productos].sort((a, b) => {
    const comparacion = String(a[orden.campo] ?? '').localeCompare(String(b[orden.campo] ?? ''), 'es-AR', { sensitivity: 'base', numeric: true })
    return orden.ascendente ? comparacion : -comparacion
  })
}

const productosSeleccionados = computed(() => props.productos.filter(p => formulario.value.productos.includes(p.id)))
function coincideProducto(producto: ProductoProveedor, busqueda: string) {
  return [producto.nombre, producto.codigo || 'Sin código', producto.rubro || 'Sin rubro']
    .some(campo => String(campo).toLowerCase().includes(busqueda))
}
const asignadosVisibles = computed(() => ordenarProductos(productosSeleccionados.value.filter(p => coincideProducto(p, filtroAsignados.value)), 'asignados'))
const noDisponiblesVisibles = computed(() => filtroAsignados.value ? [] : productosNoDisponibles.value)
const productosSinElegir = computed(() => ordenarProductos(productosFiltrados.value.filter(p => !formulario.value.productos.includes(p.id)), 'disponibles'))
function precioPendiente(id: number) {
  const precio = preciosCompra.value[id]
  return precio == null || String(precio).trim() === '' || !importeValido(Number(precio))
}

function cambiarSeleccion(id: number, agregar: boolean) {
  if (props.guardando) return
  if (agregar && !formulario.value.productos.includes(id)) {
    preciosCompra.value[id] = ''
    formulario.value.productos.push(id)
  }
  else if (!agregar) formulario.value.productos = formulario.value.productos.filter(productoId => productoId !== id)
  for (const campo of ['productos', 'precio.' + id]) {
    delete erroresLocales.value[campo]
    emit('limpiar-error', campo)
  }
}
const productosFiltrados = computed(() => {
  const busqueda = busquedaProducto.value.toLowerCase().trim()
  return props.productos.filter(p => coincideProducto(p, busqueda))
})

watch(() => [props.mostrar, props.proveedorAEditar] as const, ([mostrar, proveedor]) => {
  if (!mostrar) return
  formulario.value = proveedor ? {
    nombre: proveedor.nombre, apellido: proveedor.apellido, cuit: filtrarContactoProveedor(proveedor.cuit, 'cuit'),
    email: proveedor.email, telefono: proveedor.telefono, direccion: proveedor.direccion,
    productos: [...proveedor.productos]
  } : formularioVacio()
  preciosCompra.value = { ...proveedor?.preciosCompra }
  busquedaProducto.value = ''
  busquedaAsignados.value = ''
  paso.value = 1
  erroresLocales.value = {}
}, { immediate: true })

function cerrarModal() {
  if (!props.guardando) emit('cerrar')
}

function filtrarContacto(evento: Event, tipo: CampoContactoProveedor) {
  if ((evento as InputEvent).isComposing) return
  const campo = evento.target as HTMLInputElement
  const original = campo.value
  const cursor = campo.selectionStart
  campo.value = filtrarContactoProveedor(original, tipo)
  if (cursor !== null && campo.value !== original) {
    const prefijo = filtrarContactoProveedor(original.slice(0, cursor), tipo)
    // Al borrar un separador, dejar el cursor antes de él para poder seguir borrando.
    const retroceso = tipo === 'cuit' && (evento as InputEvent).inputType === 'deleteContentBackward' && prefijo.endsWith('-')
    const posicion = prefijo.length - (retroceso ? 1 : 0)
    campo.setSelectionRange(posicion, posicion)
  }
}

function agregarProductos() {
  if (props.guardando) return
  const validacion = validarCamposProveedor(normalizarProveedor(formulario.value), props.productos.map(p => p.id))
  erroresLocales.value = Object.fromEntries(Object.entries(validacion).filter(([campo]) => camposDatos.includes(campo)))
  if (!Object.keys(erroresLocales.value).length) paso.value = 2
}

watch(() => props.erroresCampos, (nuevosErrores) => {
  if (!props.mostrar || !nuevosErrores) return
  if (camposDatos.some(campo => nuevosErrores[campo])) paso.value = 1
  else if (Object.keys(nuevosErrores).some(campo => campo === 'productos' || campo.startsWith('precio.'))) paso.value = 2
}, { deep: true })

function guardarProveedor() {
  if (props.guardando) return
  const datos = normalizarProveedor(formulario.value)
  erroresLocales.value = validarCamposProveedor(datos, props.productos.map(p => p.id))
  for (const id of datos.productos) {
    if (precioPendiente(id)) {
      erroresLocales.value['precio.' + id] = 'Ingresá un precio de compra válido tiene que ser mayor a 1'
    }
  }
  if (Object.keys(erroresLocales.value).length) {
    if (Object.keys(erroresLocales.value).some(campo => campo.startsWith('precio.'))) busquedaAsignados.value = ''
    paso.value = camposDatos.some(campo => erroresLocales.value[campo]) ? 1 : 2
    if (paso.value === 2 && erroresLocales.value.productos) {
      nextTick(() => avisoProductos.value?.focus())
    }
    return
  }
  datos.preciosCompra = Object.fromEntries(datos.productos.map(id => [id, Number(preciosCompra.value[id])]))
  formulario.value = datos
  emit('guardar', datos)
}
</script>

<template>
  <div v-if="mostrar">
    <div class="modal-backdrop fade show"></div>

    <div
      class="modal fade show d-block"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-proveedor"
    >
      <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-proveedor">
        <form novalidate @input="limpiarError" @change="limpiarError" class="modal-content shadow border-0 overflow-hidden" @submit.prevent="paso === 1 ? agregarProductos() : guardarProveedor()">
          <!-- Cabecera institucional -->
          <div class="modal-header modal-header-custom text-white px-4 py-3">
            <h5 id="titulo-modal-proveedor" class="modal-title fw-bold">
              {{ proveedorAEditar ? 'Editar Proveedor' : 'Nuevo Proveedor' }}
            </h5>
            <button
              type="button"
              class="btn-close btn-close-white"
              aria-label="Cerrar"
              :disabled="guardando" @click="cerrarModal"
            ></button>
          </div>

          <!-- Formulario -->

            <div class="modal-body p-4 bg-white">
              <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
              <p class="text-muted mb-3" aria-live="polite">Paso {{ paso }} de 2</p>
              <h6 class="fw-bold mb-3">{{ paso === 1 ? 'Datos del proveedor' : 'Productos del proveedor' }}</h6>
              <fieldset :disabled="guardando">
              <div v-show="paso === 1" class="row g-3">
                <div v-if="proveedorAEditar" class="col-md-12">
                  <label class="form-label fw-semibold text-dark">ID Proveedor</label>
                  <input
                    type="text"
                    class="form-control bg-light"
                    :value="proveedorAEditar?.proveedor_id"
                    disabled
                  />
                </div>

                <div class="col-md-6">
                  <label class="form-label fw-semibold text-dark">Nombre / Razón Social *</label>
                  <input v-texto-limpio
                    :data-campo-error="'nombre'" :class="{ 'is-invalid': errores['nombre'] }" :aria-invalid="!!errores['nombre']" :aria-describedby="'error-proveedor-nombre'" v-model="formulario.nombre" maxlength="150"
                    type="text"
                    class="form-control custom-input"
                    placeholder="Ej: Loma Negra"
                    required
                  />
                  <p v-if="errores['nombre']" :id="'error-proveedor-nombre'" class="invalid-feedback d-block mb-0" role="alert">{{ errores['nombre'] }}</p>
                </div>

                <div class="col-md-6">
                  <label class="form-label fw-semibold text-dark">Apellido / Denominación *</label>
                  <input v-texto-limpio
                    :data-campo-error="'apellido'" :class="{ 'is-invalid': errores['apellido'] }" :aria-invalid="!!errores['apellido']" :aria-describedby="'error-proveedor-apellido'" v-model="formulario.apellido" maxlength="150"
                    type="text"
                    class="form-control custom-input"
                    placeholder="Ej: S.A."
                    required
                  />
                  <p v-if="errores['apellido']" :id="'error-proveedor-apellido'" class="invalid-feedback d-block mb-0" role="alert">{{ errores['apellido'] }}</p>
                </div>

                <div class="col-md-6">
                  <label class="form-label fw-semibold text-dark">CUIT *</label>
                  <input @input.capture="filtrarContacto($event, 'cuit')"
                    :data-campo-error="'cuit'" :class="{ 'is-invalid': errores['cuit'] }" :aria-invalid="!!errores['cuit']" aria-describedby="error-proveedor-cuit proveedor-cuit-ayuda" v-model="formulario.cuit"
                    type="text"
                    maxlength="13"
                    class="form-control custom-input"
                    placeholder="30-00000000-0"
                    required
                  />
                  <p v-if="errores['cuit']" :id="'error-proveedor-cuit'" class="invalid-feedback d-block mb-0" role="alert">{{ errores['cuit'] }}</p>
                  <small id="proveedor-cuit-ayuda" class="text-muted">Ingrese el CUIT sin guiones.</small>
                </div>

                <div class="col-md-6">
                  <label class="form-label fw-semibold text-dark">Email</label>
                  <input @input.capture="filtrarContacto($event, 'email')"
                    :data-campo-error="'email'" :class="{ 'is-invalid': errores['email'] }" :aria-invalid="!!errores['email']" :aria-describedby="'error-proveedor-email'" v-model="formulario.email" maxlength="150"
                    type="email"
                    class="form-control custom-input"
                    placeholder="contacto@empresa.com"
                  />
                  <p v-if="errores['email']" :id="'error-proveedor-email'" class="invalid-feedback d-block mb-0" role="alert">{{ errores['email'] }}</p>
                </div>

                <div class="col-md-6">
                  <label class="form-label fw-semibold text-dark">Teléfono</label>
                  <input @input.capture="filtrarContacto($event, 'telefono')"
                    :data-campo-error="'telefono'" :class="{ 'is-invalid': errores['telefono'] }" :aria-invalid="!!errores['telefono']" aria-describedby="error-proveedor-telefono proveedor-telefono-ayuda" v-model="formulario.telefono"
                    type="tel"
                    maxlength="14"
                    class="form-control custom-input"
                    placeholder="+541112345678"
                  />
                  <p v-if="errores['telefono']" :id="'error-proveedor-telefono'" class="invalid-feedback d-block mb-0" role="alert">{{ errores['telefono'] }}</p>
                  <small id="proveedor-telefono-ayuda" class="text-muted">Solo números y un signo + opcional al inicio. Máximo 14 caracteres, incluido el +.</small>
                </div>

                <div class="col-md-6">
                  <label class="form-label fw-semibold text-dark">Dirección</label>
                  <input v-texto-limpio
                    :data-campo-error="'direccion'" :class="{ 'is-invalid': errores['direccion'] }" :aria-invalid="!!errores['direccion']" :aria-describedby="'error-proveedor-direccion'" v-model="formulario.direccion" maxlength="200"
                    type="text"
                    class="form-control custom-input"
                    placeholder="Calle 123, Localidad"
                  />
                  <p v-if="errores['direccion']" :id="'error-proveedor-direccion'" class="invalid-feedback d-block mb-0" role="alert">{{ errores['direccion'] }}</p>
                </div>

              </div>
              <div v-show="paso === 2" class="row g-3">
                <div class="col-md-12">
                  <fieldset>
                    <legend class="titulo-productos fs-6 fw-semibold d-flex align-items-center gap-2">
                      Productos suministrados *
                      <span class="ayuda-productos">
                        <button type="button" class="ayuda-productos-boton" aria-label="Ayuda sobre productos suministrados" aria-describedby="tooltip-productos-proveedor">?</button>
                        <span id="tooltip-productos-proveedor" role="tooltip" class="ayuda-productos-tooltip">Busque los productos para asociar al proveedor y seleccione los productos que desee, luego introduzca un Precio de Compra de cada producto seleccionado. Debe de haber al menos 1 producto para poder guardar los cambios</span>
                      </span>
                    </legend>
                    <div v-if="errores.productos" id="error-proveedor-productos" ref="avisoProductos" class="alert alert-warning" role="alert" tabindex="-1">
                      {{ errores.productos }}
                    </div>

                    <p class="small text-muted" role="status">{{ formulario.productos.length }} producto(s) seleccionado(s). Seleccioná al menos uno.</p>
                    <label for="buscar-productos-asignados" class="form-label small">Buscar productos asignados por rubro, código o nombre</label>
                    <input id="buscar-productos-asignados" v-model="busquedaAsignados" v-texto-limpio maxlength="150" type="search" class="form-control mb-2" @keydown.enter.prevent />
                    <div class="table-responsive border rounded mb-4">
                      <table class="table tabla-productos align-middle mb-0">
                        <caption class="caption-top px-3 fw-semibold text-dark">Productos seleccionados</caption>
                        <thead class="table-light">
                          <tr>
                            <th v-for="columna in columnasProductos" :key="columna.campo" scope="col" :aria-sort="ariaOrden('asignados', columna.campo)">
                              <button type="button" class="ordenar-columna" @click="ordenarPor('asignados', columna.campo)" :aria-label="'Ordenar por ' + columna.etiqueta + (ariaOrden('asignados', columna.campo) === 'ascending' ? ' descendente' : ' ascendente')">
                                {{ columna.etiqueta }}
                                <span aria-hidden="true">{{ ariaOrden('asignados', columna.campo) === 'none' ? '↕' : ariaOrden('asignados', columna.campo) === 'ascending' ? '↑' : '↓' }}</span>
                              </button>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <template v-for="(producto, indice) in asignadosVisibles" :key="producto.id">
                          <tr :class="{ 'producto-gris': indice % 2 === 0, 'precio-pendiente': precioPendiente(producto.id) }">
                            <td>{{ producto.codigo || 'Sin código' }}</td><td>{{ producto.nombre }}</td><td><span class="rubro-truncado" :title="String(producto.rubro || 'Sin rubro')">{{ producto.rubro || 'Sin rubro' }}</span></td>
                            </tr>
                          <tr :class="{ 'producto-gris': indice % 2 === 0, 'precio-pendiente': precioPendiente(producto.id) }">
                            <td colspan="3"><div class="acciones-producto"><div class="precio-producto">
                              <label :for="'proveedor-precio-' + producto.id" class="form-label small">Precio de compra ($)</label>
                              <small v-if="precioPendiente(producto.id)" class="d-block mb-1 text-dark">Ingresá un precio de compra válido.</small>
                          <input :id="`proveedor-precio-${producto.id}`" :data-campo-error="'precio.' + producto.id" :class="{ 'is-invalid': errores['precio.' + producto.id] }" :aria-invalid="!!errores['precio.' + producto.id]" :aria-describedby="'error-precio-' + producto.id" v-model="preciosCompra[producto.id]" type="number" min="0" max="9999999999.99" step="0.01" required class="form-control" /><p v-if="errores['precio.' + producto.id]" :id="'error-precio-' + producto.id" class="invalid-feedback d-block mb-0" role="alert">{{ errores['precio.' + producto.id] }}</p>
                            </div>
                            <button type="button" class="btn btn-outline-danger boton-producto" title="Quitar producto" :aria-label="'Quitar ' + producto.nombre" @click="cambiarSeleccion(producto.id, false)">Quitar</button></div></td>
                          </tr>
                          </template>
                          <template v-for="id in noDisponiblesVisibles" :key="id">
                          <tr class="table-warning">
                            <td>—</td><td colspan="2">Producto no disponible en el catálogo actual.</td>
                          </tr><tr class="table-warning">
                            <td colspan="3"><button type="button" class="btn btn-outline-danger boton-producto" title="Quitar producto" :aria-label="'Quitar producto ' + id" @click="cambiarSeleccion(id, false)">Quitar</button></td>
                          </tr>
                          </template>
                          <tr v-if="!formulario.productos.length"><td colspan="3" class="text-muted text-center py-3">Todavía no seleccionaste productos.</td></tr>
                          <tr v-else-if="!asignadosVisibles.length && !noDisponiblesVisibles.length"><td colspan="3" class="text-muted text-center py-3">No se encontraron productos asignados para esa búsqueda.</td></tr>
                        </tbody>
                      </table>
                    </div>
                    <label for="buscar-producto-proveedor" class="form-label small">Buscar productos sin elegir por rubro, código o nombre</label>
                    <input maxlength="150" v-texto-limpio id="buscar-producto-proveedor" v-model="busquedaProducto" type="search" class="form-control mb-2" @keydown.enter.prevent />
                    <div class="table-responsive border rounded">
                      <table class="table tabla-productos align-middle mb-0">
                        <caption class="caption-top px-3 fw-semibold text-dark">Productos sin elegir</caption>
                        <thead class="table-light">
                          <tr>
                            <th v-for="columna in columnasProductos" :key="columna.campo" scope="col" :aria-sort="ariaOrden('disponibles', columna.campo)">
                              <button type="button" class="ordenar-columna" @click="ordenarPor('disponibles', columna.campo)" :aria-label="'Ordenar por ' + columna.etiqueta + (ariaOrden('disponibles', columna.campo) === 'ascending' ? ' descendente' : ' ascendente')">
                                {{ columna.etiqueta }}
                                <span aria-hidden="true">{{ ariaOrden('disponibles', columna.campo) === 'none' ? '↕' : ariaOrden('disponibles', columna.campo) === 'ascending' ? '↑' : '↓' }}</span>
                              </button>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <template v-for="(producto, indice) in productosSinElegir" :key="producto.id">
                          <tr :class="{ 'producto-gris': indice % 2 === 0 }">
                            <td>{{ producto.codigo || 'Sin código' }}</td><td>{{ producto.nombre }}</td><td><span class="rubro-truncado" :title="String(producto.rubro || 'Sin rubro')">{{ producto.rubro || 'Sin rubro' }}</span></td>
                            </tr>
                          <tr :class="{ 'producto-gris': indice % 2 === 0 }">
                            <td colspan="3"><div class="acciones-producto"><button type="button" class="btn btn-coralon boton-producto" title="Agregar producto" :aria-label="'Agregar ' + producto.nombre" @click="cambiarSeleccion(producto.id, true)">Agregar</button></div></td>
                          </tr>
                          </template>
                          <tr v-if="!productosSinElegir.length"><td colspan="3" class="text-muted text-center py-3">
                            {{ !productos.length ? 'No hay productos disponibles en el catálogo.' : productosSeleccionados.length === productos.length ? 'Ya seleccionaste todos los productos disponibles.' : 'No se encontraron productos sin elegir para esa búsqueda.' }}
                          </td></tr>
                        </tbody>
                      </table>
                    </div>
                  </fieldset>
                </div>
              </div>
              </fieldset>
            </div>

            <!-- Footer con botones institucionales -->
            <div class="modal-footer bg-light px-4 py-3 border-top">
              <button
                type="button"
                class="btn btn-secondary px-4"
                :disabled="guardando" @click="cerrarModal"
              >
                Cancelar
              </button>
              <button v-if="paso === 2" type="button" class="btn btn-outline-secondary px-4" :disabled="guardando" @click="paso = 1">
                Volver a datos del proveedor
              </button>
              <button v-if="paso === 1" type="submit" class="btn btn-coralon px-4 fw-semibold" :disabled="guardando">
                Agregar/Editar productos
              </button>
              <button v-else type="submit" class="btn btn-coralon px-4 fw-semibold" :disabled="guardando">
                {{ guardando ? 'Guardando…' : proveedorAEditar ? 'Guardar' : 'Crear Proveedor' }}
              </button>
            </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ordenar-columna {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.ordenar-columna:focus-visible { outline: 2px solid #b33e14; outline-offset: 2px; }

.tabla-productos .producto-gris { --bs-table-bg: #f2f2f2; }
.tabla-productos .precio-pendiente { --bs-table-bg: #fff3cd; }
.acciones-producto { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.5rem; }
.precio-producto { flex: 1 1 120px; min-width: 0; max-width: 240px; }
.boton-producto {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  min-width: 88px;
  min-height: 44px;
  padding: 0.5rem 0.75rem;
  font-size: 0.875rem;
  line-height: 1.5;
}
/* Bootstrap: por debajo de md (768 px). */
@media (max-width: 767.98px) {
  .tabla-productos { table-layout: fixed; width: 100%; }
  .tabla-productos th, .tabla-productos td { padding: 0.5rem 0.375rem; overflow-wrap: anywhere; }
  .tabla-productos th:first-child { width: 25%; }
  .tabla-productos th:nth-child(2) { width: 45%; }
  .tabla-productos th:nth-child(3) { width: 30%; }
  .tabla-productos .rubro-truncado { max-width: 100%; }
}

.rubro-truncado {
  display: block;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tabla-productos {
  --bs-table-bg: #ffffff;
  --bs-table-striped-bg: #f2f2f2;
}
.modal-proveedor {
  width: 90vw;
  max-width: 90vw;
  height: 90vh;
  height: 90dvh;
  min-height: 0;
  margin: 5vh auto;
  margin: 5dvh auto;
}
.modal-proveedor .modal-content { height: 100%; max-height: 100%; }
.titulo-productos { position: relative; min-width: 0; }
.ayuda-productos { display: inline-flex; flex-shrink: 0; }
.ayuda-productos-boton {
  display: inline-flex; align-items: center; justify-content: center;
  width: 1.5rem; height: 1.5rem; padding: 0; border: 2px solid #231f1d;
  border-radius: 50%; background: white; color: #231f1d; font-size: 1rem; font-weight: 800;
  cursor: help;
}
.ayuda-productos-boton:focus-visible { outline: 2px solid #b33e14; outline-offset: 2px; }
.ayuda-productos-tooltip {
  position: absolute; top: 100%; left: 0; z-index: 5;
  width: min(24rem, 100%); box-sizing: border-box; padding: 0.75rem 1rem;
  white-space: normal; overflow-wrap: anywhere; text-align: left;
  box-shadow: 0 4px 12px rgb(0 0 0 / 20%);
  border-radius: 0.375rem; background: #231f1d; color: white;
  font-size: 0.875rem; font-weight: 400; line-height: 1.5;
  visibility: hidden; opacity: 0;
}
.ayuda-productos:hover .ayuda-productos-tooltip,
.ayuda-productos:focus-within .ayuda-productos-tooltip { visibility: visible; opacity: 1; }

/* Bootstrap: por debajo de sm (576 px). */
@media (max-width: 575.98px) {
  .acciones-producto { flex-direction: column; align-items: stretch; }
  .precio-producto { flex: 0 1 auto; width: 100%; max-width: none; }
  .acciones-producto .boton-producto { align-self: flex-start; }
  .titulo-productos { width: 100%; flex-wrap: wrap; }
  .ayuda-productos { display: contents; }
  .ayuda-productos-boton { flex-shrink: 0; }
  .ayuda-productos-tooltip {
    position: static; width: 100%; flex-basis: 100%; display: none;
  }
  .ayuda-productos:hover .ayuda-productos-tooltip,
  .ayuda-productos:focus-within .ayuda-productos-tooltip { display: block; }
}

.modal-body { min-height: 0; overscroll-behavior: contain; }
.modal-header, .modal-footer { flex-shrink: 0; }
@media (max-width: 991.98px) {
  .modal-header, .modal-body, .modal-footer { padding-left: 1rem !important; padding-right: 1rem !important; }
  .modal-footer { padding-bottom: max(1rem, env(safe-area-inset-bottom)) !important; }
  .modal-footer .btn { flex: 1 1 auto; min-height: 44px; }
}

.modal-backdrop {
  opacity: 0.6;
}

.modal-header-custom {
  background-color: #231f1d;
  border-bottom: 3px solid #b33e14;
}

.custom-input:focus {
  border-color: #b33e14;
  box-shadow: 0 0 0 0.25rem rgba(179, 62, 20, 0.2);
}

.btn-coralon {
  background-color: #b33e14;
  border-color: #b33e14;
  color: #ffffff;
  transition: background-color 0.2s, border-color 0.2s;
}

.btn-coralon:hover {
  background-color: #ff7a45;
  border-color: #ff7a45;
  color: #ffffff;
}
</style>
