/**
 * Verificación end-to-end mínima del prototipo.
 * Requiere el servidor de desarrollo en http://127.0.0.1:5173.
 *
 *   npm run dev
 *   node scripts/e2e.mjs
 */
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'

const URL = process.env.URL ?? 'http://127.0.0.1:5173/'
const OUT = '.screenshots'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('pageerror', (err) => errors.push(String(err)))

await mkdir(OUT, { recursive: true })
await page.goto(URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.screenshot({ path: `${OUT}/01-inicio.png` })

const canvas = page.locator('canvas.board')
const box = await canvas.boundingBox()
if (!box) throw new Error('No se encontró el tablero')

const cell = (x, y) => ({
  x: box.x + ((x + 0.5) * box.width) / 26,
  y: box.y + ((y + 0.5) * box.height) / 15,
})

const tool = (name) => page.getByRole('button', { name: new RegExp(name) }).click()

async function place(name, x, y) {
  await tool(name)
  const p = cell(x, y)
  await page.mouse.click(p.x, p.y)
}

async function drag(from, to) {
  const a = cell(from[0], from[1])
  const b = cell(to[0], to[1])
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  const steps = 40
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)
  }
  await page.mouse.up()
}

async function buildLoop(component) {
  await place('Pila', 4, 7)
  if (component) await place(component.name, component.x, component.y)
  await place('Lámpara', 10, 7)
  await tool('Cable')
  await drag([5, 7], [9, 7])
  await drag([11, 7], [12, 7])
  await drag([12, 7], [12, 10])
  await drag([12, 10], [3, 10])
  await drag([3, 10], [3, 7])
}

// Reto 1: el circuito directo enciende la lámpara y se completa al instante.
await buildLoop(null)
await page.waitForTimeout(120)
await page.screenshot({ path: `${OUT}/02-lampara.png` })
const firstPanel = await page.locator('.challenge').innerText()
if (!firstPanel.match(/reto completado/i)) throw new Error('El reto 1 no se completó')

await page.getByRole('button', { name: /Siguiente reto/ }).click()
await page.waitForTimeout(300)

// Reto 2: 20 Ω en serie mantienen la lámpara sana.
await buildLoop({ name: 'Resistencia', x: 7, y: 7 })
await tool('Seleccionar')
await page.mouse.click(cell(7, 7).x, cell(7, 7).y)
await page.getByRole('button', { name: '20Ω', exact: true }).click()
await page.mouse.move(720, 40)
await page.waitForTimeout(1500)

const status = await page.locator('.statusbar').innerText()
const match = status.match(/Corriente\s+([\d.]+)\s*A/)
const amps = match ? Number(match[1]) : NaN
if (!(amps > 0.28 && amps < 0.32)) {
  throw new Error(`La corriente no es la esperada: ${status}`)
}

await tool('Seleccionar')
await page.mouse.click(cell(10, 7).x, cell(10, 7).y)
const inspector = (await page.locator('.inspector').innerText()).toLowerCase()
if (!inspector.includes('lámpara')) throw new Error('El inspector no muestra la lámpara')
if (!inspector.includes('brillo')) throw new Error('El inspector no muestra el brillo')

await page.screenshot({ path: `${OUT}/03-circuito-seguro.png` })

const secondPanel = await page.locator('.challenge').innerText()
if (!secondPanel.match(/reto completado/i)) throw new Error('El reto 2 no se completó')

// Taller: el reto 2 deja el kit completo y el circuito estable produce chispas.
await page.getByRole('button', { name: 'Taller', exact: true }).click()
await page.waitForTimeout(250)
const workshopIntro = await page.locator('.workshop').innerText()
if (!/taller/i.test(workshopIntro)) throw new Error('El taller no se abrió')

await buildLoop({ name: 'Resistencia', x: 7, y: 7 })
await tool('Seleccionar')
await page.mouse.click(cell(7, 7).x, cell(7, 7).y)
await page.getByRole('button', { name: '20Ω', exact: true }).click()
await page.mouse.move(720, 40)
await page.waitForTimeout(1500)

