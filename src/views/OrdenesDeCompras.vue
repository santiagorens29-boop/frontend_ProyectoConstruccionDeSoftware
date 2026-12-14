<script setup lang="ts">
import { vTextoLimpio } from '../directives/textoLimpio'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ModalConfirmacion from '../components/ModalConfirmacion.vue'
import ModalNuevaOrdenCompra from '../components/ModalNuevaOrdenCompra.vue'
import ModalVerOrdenesCompra from '../components/ModalVerOrdenesCompra.vue'
import { normalizarBusqueda } from '../utils/busqueda'
import { mensajeErrorApi, erroresFormularioApi } from '../utils/erroresApi'
import type { ProductoProveedor } from '../services/productosService'
import { obtenerCatalogoProductosProveedor } from '../services/proveedoresService'
import { editarOrdenCompra, actualizarEstadoCompra, claseEstadoCompra, buscarEstadoCompra, estadosCompra, normalizarEstadoCompra, crearOrdenCompra, obtenerProveedores, etiquetaEstadoCompra, obtenerEstadosCompra, sincronizarComprasFacturadas, obtenerOrdenesCompra, presentarDetalles, presentarOrden, transicionPermitida, type OrdenCompraAPI } from '../services/comprasService'
import type { Proveedor } from '../types/proveedor'
import type { EstadoCompra, FacturaCompra, NuevaOrdenCompra } from '../types/compra'

