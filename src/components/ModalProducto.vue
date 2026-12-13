<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import type { Producto, NuevoProducto } from '../types/producto'
import { obtenerRubros } from '../services/rubrosService'
import type { Rubro } from '../types/rubro'
import { mensajeErrorScm } from '../utils/erroresScm'

interface Props {
  mostrar: boolean
  productoAEditar: Producto | null
  guardando?: boolean
  error?: string
  /** Errores del back por campo del formulario (nombre, descripcion, rubro_id, stockminreposicion). */
  erroresCampo?: Record<string, string>
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'cerrar'): void
  (e: 'guardar', producto: NuevoProducto & { producto_id?: number; stockactual?: number; activo?: boolean }): void
}>()

const listaRubros = ref<Rubro[]>([])
const errorRubros = ref('')

const formulario = ref<{
  producto_id?: number
  nombre: string
  descripcion: string
  rubro_id: number
  stockminreposicion: number
  stockactual?: number
  activo?: boolean
}>({
  nombre: '',
  descripcion: '',
  rubro_id: 0,
  stockminreposicion: 0
})

async function cargarRubros() {
  errorRubros.value = ''
  try {
    const rubrosCargados = await obtenerRubros()
    listaRubros.value = rubrosCargados
    if (!props.productoAEditar && rubrosCargados.length > 0 && !formulario.value.rubro_id) {
      formulario.value.rubro_id = rubrosCargados[0].rubro_id
    }
  } catch (error) {
    listaRubros.value = []
    errorRubros.value = `No se pudieron cargar los rubros. ${mensajeErrorScm(error)}`
  }
}

onMounted(() => {
  cargarRubros()
})

watch(
  () => props.mostrar,
  (abierto) => {
    if (abierto && listaRubros.value.length === 0) {
      cargarRubros()
    }
  }
)

// Deja el formulario vacío (alta) o con los datos del producto (edición).
function reiniciarFormulario() {
  const producto = props.productoAEditar
  if (producto) {
    formulario.value = {
      producto_id: producto.producto_id,
      nombre: producto.nombre,
      descripcion: producto.descripcion,
      rubro_id: producto.rubro_id,
      stockminreposicion: producto.stockminreposicion,
      stockactual: producto.stockactual,
      activo: producto.activo
    }
  } else {
    formulario.value = {
      nombre: '',
      descripcion: '',
      rubro_id: listaRubros.value[0]?.rubro_id || 0,
      stockminreposicion: 0
    }
  }
}

// Se reinicia cada vez que el modal se abre o cambia el producto a editar,
// así lo escrito en un alta anterior (cancelada, cerrada o creada) no persiste.
watch(
  () => [props.mostrar, props.productoAEditar] as const,
  ([abierto]) => {
    if (abierto) {
      reiniciarFormulario()
    }
  },
  { immediate: true }
)

function cerrarModal() {
  emit('cerrar')
}

function guardarProducto() {
  emit('guardar', { ...formulario.value })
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
    >
      <div class="modal-dialog modal-dialog-centered modal-lg">
        <div class="modal-content shadow border-0 overflow-hidden">
          
          <!-- Encabezado Institucional -->
          <div class="modal-header modal-header-custom text-white px-4 py-3">
            <h5 class="modal-title fw-bold">
              {{ productoAEditar ? 'Editar Producto' : 'Nuevo Producto' }}
            </h5>
            <button
              type="button"
              class="btn-close btn-close-white"
              aria-label="Cerrar"
              @click="cerrarModal"
            ></button>
          </div>

          <!-- Formulario -->
          <form @submit.prevent="guardarProducto">
            <div class="modal-body p-4 bg-white">
              <div class="row g-3">
                
                <!-- ID bloqueado en edición -->
                <div v-if="productoAEditar" class="col-md-12">
                  <label for="productoId" class="form-label fw-semibold text-dark">ID Producto</label>
                  <input
                    id="productoId"
                    type="text"
                    class="form-control bg-light"
                    :value="formulario.producto_id"
                    disabled
                  />
                </div>

                <!-- Nombre -->
                <div class="col-md-7">
                  <label for="productoNombre" class="form-label fw-semibold text-dark">Nombre del Producto *</label>
                  <input
                    id="productoNombre"
                    v-model="formulario.nombre"
                    type="text"
                    class="form-control custom-input"
                    :class="{ 'is-invalid': erroresCampo?.nombre }"
                    placeholder="Ej: Cemento Portland 50kg"
                    required
                  />
                  <div v-if="erroresCampo?.nombre" class="invalid-feedback d-block">{{ erroresCampo.nombre }}</div>
                </div>

                <!-- Rubro -->
                <div class="col-md-5">
                  <label for="productoRubro" class="form-label fw-semibold text-dark">Rubro *</label>
                  <select
                    id="productoRubro"
                    v-model.number="formulario.rubro_id"
                    class="form-select custom-input"
                    :class="{ 'is-invalid': erroresCampo?.rubro_id || errorRubros }"
                    required
                  >
                    <option v-if="listaRubros.length === 0" :value="0" disabled>
                      {{ errorRubros ? 'No se pudieron cargar los rubros' : 'Sin rubros disponibles' }}
                    </option>
                    <option v-for="rubro in listaRubros" :key="rubro.rubro_id" :value="rubro.rubro_id">
                      {{ rubro.nombre }}
                    </option>
                  </select>
                  <div v-if="errorRubros" class="invalid-feedback d-block">{{ errorRubros }}</div>
                  <div v-if="erroresCampo?.rubro_id" class="invalid-feedback d-block">{{ erroresCampo.rubro_id }}</div>
                </div>

                <!-- Descripción -->
                <div class="col-md-12">
                  <label for="productoDescripcion" class="form-label fw-semibold text-dark">Descripción *</label>
                  <textarea
                    id="productoDescripcion"
                    v-model="formulario.descripcion"
                    class="form-control custom-input"
                    :class="{ 'is-invalid': erroresCampo?.descripcion }"
                    rows="3"
                    placeholder="Detalles y especificaciones del material..."
                    required
                  ></textarea>
                  <div v-if="erroresCampo?.descripcion" class="invalid-feedback d-block">{{ erroresCampo.descripcion }}</div>
                </div>

                <!-- Stock Mínimo Reposición -->
                <div class="col-md-12">
                  <label for="productoStockMin" class="form-label fw-semibold text-dark">Stock Mín. Reposición *</label>
                  <input
                    id="productoStockMin"
                    v-model.number="formulario.stockminreposicion"
                    type="number"
                    min="0"
                    max="2147483647"
                    class="form-control custom-input"
                    :class="{ 'is-invalid': erroresCampo?.stockminreposicion }"
                    placeholder="0"
                    required
                  />
                  <div v-if="erroresCampo?.stockminreposicion" class="invalid-feedback d-block">{{ erroresCampo.stockminreposicion }}</div>
                  <div class="form-text text-muted">
                    El precio se administra directamente en base a las listas de cada proveedor asociado.
                  </div>
                </div>

              </div>
            </div>

            <!-- Footer con Acciones -->
            <div class="modal-footer bg-light px-4 py-3 border-top">
              <button
                type="button"
                class="btn btn-secondary px-4"
                :disabled="props.guardando"
                @click="cerrarModal"
              >
                Cancelar
              </button>
              <button type="submit" class="btn btn-coralon px-4 fw-semibold" :disabled="props.guardando">
                <span v-if="props.guardando" class="spinner-border spinner-border-sm me-2" role="status"></span>
                {{ productoAEditar ? 'Guardar Cambios' : 'Crear Producto' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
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