const stockBefore = Number(
  (await page.locator('.production-stock b').innerText()).replace(/\./g, ''),
)
const rateText = await page.locator('.production-value').innerText()
const rateValue = Number(rateText.replace('+', '').replace(',', '.'))
if (!(rateValue > 0.5)) throw new Error(`El taller no produce: ${rateText}`)

await page.waitForTimeout(2200)
const stockAfter = Number(
  (await page.locator('.production-stock b').innerText()).replace(/\./g, ''),
)
if (!(stockAfter > stockBefore)) {
  throw new Error(`Las chispas no crecen: ${stockBefore} -> ${stockAfter}`)
}
await page.screenshot({ path: `${OUT}/10-taller.png` })

// Semilla de QA solo en desarrollo: 300 chispas para probar compra y patente.
await page.goto(`${URL}?taller=1&chispas=300`, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
if ((await page.locator('.workshop').count()) !== 1) {
  throw new Error('La semilla de desarrollo no abrió el taller')
}

await page.getByRole('button', { name: /Filamento I/ }).click()
await page.waitForTimeout(250)
const afterBuy = await page.locator('.workshop').innerText()
if (!/Filamento II/i.test(afterBuy)) throw new Error('La mejora no subió de nivel')
if (!/patentar y reiniciar/i.test(afterBuy)) throw new Error('La patente no está disponible a 300 ✦')
const boostedRate = Number(
  (await page.locator('.production-value').innerText())
    .replace('+', '')
    .replace(',', '.'),
)
if (!(boostedRate > rateValue * 1.1)) {
  throw new Error(`La mejora no subió la tasa: ${rateValue} -> ${boostedRate}`)
}

await page.getByRole('button', { name: /Patentar y reiniciar/ }).click()
await page.waitForTimeout(250)
const prestigeText = (await page.locator('.prestige-modal').innerText()).toLowerCase()
if (!prestigeText.includes('patente registrada') || !prestigeText.includes('era 1')) {
  throw new Error('El modal de patente no explica la era 1')
}
await page.screenshot({ path: `${OUT}/11-patente.png` })
await page.getByRole('button', { name: /Seguir en el taller/ }).click()
await page.waitForTimeout(250)

const afterPrestige = await page.locator('.workshop').innerText()
if (!/1 patente/i.test(afterPrestige)) throw new Error('La patente no se contabilizó')
if (!/Filamento I/i.test(afterPrestige)) throw new Error('La patente no reinició las mejoras')

// Persistencia: modo taller, patente y tablero sobreviven a la recarga.
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(2200)
if ((await page.locator('.workshop').count()) !== 1) {
  throw new Error('La recarga no retomó el taller')
}
const reloadedWorkshop = await page.locator('.workshop').innerText()
if (!/1 patente/i.test(reloadedWorkshop)) throw new Error('La patente no persistió')
const reloadedStock = Number(
  (await page.locator('.production-stock b').innerText()).replace(/\./g, ''),
)
if (!(reloadedStock > 0)) throw new Error('El tablero del taller no persistió su producción')

// Volver a los retos guarda el modo y deja el taller en pausa.
await page.getByRole('button', { name: 'Retos', exact: true }).click()
await page.waitForTimeout(300)
if ((await page.locator('.challenge').count()) !== 1) {
  throw new Error('No se pudo volver a los retos desde el taller')
}

// Reto 5: la pista debe explicar el concepto con esquema, no solo la solución.
await page.goto(`${URL}?reto=5`, { waitUntil: 'networkidle' })
await page.waitForTimeout(300)
await page.locator('.hint summary').click()
const hint = (await page.locator('.hint').innerText()).toLowerCase()
if (!hint.includes('dos caminos')) throw new Error('La pista del reto 5 no explica el concepto')
const diagram = await page.locator('.hint-diagram').innerText()
if (!diagram.includes('interruptor') || !diagram.includes('pila')) {
  throw new Error('El esquema de la pista del reto 5 no se renderiza')
}
await page.screenshot({ path: `${OUT}/04-pista-reto-5.png` })

// Reto 6: divisor 220/100 con la sonda en el punto medio.
await page.goto(`${URL}?reto=6`, { waitUntil: 'networkidle' })
await page.waitForTimeout(300)

async function presetResistor(x, y, value) {
  await tool('Seleccionar')
  await page.mouse.click(cell(x, y).x, cell(x, y).y)
  await page.getByRole('button', { name: value, exact: true }).click()
}

await place('Pila', 4, 7)
await place('Resistencia', 7, 7)
await presetResistor(7, 7, '100Ω')
await place('Resistencia', 10, 7)
await presetResistor(10, 7, '220Ω')
await tool('Cable')
await drag([5, 7], [6, 7])
await drag([8, 7], [9, 7])
await drag([11, 7], [12, 7])
await drag([12, 7], [12, 10])
await drag([12, 10], [3, 10])
await drag([3, 10], [3, 7])
await page.mouse.move(720, 40)
await page.waitForTimeout(400)

await tool('Sonda')
await page.mouse.click(cell(9, 7).x, cell(9, 7).y)
await page.waitForTimeout(1500)

const probeRow = await page.locator('.probe-readout').innerText()
const probeValue = probeRow.match(/([\d.]+)\s*V/)
if (!probeValue) throw new Error(`La sonda no muestra lectura: ${probeRow}`)
const volts = Number(probeValue[1])
if (!(volts > 2.7 && volts < 3.3)) {
  throw new Error(`La sonda no está en la ventana del divisor: ${probeRow}`)
}

const sixthPanel = await page.locator('.challenge').innerText()
if (!sixthPanel.match(/reto completado/i)) throw new Error('El reto 6 no se completó')
await page.screenshot({ path: `${OUT}/05-divisor.png` })

// Panel de datos: se abre desde el cierre de la era 0, no solo desde la barra.
await page.getByRole('button', { name: /Terminar y enviar datos/ }).click()
await page.waitForTimeout(250)
const dataText = (await page.locator('.data-panel').innerText()).toLowerCase()
if (!dataText.includes('primer') || !dataText.includes('aha')) {
  throw new Error('El panel no muestra el tiempo del primer «aha»')
}
if (!dataText.includes('el divisor')) throw new Error('La tabla no incluye el reto 6')
if (!dataText.includes('taller') || !dataText.includes('patente')) {
  throw new Error('El panel no muestra las métricas del bucle')
}
const retosMetric = await page
  .locator('.data-metric')
  .filter({ hasText: /retos/i })
  .innerText()
if (!/3\s*\/\s*6/i.test(retosMetric)) {
  throw new Error(`El panel no cuenta los retos completados: ${retosMetric}`)
}

const ranges = page.locator('.survey-form input[type="range"]')
await ranges.nth(0).focus()
await page.keyboard.press('ArrowRight')
await ranges.nth(1).focus()
await page.keyboard.press('ArrowRight')
await page.locator('.survey-comment-field textarea').fill('Me enganchó el reto 6.')
await page.getByRole('button', { name: 'Guardar respuesta' }).click()
await page.waitForTimeout(200)
const surveyText = (await page.locator('.survey-done').innerText()).toLowerCase()
if (!surveyText.includes('gracias')) throw new Error('La encuesta no se guardó')

const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: 'Descargar JSON' }).click(),
])
const exportedPath = `${OUT}/playtest.json`
await download.saveAs(exportedPath)
const exported = JSON.parse(await readFile(exportedPath, 'utf8'))
if (exported.version !== 2) throw new Error('El JSON exportado no tiene la versión esperada')
if (!exported.events.some((event) => event.type === 'first_lamp_lit')) {
  throw new Error('El JSON no incluye el primer brillo')
}
if (!exported.attempts.some((attempt) => attempt.challenge === 'el-divisor' && attempt.completed)) {
  throw new Error('El JSON no incluye el intento completado del divisor')
}
const eventTypes = exported.events.map((event) => event.type)
for (const type of ['workshop_enter', 'production_start', 'upgrade_buy', 'prestige']) {
  if (!eventTypes.includes(type)) throw new Error(`El JSON no incluye el evento ${type}`)
}
if (exported.survey?.clarity !== 5 || !exported.survey.comment.includes('reto 6')) {
  throw new Error('El JSON no incluye la encuesta')
}
await page.screenshot({ path: `${OUT}/06-datos-playtest.png` })
await page.getByRole('button', { name: 'Cerrar', exact: true }).click()