const ordenesAPI = ref<OrdenCompraAPI[]>([])
const proveedores = ref<Proveedor[]>([])
const productos = ref<ProductoProveedor[]>([])
const estados = ref<EstadoCompra[]>([])
const facturas = ref<FacturaCompra[]>([])
const cargando = ref(false)
const guardando = ref(false)
const guardandoEstado = ref(false)
const cargandoFacturas = ref(false)
const catalogosListos = ref(false)
const errorConsulta = ref('')
const errorGuardado = ref('')
const erroresCampos = ref<Record<string, string>>({})
const errorEstado = ref('')
const errorFacturas = ref('')
const mensaje = ref('')
const mostrarNuevaOrden = ref(false)
const ordenAEditar = ref<OrdenCompraAPI | null>(null)
const mostrarConsultaOrdenes = ref(false)
const ordenConsultaId = ref<number | null>(null)
const filtroBusqueda = ref('')
const filtroEstado = ref('')
const editandoEstadoId = ref<number | null>(null)
const estadoSeleccionado = ref('')
function opcionesEstado(actual: string) {
  return estadosCompra.filter(estado => transicionPermitida(actual, estado))
}
function editarEstado(id: number) {
  if (accionesBloqueadas.value) return
  const orden = cabeceras.value.find(item => item.ordencompra_id === id)
  if (!orden || !opcionesEstado(orden.estado).length) return
  editandoEstadoId.value = id
  estadoSeleccionado.value = ''
  errorEstado.value = ''
}
function cancelarEdicionEstado() {
  editandoEstadoId.value = null
  estadoSeleccionado.value = ''
}
function cerrarEstadoAlClickExterior(evento: PointerEvent) {
  if (editandoEstadoId.value === null || mensajeConfirmacion.value || guardandoEstado.value) return
  if (evento.target instanceof Element && evento.target.closest('.estado-dropdown')) return
  cancelarEdicionEstado()
}
async function guardarEstadoDesdeLista(id: number) {
  const nuevo = estadoSeleccionado.value
  if (editandoEstadoId.value !== id || !nuevo) return
  if (await cambiarEstado(id, nuevo, false)) cancelarEdicionEstado()
}
type CampoOrden = 'numero' | 'proveedor' | 'fecha'
const campoOrden = ref<CampoOrden>('numero')
const sentidoOrden = ref<'asc' | 'desc'>('desc')
function ordenarPor(campo: CampoOrden) {
  sentidoOrden.value = campoOrden.value === campo && sentidoOrden.value === 'asc' ? 'desc' : 'asc'
  campoOrden.value = campo
}
const indicadorOrden = (campo: CampoOrden) => campoOrden.value === campo ? (sentidoOrden.value === 'asc' ? '↑' : '↓') : '↕'
const ariaOrden = (campo: CampoOrden) => campoOrden.value !== campo ? 'none' : sentidoOrden.value === 'asc' ? 'ascending' : 'descending'
const etiquetaOrden = (campo: CampoOrden, nombre: string) => `Ordenar por ${nombre} ${campoOrden.value === campo && sentidoOrden.value === 'asc' ? 'descendente' : 'ascendente'}`
const mensajeConfirmacion = ref('')
let resolverConfirmacion: ((confirmado: boolean) => void) | null = null
const accionesBloqueadas = computed(() => cargando.value || guardando.value || guardandoEstado.value || cargandoFacturas.value || !!mensajeConfirmacion.value)
const cabeceras = computed(() => ordenesAPI.value.map(o => presentarOrden(o, estados.value)))
const detalles = computed(() => ordenesAPI.value.flatMap(presentarDetalles))
const nombreProveedor = (id: number) => {
  const proveedor = proveedores.value.find(p => p.proveedor_id === id)
  return proveedor ? `${proveedor.nombre} ${proveedor.apellido}` : `Proveedor #${id}`
}
const cuitProveedor = (id: number) => proveedores.value.find(proveedor => proveedor.proveedor_id === id)?.cuit || 'Sin CUIT'
const nombreProducto = (id: number) => productos.value.find(p => p.id === id)?.nombre ?? `Producto #${id}`
const moneda = (valor: number) => valor.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })
const fechaVisible = (valor: string) => new Date(valor).toLocaleDateString('es-AR')
const ordenesFiltradas = computed(() => cabeceras.value.filter(o =>
  (!filtroEstado.value || o.estado === filtroEstado.value) &&
  normalizarBusqueda(`${o.ordencompra_id} ${nombreProveedor(o.proveedor_id)} ${fechaVisible(o.fecha)}`).includes(normalizarBusqueda(filtroBusqueda.value))
).sort((a, b) => {
  const diferenciaNumero = a.ordencompra_id - b.ordencompra_id
  let comparacion: number
  if (campoOrden.value === 'numero') comparacion = diferenciaNumero
  else if (campoOrden.value === 'proveedor') {
    comparacion = nombreProveedor(a.proveedor_id).localeCompare(nombreProveedor(b.proveedor_id), 'es-AR', { sensitivity: 'base', numeric: true })
  } else {
    const fechaA = Date.parse(a.fecha)
    const fechaB = Date.parse(b.fecha)
    // Las fechas inválidas quedan al final, en ambos sentidos.
    if (Number.isNaN(fechaA) || Number.isNaN(fechaB)) {
      return Number(Number.isNaN(fechaA)) - Number(Number.isNaN(fechaB)) || diferenciaNumero
    }
    comparacion = fechaA - fechaB
  }
  return (comparacion || diferenciaNumero) * (sentidoOrden.value === 'asc' ? 1 : -1)
}))

const filasPorPagina = 20
const limiteFilas = ref(filasPorPagina)
const ordenesVisibles = computed(() => ordenesFiltradas.value.slice(0, limiteFilas.value))
const hayMasOrdenes = computed(() => limiteFilas.value < ordenesFiltradas.value.length)
function cargarMas() {
  limiteFilas.value += filasPorPagina
}
watch([filtroBusqueda, filtroEstado, campoOrden, sentidoOrden], () => {
  limiteFilas.value = filasPorPagina
})

async function cargar() {
  if (cargando.value) return
  cargando.value = true
  errorConsulta.value = ''
  try {
    const [ordenes, catalogoProveedores, catalogoProductos, catalogoEstados] = await Promise.all([
      obtenerOrdenesCompra(), obtenerProveedores(), obtenerCatalogoProductosProveedor(), obtenerEstadosCompra()
    ])
    ordenesAPI.value = ordenes
    proveedores.value = catalogoProveedores
    productos.value = catalogoProductos
    estados.value = catalogoEstados
    limiteFilas.value = filasPorPagina
    catalogosListos.value = true
    await cargarFacturas()
  } catch (error) {
    errorConsulta.value = (error instanceof Error && !('isAxiosError' in error) ? error.message : mensajeErrorApi(error))
  } finally { cargando.value = false }
}

