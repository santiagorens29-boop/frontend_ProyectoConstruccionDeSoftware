import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import axios from 'axios'

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => 'token-prueba' }, configurable: true })
let handler
axios.defaults.adapter = async config => { assert.equal(config.headers.Authorization, 'Bearer token-prueba'); return handler(config) }
const cache = new Map()
function moduleURL(path) {
  if (cache.has(path)) return cache.get(path)
  let source = readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('import.meta.env.VITE_API_BASE_URL', 'undefined')
  source = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true } }).outputText
  source = source.replace(/from ['"]([^'"]+)['"]/g, (_, name) => {
    const url = name.startsWith('.') ? moduleURL(new URL(`${name}.ts`, new URL(path, import.meta.url)).href) : import.meta.resolve(name)
    return `from '${url}'`
  })
  const url = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  cache.set(path, url)
  return url
}
const compras = await import(moduleURL('../src/services/comprasService.ts'))
const productos = await import(moduleURL('../src/services/productosService.ts'))
const rubros = await import(moduleURL('../src/services/rubrosService.ts'))
const response = (config, data) => ({ config, data, status: 200, statusText: 'OK', headers: {} })

// Imita al back: páginas de 20 y "next" mientras queden registros.
function servidorPaginado(total, crear, pedidos = []) {
  return config => {
    const pagina = Number(config.params?.page ?? 1)
    pedidos.push({ url: config.url, pagina })
    const inicio = (pagina - 1) * 20
    const results = Array.from({ length: Math.max(0, Math.min(20, total - inicio)) }, (_, i) => crear(inicio + i + 1))
    const next = inicio + 20 < total ? `http://interno:8000${config.url}?page=${pagina + 1}` : null
    return response(config, { count: total, next, previous: null, results })
  }
}

test('obtenerProductos recorre todas las páginas', async () => {
  const pedidos = []
  handler = servidorPaginado(45, id => ({ id, codigo: `ART-${id}`, nombre: `P${id}`, rubro: 1, stock_actual: 0, stock_minimo: 0 }), pedidos)
  const lista = await productos.obtenerProductos()
  assert.deepEqual(lista.map(p => p.producto_id), Array.from({ length: 45 }, (_, i) => i + 1))
  assert.deepEqual(pedidos.map(p => p.pagina), [1, 2, 3])
})

test('con exactamente 20 registros no pide una página de más', async () => {
  const pedidos = []
  handler = servidorPaginado(20, id => ({ id, nombre: `P${id}`, rubro: 1 }), pedidos)
  assert.equal((await productos.obtenerProductos()).length, 20)
  assert.equal(pedidos.length, 1)
})

test('obtenerRubros y listarRubros traen todos los rubros', async () => {
  handler = servidorPaginado(21, id => ({ id, nombre: `R${id}`, descripcion: '' }))
  assert.equal((await rubros.obtenerRubros()).at(-1).rubro_id, 21)
  assert.equal((await rubros.listarRubros()).length, 21)
})

test('el historial de movimientos se trae completo y conserva el filtro por producto', async () => {
  const pedidos = []
  handler = servidorPaginado(41, id => ({ id, producto: 7, usuario: 1, tipo: 'ENTRADA', cantidad: 1 }), pedidos)
  assert.equal((await productos.obtenerMovimientosPorProducto(7)).length, 41)
  assert.ok(pedidos.every(p => p.url.includes('producto=7')))
})

test('si falla una página se informa el error en vez de mostrar una lista incompleta', async () => {
  const paginado = servidorPaginado(45, id => ({ id, nombre: `P${id}`, rubro: 1 }))
  handler = config => {
    if (config.params.page === 2) throw new axios.AxiosError('caído', 'ERR_BAD_RESPONSE', config, null, { status: 500 })
    return paginado(config)
  }
  await assert.rejects(productos.obtenerProductos(), error => error.response.status === 500)
})

test('el alta no envía código: lo asigna el back', async () => {
  handler = config => {
    const body = JSON.parse(config.data)
    assert.equal('codigo' in body, false)
    return response(config, { ...body, id: 1, codigo: 'ART-0001' })
  }
  const creado = await productos.crearProducto({ nombre: 'Cemento', descripcion: '', rubro_id: 1, stockminreposicion: 0 })
  assert.equal(creado.codigo, 'ART-0001')
})