// El progreso sobrevive a la recarga: debe retomar el último reto.
await page.goto(URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(300)
const resumedPanel = await page.locator('.challenge').innerText()
if (!resumedPanel.toLowerCase().includes('el divisor')) {
  throw new Error(`El progreso no se retomó: ${resumedPanel}`)
}

// Borrar datos deja la partida y el estudio limpios.
page.on('dialog', (dialog) => dialog.accept())
await page.getByRole('button', { name: 'Datos', exact: true }).click()
await page.waitForTimeout(200)
await page.getByRole('button', { name: 'Borrar datos' }).click()
await page.waitForTimeout(400)
const clearedPanel = await page.locator('.challenge').innerText()
if (!clearedPanel.toLowerCase().includes('primer contacto')) {
  throw new Error(`Borrar datos no reinició la partida: ${clearedPanel}`)
}

// Móvil: orden de lectura, zoom táctil y colocación con vista previa.
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
const mobile = await mobileContext.newPage()
mobile.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
mobile.on('pageerror', (err) => errors.push(String(err)))
await mobile.goto(`${URL}?taller=1&chispas=300`, { waitUntil: 'networkidle' })
await mobile.waitForTimeout(600)

const order = await mobile.evaluate(() => {
  const top = (selector) => {
    const element = document.querySelector(selector)
    return element ? element.getBoundingClientRect().top + window.scrollY : null
  }
  return {
    workshop: top('.workshop'),
    stage: top('.stage'),
    palette: top('.palette'),
    inspector: top('.inspector'),
  }
})
if (
  order.workshop == null ||
  order.stage == null ||
  order.palette == null ||
  order.inspector == null ||
  !(order.workshop < order.stage && order.stage < order.palette && order.palette < order.inspector)
) {
  throw new Error(`El orden móvil no es instrucciones, tablero, piezas, inspector: ${JSON.stringify(order)}`)
}
if ((await mobile.locator('.rotate-hint').count()) !== 1) {
  throw new Error('No aparece el aviso de orientación en móvil')
}
if ((await mobile.locator('.board-tools-value').innerText()).trim() !== '2×') {
  throw new Error('El tablero móvil no arranca con zoom táctil')
}

await mobile.getByRole('button', { name: 'Lámpara', exact: true }).click()
const mobileFrame = mobile.locator('.board-scroll')
await mobileFrame.scrollIntoViewIfNeeded()
await mobile.waitForTimeout(250)
const mobileBox = await mobileFrame.boundingBox()
if (!mobileBox) throw new Error('El tablero móvil no tiene caja visible')
await mobile.touchscreen.tap(
  mobileBox.x + mobileBox.width / 2,
  mobileBox.y + mobileBox.height / 2,
)
await mobile.waitForTimeout(200)
if ((await mobile.locator('.place-preview').count()) !== 1) {
  throw new Error('El toque no abrió la vista previa de colocación')
}
const previewLabel = await mobile.locator('.place-preview-label').innerText()
if (!/lámpara/i.test(previewLabel)) {
  throw new Error(`La vista previa muestra otra pieza: ${previewLabel}`)
}
await mobile.getByRole('button', { name: 'Girar', exact: true }).click()
await mobile.getByRole('button', { name: 'Colocar', exact: true }).click()
await mobile.waitForTimeout(400)
const mobileCells = await mobile.evaluate(() => {
  const raw = localStorage.getItem('corriente.workshop.v1')
  if (!raw) return []
  const data = JSON.parse(raw)
  return (data.board?.cells ?? [])
    .filter(Boolean)
    .map((entry) => ({ kind: entry.kind, rot: entry.rot }))
})
if (!mobileCells.some((entry) => entry.kind === 'lamp' && entry.rot === 1)) {
  throw new Error(`La colocación táctil no guardó la orientación: ${JSON.stringify(mobileCells)}`)
}
await mobile.screenshot({ path: `${OUT}/16-movil-tactil.png`, fullPage: true })
await mobileContext.close()

await browser.close()

if (errors.length) {
  console.error('Errores de consola:\n' + errors.join('\n'))
  process.exit(1)
}
console.log('OK: retos, taller, patente, móvil, sonda, panel de datos, encuesta, JSON, persistencia y reset verificados.')