async function abrirNuevaOrden() {
  ordenAEditar.value = null
  if (accionesBloqueadas.value) return
  await cargar()
  if (errorConsulta.value) return
  errorGuardado.value = ''
  erroresCampos.value = {}
  mostrarNuevaOrden.value = true
}

async function cargarFacturas() {
  if (cargandoFacturas.value) return
  cargandoFacturas.value = true
  errorFacturas.value = ''
  facturas.value = []
  try {
    const resultado = await sincronizarComprasFacturadas()
    facturas.value = resultado.facturas
    ordenesAPI.value = resultado.ordenes
    errorFacturas.value = resultado.errores.map(({ ordenId, causa }) =>
      'Orden #' + ordenId + ': no se pudo actualizar a Contabilizado. ' + (causa instanceof Error && !('isAxiosError' in causa) ? causa.message : mensajeErrorApi(causa))
    ).join(' ')
  }
  catch (error) { errorFacturas.value = (error instanceof Error && !('isAxiosError' in error) ? error.message : mensajeErrorApi(error)) }
  finally { cargandoFacturas.value = false }
}

function abrirConsulta(id: number) {
  if (accionesBloqueadas.value) return
  ordenConsultaId.value = id
  mostrarConsultaOrdenes.value = true
  void cargarFacturas()
}

async function abrirEdicion(id: number) {
  if (accionesBloqueadas.value) return
  await cargar()
  if (errorConsulta.value) { errorEstado.value = errorConsulta.value; return }
  if (cabeceras.value.find(o => o.ordencompra_id === id)?.estado !== 'pendiente') {
    errorEstado.value = 'Solo se pueden editar órdenes en estado Pendiente.'
    return
  }
  ordenAEditar.value = ordenesAPI.value.find(o => o.ordencompra_id === id) ?? null
  errorGuardado.value = ''
  erroresCampos.value = {}
  mostrarConsultaOrdenes.value = false
  mostrarNuevaOrden.value = true
}

async function guardarOrden(datos: NuevaOrdenCompra) {
  if (guardando.value) return
  guardando.value = true
  errorGuardado.value = ''
  erroresCampos.value = {}
  try {
    const id = ordenAEditar.value?.ordencompra_id
    if (id && cabeceras.value.find(o => o.ordencompra_id === id)?.estado !== 'pendiente') throw new Error('Solo se pueden editar órdenes en estado Pendiente.')
    const orden = id ? await editarOrdenCompra(id, datos) : await crearOrdenCompra(datos)
    if (id) {
      const indice = ordenesAPI.value.findIndex(o => o.ordencompra_id === id)
      if (indice !== -1) ordenesAPI.value[indice] = orden
    } else ordenesAPI.value.unshift(orden)
    mostrarNuevaOrden.value = false
    mensaje.value = `Orden #${orden.ordencompra_id} ${id ? 'actualizada' : 'creada'} correctamente.`
  } catch (error) {
    const resultado = erroresFormularioApi(error, ruta => {
      if (ruta === 'proveedor' || ruta === 'proveedor_id') return 'proveedor'
      if (['fecha', 'total', 'detalles'].includes(ruta)) return ruta
      if (/^detalles\.\d+\.(producto_id|cantidad|precio_unitario|subtotal)$/.test(ruta)) return ruta
      const detalle = /^detalles\.(\d+)/.exec(ruta)
      if (detalle) return 'detalles.' + detalle[1] + '.producto_id'
      return undefined
    })
    errorGuardado.value = resultado.general
    erroresCampos.value = resultado.campos
  }
  finally { guardando.value = false }
}

function resolverCambioEstado(confirmado: boolean) {
  const resolver = resolverConfirmacion
  resolverConfirmacion = null
  mensajeConfirmacion.value = ''
  resolver?.(confirmado)
}
onBeforeUnmount(() => resolverCambioEstado(false))

