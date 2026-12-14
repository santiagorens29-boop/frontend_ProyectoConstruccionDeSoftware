import { computed, ref, watch, type Ref } from 'vue'

export const FILAS_POR_PAGINA = 20

/**
 * Pagina en pantalla una lista que ya está completa en memoria.
 *
 * `lista` debe llegar filtrada y ordenada: así el buscador encuentra registros
 * de cualquier página. Cuando cambia `filtro` se vuelve a la primera.
 */
export function usePaginado<T>(lista: Ref<T[]>, filtro: Ref<unknown>) {
  const paginaPedida = ref(1)

  const totalPaginas = computed(() => Math.max(1, Math.ceil(lista.value.length / FILAS_POR_PAGINA)))

  // Si la lista se achica (ej. se da de baja el único registro de la última
  // página) se muestra la última que existe, no una tabla vacía.
  const pagina = computed({
    get: () => Math.min(paginaPedida.value, totalPaginas.value),
    set: (valor) => {
      paginaPedida.value = Math.min(Math.max(1, valor), totalPaginas.value)
    }
  })

  const visibles = computed(() => {
    const inicio = (pagina.value - 1) * FILAS_POR_PAGINA
    return lista.value.slice(inicio, inicio + FILAS_POR_PAGINA)
  })

  watch(filtro, () => {
    paginaPedida.value = 1
  })

  /** Va a la página donde está el registro (ej. uno recién creado). */
  function irAlRegistro(coincide: (item: T) => boolean) {
    const indice = lista.value.findIndex(coincide)
    if (indice !== -1) pagina.value = Math.floor(indice / FILAS_POR_PAGINA) + 1
  }

  return { pagina, visibles, irAlRegistro }
}
