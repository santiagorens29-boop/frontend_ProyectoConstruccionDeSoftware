<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { RubroAPI, NuevoRubro } from '../types/rubro'
import {
  listarRubros,
  crearRubro,
  actualizarRubro,
  eliminarRubro
} from '../services/rubrosService'
import { mensajeErrorScm } from '../utils/erroresScm'
import ModalRubro from '../components/ModalRubro.vue'
import PaginadoTabla from '../components/PaginadoTabla.vue'
import { usePaginado } from '../composables/usePaginado'
import { alerta } from '../utils/alertas'

const listaRubros = ref<RubroAPI[]>([])
const cargando = ref(false)
const filtroBusqueda = ref('')

const mostrarModal = ref(false)
const rubroParaEditar = ref<RubroAPI | null>(null)
const errorModal = ref('')

const rubrosFiltrados = computed(() => {
  const busqueda = filtroBusqueda.value.toLowerCase().trim()
  if (!busqueda) return listaRubros.value

  return listaRubros.value.filter((r) =>
    r.nombre.toLowerCase().includes(busqueda) ||
    r.descripcion.toLowerCase().includes(busqueda)
  )
})

const { pagina, visibles: rubrosVisibles, irAlRegistro } = usePaginado(rubrosFiltrados, filtroBusqueda)

async function cargarRubros() {
  cargando.value = true
  try {
    listaRubros.value = await listarRubros()
  } catch (error) {
    alerta.error('No se pudieron cargar los rubros', mensajeErrorScm(error))
  } finally {
    cargando.value = false
  }
}

onMounted(cargarRubros)

function abrirModalCrear() {
  rubroParaEditar.value = null
  errorModal.value = ''
  mostrarModal.value = true
}

function abrirModalEditar(rubro: RubroAPI) {
  rubroParaEditar.value = { ...rubro }
  errorModal.value = ''
  mostrarModal.value = true
}

function cerrarModal() {
  mostrarModal.value = false
  rubroParaEditar.value = null
  errorModal.value = ''
}

async function guardarRubro(datos: NuevoRubro) {
  errorModal.value = ''
  try {
    if (rubroParaEditar.value) {
      const actualizado = await actualizarRubro(rubroParaEditar.value.id, datos)
      const index = listaRubros.value.findIndex((r) => r.id === actualizado.id)
      if (index !== -1) listaRubros.value[index] = actualizado
      alerta.exito('Rubro actualizado', 'El rubro se actualizó correctamente.')
    } else {
      const creado = await crearRubro(datos)
      await cargarRubros()
      irAlRegistro((r) => r.id === creado.id)
      alerta.exito('Rubro creado', 'El rubro se creó correctamente.')
    }
    cerrarModal()
  } catch (error) {
    errorModal.value = mensajeErrorScm(error)
  }
}

async function solicitarEliminacion(rubro: RubroAPI) {
  const confirmado = await alerta.confirmar(
    'Eliminar rubro',
    `¿Eliminar el rubro "${rubro.nombre}"?`,
    'Eliminar'
  )
  if (!confirmado) return

  try {
    await eliminarRubro(rubro.id)
    listaRubros.value = listaRubros.value.filter((r) => r.id !== rubro.id)
    alerta.exito('Rubro eliminado', 'El rubro se eliminó correctamente.')
  } catch (error) {
    alerta.error('No se pudo eliminar el rubro', mensajeErrorScm(error))
  }
}
</script>

<template>
  <div class="container-fluid py-2">
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
      <div>
        <h3 class="fw-bold mb-0 text-dark">Rubros</h3>
        <p class="text-muted small mb-0">Alta, baja y modificación de rubros del catálogo</p>
      </div>

      <div class="d-flex gap-2">
        <button
          class="btn btn-coralon d-flex align-items-center gap-2 px-3 fw-semibold shadow-sm"
          title="Crear una nueva categoría de productos"
          @click="abrirModalCrear"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3h-3a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4"/>
          </svg>
          <span>Nuevo Rubro</span>
        </button>
      </div>
    </div>

    <div class="card shadow-sm border-0 mb-4">
      <div class="card-body p-3">
        <div class="row">
          <div class="col-md-6">
            <input
              id="filtroBusquedaRubros"
              v-model="filtroBusqueda"
              type="text"
              class="form-control custom-search"
              placeholder="Buscar por Nombre o Descripción..."
              title="Nombre identificador de la categoría"
              aria-label="Buscar por nombre o descripción"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-dark-custom">
            <tr>
              <th scope="col" class="ps-3 py-3">ID</th>
              <th scope="col" class="py-3" title="Nombre identificador de la categoría">Nombre</th>
              <th scope="col" class="py-3">Descripción</th>
              <th scope="col" class="pe-3 py-3 text-end" style="min-width: 120px;">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="rubro in rubrosVisibles"
              :key="rubro.id"
            >
              <td class="ps-3 fw-bold font-monospace">#{{ rubro.id }}</td>
              <td class="fw-semibold" title="Nombre identificador de la categoría">{{ rubro.nombre }}</td>
              <td class="text-secondary small">{{ rubro.descripcion }}</td>

              <!-- Columna de Acciones por Fila (igual que en Productos) -->
              <td class="pe-3 text-end">
                <div class="btn-group btn-group-sm" role="group" aria-label="Acciones de rubro">
                  <button
                    type="button"
                    class="btn btn-outline-coralon"
                    title="Editar datos del rubro"
                    :aria-label="`Editar el rubro ${rubro.nombre}`"
                    @click="abrirModalEditar(rubro)"
                  >
                    ✏️
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-danger"
                    title="Eliminar el rubro del catálogo"
                    :aria-label="`Eliminar el rubro ${rubro.nombre}`"
                    @click="solicitarEliminacion(rubro)"
                  >
                    ✕
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="cargando">
              <td colspan="4" class="text-center py-5 text-muted">Cargando rubros...</td>
            </tr>
            <tr v-else-if="rubrosFiltrados.length === 0">
              <td colspan="4" class="text-center py-5 text-muted">
                No se encontraron rubros.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <PaginadoTabla v-model:pagina="pagina" :total="rubrosFiltrados.length" nombre="rubros" />
    </div>

    <ModalRubro
      :mostrar="mostrarModal"
      :rubro-a-editar="rubroParaEditar"
      :error="errorModal"
      @cerrar="cerrarModal"
      @guardar="guardarRubro"
    />
  </div>
</template>

<style scoped>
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

.custom-search:focus {
  border-color: #b33e14;
  box-shadow: none;
}

.table-dark-custom {
  background-color: #231f1d;
  color: #f5f5f5;
  border-bottom: 2px solid #b33e14;
}

.table-dark-custom th {
  background-color: #231f1d;
  color: #ffffff;
  font-weight: 600;
  font-size: 0.88rem;
  letter-spacing: 0.3px;
}
</style>