async function cambiarEstado(id: number, nuevo: string, pedirConfirmacion = true) {
  const orden = cabeceras.value.find(o => o.ordencompra_id === id)
  if (!orden || accionesBloqueadas.value || !transicionPermitida(orden.estado, nuevo)) return
  let estado = buscarEstadoCompra(estados.value, nuevo)
  if (!estado) {
    guardandoEstado.value = true
    try {
      estados.value = await obtenerEstadosCompra()
      estado = buscarEstadoCompra(estados.value, nuevo)
    } catch (error) {
      errorEstado.value = mensajeErrorApi(error)
      return
    } finally { guardandoEstado.value = false }
  }
  if (!estado) {
    errorEstado.value = `No se puede cambiar a «${etiquetaEstadoCompra(nuevo)}»: el catálogo de estados recibido no contiene esa opción.`
    return
  }
  errorEstado.value = ''
  if (pedirConfirmacion) {
    mensajeConfirmacion.value = nuevo === 'recibida'
      ? `¿Confirmás la recepción de la orden #${id}? Se sumarán los productos al stock.`
      : nuevo === 'devuelto'
        ? `¿Confirmás devolver la orden #${id}? La entrega se rechazará sin ingresar productos al stock.`
        : `¿Confirmás cambiar la orden #${id} a ${etiquetaEstadoCompra(estado.nombre.toLowerCase())}?`
    if (!await new Promise<boolean>(resolve => { resolverConfirmacion = resolve })) return
  }
  guardandoEstado.value = true
  errorEstado.value = ''
  mensaje.value = ''
  try {
    const actualizada = await actualizarEstadoCompra(id, estado.estadoordencompra_id)
    const indice = ordenesAPI.value.findIndex(o => o.ordencompra_id === id)
    if (indice !== -1) ordenesAPI.value[indice] = actualizada
    mensaje.value = `Orden #${id}: ${estado.nombre}.`
    return true
  } catch (error) { errorEstado.value = (error instanceof Error && !('isAxiosError' in error) ? error.message : mensajeErrorApi(error)) }
  finally { guardandoEstado.value = false }
}
function actualizarAlVolver() {
  if (document.visibilityState === 'visible' && !accionesBloqueadas.value && !mostrarNuevaOrden.value) void cargar()
}
onMounted(() => {
  void cargar()
  window.addEventListener('focus', actualizarAlVolver)
  document.addEventListener('pointerdown', cerrarEstadoAlClickExterior)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', actualizarAlVolver)
  document.removeEventListener('pointerdown', cerrarEstadoAlClickExterior)
})
</script>

