<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { FacturaCompra } from '../types/compra'

const props = defineProps<{
  mostrar: boolean
  ordenInicialId: number | null
  facturas: FacturaCompra[]
  cargandoFacturas: boolean
  errorFacturas: string
}>()

const emit = defineEmits<{
  (e: 'cerrar'): void
  (e: 'reintentar-facturas'): void
}>()

const facturasDeOrden = computed(() =>
  props.facturas.filter(factura => factura.ordencompra_id === props.ordenInicialId)
)
const dialogo = ref<HTMLElement | null>(null)
const botonCerrar = ref<HTMLButtonElement | null>(null)
let focoAnterior: HTMLElement | null = null
const moneda = (valor: number) => valor.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })

watch(() => props.mostrar, async mostrar => {
  if (mostrar) {
    focoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await nextTick()
    botonCerrar.value?.focus()
  } else {
    focoAnterior?.focus()
  }
}, { immediate: true })
onBeforeUnmount(() => focoAnterior?.focus())

function mantenerFoco(evento: KeyboardEvent) {
  const botones = dialogo.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
  if (!botones?.length) return
  const primero = botones[0]
  const ultimo = botones[botones.length - 1]
  if (evento.shiftKey && document.activeElement === primero) {
    evento.preventDefault()
    ultimo?.focus()
  } else if (!evento.shiftKey && document.activeElement === ultimo) {
    evento.preventDefault()
    primero?.focus()
  }
}
</script>

<template>
  <div v-if="mostrar">
    <div class="modal-backdrop fade show"></div>
    <div ref="dialogo" class="modal fade show d-block" role="dialog" aria-modal="true" aria-labelledby="titulo-factura-compra" tabindex="-1" @keydown.esc="emit('cerrar')" @keydown.tab="mantenerFoco">
      <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
        <div class="modal-content border-0 shadow">
          <div class="modal-header encabezado text-white px-4 py-3">
            <h5 id="titulo-factura-compra" class="modal-title fw-bold">Factura de la orden #{{ ordenInicialId }}</h5>
            <button ref="botonCerrar" type="button" class="btn-close btn-close-white" aria-label="Cerrar" @click="emit('cerrar')"></button>
          </div>
          <div class="modal-body bg-light p-4">
            <p v-if="cargandoFacturas" class="mb-0" role="status">Cargando factura…</p>
            <div v-else-if="facturasDeOrden.length" class="d-grid gap-3">
              <section v-for="factura in facturasDeOrden" :key="factura.facturacabecera_id" class="card border-0 shadow-sm" :aria-label="`Factura ${factura.numero}`">
                <div class="card-body">
                  <div class="d-flex flex-wrap justify-content-between gap-2 mb-3">
                    <strong>{{ factura.tipo }} · {{ factura.numero }}</strong>
                    <span class="text-muted">{{ factura.fecha }}</span>
                  </div>
                  <div class="d-flex justify-content-between gap-2"><span>Subtotal</span><span>{{ moneda(factura.subtotal) }}</span></div>
                  <div class="d-flex justify-content-between gap-2"><span>Impuesto</span><span>{{ moneda(factura.impuesto) }}</span></div>
                  <div class="d-flex justify-content-between gap-2 fw-bold border-top pt-2 mt-2"><span>Total</span><span class="text-coralon">{{ moneda(factura.total) }}</span></div>
                </div>
              </section>
            </div>
            <div v-else-if="errorFacturas" class="alert alert-warning mb-0" role="alert">
              {{ errorFacturas }}
              <button type="button" class="btn btn-sm btn-outline-secondary ms-2" @click="emit('reintentar-facturas')">Reintentar</button>
            </div>
            <p v-else class="text-muted mb-0">Esta orden todavía no tiene una factura asociada.</p>
          </div>
          <div class="modal-footer bg-light px-4">
            <button type="button" class="btn btn-secondary px-4" @click="emit('cerrar')">Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop { opacity: 0.6; }
.encabezado { background-color: #231f1d; border-bottom: 3px solid #b33e14; }
.text-coralon { color: #b33e14; }
</style>
