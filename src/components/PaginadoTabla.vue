<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { FILAS_POR_PAGINA } from '../composables/usePaginado'

const props = defineProps<{
  /** Cantidad de registros de la lista completa (ya filtrada). */
  total: number
  /** Qué se está listando, en plural: "productos", "rubros". */
  nombre: string
}>()

const pagina = defineModel<number>('pagina', { required: true })

const raiz = ref<HTMLElement | null>(null)
const totalPaginas = computed(() => Math.max(1, Math.ceil(props.total / FILAS_POR_PAGINA)))
const desde = computed(() => (pagina.value - 1) * FILAS_POR_PAGINA + 1)
const hasta = computed(() => Math.min(pagina.value * FILAS_POR_PAGINA, props.total))

async function irA(destino: number) {
  pagina.value = destino
  await nextTick()
  // Los botones están al pie: se sube para leer la página nueva desde arriba.
  const tabla = raiz.value?.parentElement
  if (tabla && tabla.getBoundingClientRect().top < 0) tabla.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <div
    v-if="total > 0"
    ref="raiz"
    class="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2 border-top"
  >
    <span class="text-muted small" role="status">
      Mostrando {{ desde }}–{{ hasta }} de {{ total }} {{ nombre }}
    </span>

    <nav v-if="totalPaginas > 1" class="d-flex align-items-center gap-2" :aria-label="`Páginas de ${nombre}`">
      <button
        type="button"
        class="btn btn-sm btn-outline-coralon"
        :disabled="pagina <= 1"
        @click="irA(pagina - 1)"
      >
        Anterior
      </button>
      <span class="small text-nowrap">Página {{ pagina }} de {{ totalPaginas }}</span>
      <button
        type="button"
        class="btn btn-sm btn-outline-coralon"
        :disabled="pagina >= totalPaginas"
        @click="irA(pagina + 1)"
      >
        Siguiente
      </button>
    </nav>
  </div>
</template>

<style scoped>
.btn-outline-coralon {
  border: 1px solid #b33e14;
  color: #b33e14;
  background-color: transparent;
}
.btn-outline-coralon:hover:not(:disabled) {
  background-color: #b33e14;
  color: #ffffff;
}
</style>