<template>
  <div class="container-fluid py-2">
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
      <div><h3 class="fw-bold mb-0">Órdenes de Compra</h3><p class="text-muted small mb-0">Registro y consulta de compras a proveedores</p></div>
      <div class="d-flex flex-wrap gap-2">

        <button class="btn btn-coralon" :disabled="accionesBloqueadas || !catalogosListos" @click="abrirNuevaOrden">Nueva orden</button>
      </div>
    </div>
    <div v-if="mensaje" class="alert alert-success" role="status">{{ mensaje }}</div>
    <div v-if="errorConsulta" class="alert alert-danger" role="alert">{{ errorConsulta }} <button class="btn btn-sm btn-outline-danger" :disabled="accionesBloqueadas" @click="cargar">Reintentar</button></div>
    <div v-if="errorFacturas" class="alert alert-warning" role="alert">{{ errorFacturas }} <button class="btn btn-sm btn-outline-secondary" :disabled="accionesBloqueadas" @click="cargarFacturas">Reintentar</button></div>
    <div v-if="errorEstado" class="alert alert-danger" role="alert">{{ errorEstado }}</div>
    <div class="card border-0 shadow-sm p-3 mb-4"><div class="row g-3">
      <div class="col-md-6"><label for="buscar-orden" class="form-label">Buscar orden</label><input maxlength="150" v-texto-limpio id="buscar-orden" v-model="filtroBusqueda" type="search" class="form-control" placeholder="Número, proveedor o fecha" /></div>
      <div class="col-md-6"><label for="estado-orden" class="form-label">Estado</label><select id="estado-orden" v-model="filtroEstado" class="form-select"><option value="">Todos los estados</option><option v-for="estado in estados" :key="estado.estadoordencompra_id" :value="normalizarEstadoCompra(estado.nombre)">{{ etiquetaEstadoCompra(estado.nombre.toLowerCase()) }}</option></select></div>
    </div></div>
    <section class="d-lg-none" aria-label="Órdenes de compra" :aria-busy="cargando">
      <div class="row g-2 mb-3">
        <div class="col-7">
          <label for="orden-mobile-campo" class="form-label small">Ordenar por</label>
          <select id="orden-mobile-campo" v-model="campoOrden" class="form-select">
            <option value="numero">N° de orden</option><option value="proveedor">Proveedor</option><option value="fecha">Fecha</option>
          </select>
        </div>
        <div class="col-5">
          <label for="orden-mobile-sentido" class="form-label small">Sentido</label>
          <select id="orden-mobile-sentido" v-model="sentidoOrden" class="form-select">
            <option value="asc">Ascendente</option><option value="desc">Descendente</option>
          </select>
        </div>
      </div>
      <ul class="list-unstyled d-grid gap-3 mb-0">
        <li v-for="orden in ordenesVisibles" :key="orden.ordencompra_id">
          <div class="orden-tarjeta card shadow-sm p-3 w-100 text-start" :class="{ 'tarjeta-editando': editandoEstadoId === orden.ordencompra_id }" @click="abrirConsulta(orden.ordencompra_id)">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 w-100 mb-2">
              <button type="button" class="btn p-0 fw-bold text-start" :disabled="accionesBloqueadas" :aria-label="`Ver orden #${orden.ordencompra_id} de ${nombreProveedor(orden.proveedor_id)}`" @click.stop="abrirConsulta(orden.ordencompra_id)">Orden #{{ orden.ordencompra_id }}</button>
              <div class="estado-dropdown" @click.stop>
                <button v-if="opcionesEstado(orden.estado).length" type="button" class="btn p-0 border-0 boton-estado" :disabled="accionesBloqueadas" :aria-expanded="editandoEstadoId === orden.ordencompra_id" :aria-label="`Cambiar estado de la orden #${orden.ordencompra_id}. Estado actual: ${etiquetaEstadoCompra(orden.estado)}`" @click="editandoEstadoId === orden.ordencompra_id ? cancelarEdicionEstado() : editarEstado(orden.ordencompra_id)">
                  <span class="badge" :class="editandoEstadoId === orden.ordencompra_id ? 'bg-secondary' : claseEstadoCompra(orden.estado)">{{ etiquetaEstadoCompra(orden.estado) }}</span>
                  <span class="flecha-estado" aria-hidden="true">▾</span>
                </button>
                <span v-else class="badge" :class="claseEstadoCompra(orden.estado)">{{ etiquetaEstadoCompra(orden.estado) }}</span>
                <div v-if="editandoEstadoId === orden.ordencompra_id" class="editor-estado dropdown-menu show" @keydown.esc="cancelarEdicionEstado">
                  <button v-for="opcion in opcionesEstado(orden.estado)" :key="opcion" type="button" class="dropdown-item opcion-estado" :aria-pressed="estadoSeleccionado === opcion" :disabled="accionesBloqueadas" @click="estadoSeleccionado = opcion">
                    <span class="estado-color" :class="claseEstadoCompra(opcion)" aria-hidden="true"></span>{{ etiquetaEstadoCompra(opcion) }}
                  </button>
                  <div v-if="estadoSeleccionado" class="acciones-estado d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-coralon" :disabled="accionesBloqueadas" @click="guardarEstadoDesdeLista(orden.ordencompra_id)">Guardar</button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="accionesBloqueadas" @click="cancelarEdicionEstado">Cancelar</button>
                  </div>
                </div>
              </div>
            </div>
            <span class="fw-semibold text-break">{{ nombreProveedor(orden.proveedor_id) }}</span>
            <span class="badge badge-cuit font-monospace align-self-start mt-1">CUIT: {{ cuitProveedor(orden.proveedor_id) }}</span>
            <span class="small text-muted mt-1">Fecha: {{ fechaVisible(orden.fecha) }}</span>
            <span class="d-block border-top pt-2 mt-3 w-100">
              <span class="small text-muted d-block mb-1">Productos y cantidades</span>
              <span v-for="detalle in detalles.filter(d => d.ordencompra_id === orden.ordencompra_id)" :key="detalle.ordencompradetalle_id" class="d-block small text-break">{{ nombreProducto(detalle.producto_id) }} × {{ detalle.cantidad }}</span>
            </span>
            <span class="d-flex flex-wrap justify-content-between align-items-center gap-2 border-top pt-2 mt-3 w-100">
              <button type="button" class="btn p-0 small text-coralon" :disabled="accionesBloqueadas" @click.stop="abrirConsulta(orden.ordencompra_id)">Ver detalle →</button>
              <span class="fw-bold text-break">Total: {{ moneda(orden.total) }}</span>
            </span>
          </div>
        </li>
      </ul>
      <p v-if="cargando" class="text-center p-4 mb-0" role="status">Cargando órdenes…</p>
      <p v-else-if="!errorConsulta && !ordenesFiltradas.length" class="text-center p-4 text-muted mb-0">{{ filtroBusqueda || filtroEstado ? 'No hay órdenes que coincidan con los filtros.' : 'No hay órdenes registradas.' }}</p>
    </section>
    <div class="card border-0 shadow-sm d-none d-lg-block" :aria-busy="cargando"><div class="table-responsive tabla-con-menu">
      <table class="table table-striped table-hover tabla-listado align-middle mb-0">
        <colgroup>
          <col style="width: 11%" />
          <col style="width: 17%" />
          <col style="width: 14%" />
          <col style="width: 25%" />
          <col style="width: 12%" />
          <col style="width: 11%" />
          <col style="width: 10%" />
        </colgroup>
        <thead class="table-dark-custom"><tr>
          <th scope="col" :aria-sort="ariaOrden('numero')"><button type="button" class="ordenar-columna" :aria-label="etiquetaOrden('numero', 'número de orden')" @click="ordenarPor('numero')"><span class="titulo-columna">N° Orden<span class="indicador-orden" aria-hidden="true">{{ indicadorOrden('numero') }}</span></span></button></th>
          <th scope="col" :aria-sort="ariaOrden('proveedor')"><button type="button" class="ordenar-columna" :aria-label="etiquetaOrden('proveedor', 'proveedor')" @click="ordenarPor('proveedor')"><span class="titulo-columna">Proveedor<span class="indicador-orden" aria-hidden="true">{{ indicadorOrden('proveedor') }}</span></span></button></th>
          <th scope="col">CUIT</th>
          <th>Productos y cantidades</th>
          <th scope="col" :aria-sort="ariaOrden('fecha')"><button type="button" class="ordenar-columna" :aria-label="etiquetaOrden('fecha', 'fecha')" @click="ordenarPor('fecha')"><span class="titulo-columna">Fecha<span class="indicador-orden" aria-hidden="true">{{ indicadorOrden('fecha') }}</span></span></button></th>
          <th>Estado</th><th class="text-end">Total</th>
        </tr></thead>
        <tbody>
          <tr v-for="orden in ordenesVisibles" :key="orden.ordencompra_id" class="orden-seleccionable" @click="abrirConsulta(orden.ordencompra_id)">
            <td><button class="btn p-0 text-reset text-decoration-none" :disabled="accionesBloqueadas" @click.stop="abrirConsulta(orden.ordencompra_id)">#{{ orden.ordencompra_id }}</button></td>
            <td>{{ nombreProveedor(orden.proveedor_id) }}</td>
            <td class="text-nowrap"><span class="badge badge-cuit font-monospace">{{ cuitProveedor(orden.proveedor_id) }}</span></td>
            <td><div v-for="detalle in detalles.filter(d => d.ordencompra_id === orden.ordencompra_id)" :key="detalle.ordencompradetalle_id">{{ nombreProducto(detalle.producto_id) }} × {{ detalle.cantidad }}</div></td>
            <td>{{ fechaVisible(orden.fecha) }}</td>
            <td @click.stop>
              <div class="estado-dropdown">
                <button v-if="opcionesEstado(orden.estado).length" type="button" class="btn p-0 border-0 boton-estado" :disabled="accionesBloqueadas" :aria-expanded="editandoEstadoId === orden.ordencompra_id" :aria-label="`Cambiar estado de la orden #${orden.ordencompra_id}. Estado actual: ${etiquetaEstadoCompra(orden.estado)}`" @click="editandoEstadoId === orden.ordencompra_id ? cancelarEdicionEstado() : editarEstado(orden.ordencompra_id)">
                  <span class="badge" :class="editandoEstadoId === orden.ordencompra_id ? 'bg-secondary' : claseEstadoCompra(orden.estado)">{{ etiquetaEstadoCompra(orden.estado) }}</span>
                  <span class="flecha-estado" aria-hidden="true">▾</span>
                </button>
                <span v-else class="badge" :class="claseEstadoCompra(orden.estado)">{{ etiquetaEstadoCompra(orden.estado) }}</span>
                <div v-if="editandoEstadoId === orden.ordencompra_id" class="editor-estado dropdown-menu show" @keydown.esc="cancelarEdicionEstado">
                  <button v-for="opcion in opcionesEstado(orden.estado)" :key="opcion" type="button" class="dropdown-item opcion-estado" :aria-pressed="estadoSeleccionado === opcion" :disabled="accionesBloqueadas" @click="estadoSeleccionado = opcion">
                    <span class="estado-color" :class="claseEstadoCompra(opcion)" aria-hidden="true"></span>{{ etiquetaEstadoCompra(opcion) }}
                  </button>
                  <div v-if="estadoSeleccionado" class="acciones-estado d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-coralon" :disabled="accionesBloqueadas" @click="guardarEstadoDesdeLista(orden.ordencompra_id)">Guardar</button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="accionesBloqueadas" @click="cancelarEdicionEstado">Cancelar</button>
                  </div>
                </div>
              </div>
            </td>
            <td class="text-end text-nowrap">{{ moneda(orden.total) }}</td>
          </tr>
          <tr v-if="cargando"><td colspan="7" class="text-center p-4">Cargando órdenes…</td></tr>
          <tr v-else-if="!errorConsulta && !ordenesFiltradas.length"><td colspan="7" class="text-center p-4 text-muted">{{ filtroBusqueda || filtroEstado ? 'No hay órdenes que coincidan con los filtros.' : 'No hay órdenes registradas.' }}</td></tr>
        </tbody>
      </table>
    </div></div>
    <div v-if="ordenesFiltradas.length" class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
      <span class="text-muted small" role="status">Mostrando {{ ordenesVisibles.length }} de {{ ordenesFiltradas.length }} órdenes</span>
      <button v-if="hayMasOrdenes" type="button" class="btn btn-outline-coralon" :disabled="accionesBloqueadas" @click="cargarMas">Cargar más</button>
    </div>
    <ModalNuevaOrdenCompra :orden-a-editar="ordenAEditar" :mostrar="mostrarNuevaOrden" :guardando="guardando" :error="errorGuardado" :errores-campos="erroresCampos" @limpiar-error="campo => { delete erroresCampos[campo] }" :proveedores="proveedores" :productos="productos" @cerrar="mostrarNuevaOrden = false" @guardar="guardarOrden" />
    <ModalVerOrdenesCompra @editar="abrirEdicion" :mostrar="mostrarConsultaOrdenes" :orden-inicial-id="ordenConsultaId" :ordenes="cabeceras" :detalles="detalles" :proveedores="proveedores" :productos="productos" :estados="estados" :facturas="facturas" :cargando-facturas="cargandoFacturas" :error-facturas="errorFacturas" :actualizando="accionesBloqueadas" :error="errorEstado" :mensaje="mensaje" @cerrar="mostrarConsultaOrdenes = false" @cambiar-estado="cambiarEstado" @reintentar-facturas="cargarFacturas" />
    <ModalConfirmacion v-if="mensajeConfirmacion" :mensaje="mensajeConfirmacion" @resolver="resolverCambioEstado" />
  </div>
</template>
<style scoped>
.tabla-listado {
  --bs-table-bg: #ffffff;
  --bs-table-striped-bg: #f2f2f2;
  table-layout: fixed;
  width: 100%;
}
.tabla-listado th,
.tabla-listado td { overflow-wrap: anywhere; text-align: center; }
.tabla-listado th:last-child,
.tabla-listado td:last-child { text-align: right; }

.badge-cuit {
  background-color: #332d2a;
  color: #c9881e;
  font-weight: 500;
  padding: 0.4em 0.6em;
}
.orden-seleccionable { cursor: pointer; }
.tabla-con-menu { overflow: visible; }
.estado-dropdown { position: relative; display: inline-block; }
.boton-estado { display: inline-flex; align-items: center; gap: 0.25rem; }
.flecha-estado { color: #6c757d; font-size: 0.9rem; line-height: 1; }
.boton-estado[aria-expanded="true"] .flecha-estado { transform: rotate(180deg); }
.editor-estado { top: calc(100% + 0.25rem); left: 50%; transform: translateX(-50%); min-width: 9.5rem; width: max-content; max-width: 12rem; padding: 0.25rem 0; z-index: 1050; text-align: left; }
.opcion-estado { display: flex; align-items: center; gap: 0.5rem; padding: 0.25rem 0.65rem; font-size: 0.82rem; }
.opcion-estado[aria-pressed="true"] { background: #e9ecef; font-weight: 600; }
.estado-color { display: inline-block; flex: none; width: 0.55rem; height: 0.55rem; border-radius: 50%; }
.acciones-estado { padding: 0.35rem 0.5rem 0.1rem; border-top: 1px solid #dee2e6; }
.acciones-estado .btn { font-size: 0.75rem; }
@media (max-width: 991.98px) {
  .editor-estado { left: auto; right: 0; transform: none; }
}
.orden-tarjeta { border: 1px solid #e4dfdc; color: inherit; font: inherit; }
.tarjeta-editando { z-index: 2; }
.orden-tarjeta:hover:not(:disabled) { border-color: #b33e14; background-color: #fff8f4; }
.orden-tarjeta:focus-visible { outline: 2px solid #b33e14; outline-offset: 3px; }
.orden-tarjeta:disabled { opacity: 0.65; }

.text-coralon { color: #b33e14; }
.ordenar-columna {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 0.25rem 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: center;
  cursor: pointer;
}
.titulo-columna {
  display: block;
  position: relative;
  width: 100%;
  padding: 0 1.25rem;
}
.indicador-orden {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
}
@media (min-width: 992px) and (max-width: 1199.98px) {
  .tabla-listado th,
  .tabla-listado td { padding-inline: 0.35rem; }
  .titulo-columna { padding-inline: 0.75rem; }
}
.ordenar-columna:hover { color: #ffb38f; }
.ordenar-columna:focus-visible { outline: 2px solid #ffb38f; outline-offset: 3px; }

.table-dark-custom {
  background-color: #231f1d;
  border-bottom: 2px solid #b33e14;
}

.table-dark-custom th {
  background-color: #231f1d;
  color: #ffffff;
  vertical-align: middle;
  font-size: 0.88rem;
  font-weight: 600;
  letter-spacing: 0.3px;
}

.btn-coralon {
  background-color: #b33e14;
  border-color: #b33e14;
  color: #ffffff;
  transition: all 0.2s ease-in-out;
}

.btn-coralon:hover {
  background-color: #ff7a45;
  border-color: #ff7a45;
  color: #ffffff;
}

.btn-outline-coralon {
  border: 1px solid #b33e14;
  color: #b33e14;
  background-color: transparent;
  transition: all 0.2s ease-in-out;
}

.btn-outline-coralon:hover:not(:disabled) {
  background-color: #b33e14;
  color: #ffffff;
}

.btn-outline-coralon:disabled {
  border-color: #d1cfcc;
  color: #a8a5a0;
}

.custom-search:focus {
  border-color: #dee2e6;
  box-shadow: none;
}
</style>
