/**
 * Verificación end-to-end mínima del prototipo.
 * Requiere el servidor de desarrollo en http://127.0.0.1:5173.
 *
 *   npm run dev
 *   node scripts/e2e.mjs
 */
import { chromium, devices } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'

const URL = process.env.URL ?? 'http://127.0.0.1:5173/'
const OUT = '.screenshots'
const BOARD_W = 15
const BOARD_H = 15

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('pageerror', (err) => errors.push(String(err)))

async function dismissIntro(target) {
  const intro = target.locator('.intro-screen')
  if ((await intro.count()) === 0) return
  await intro.getByRole('button', { name: /Empezar|Volver al juego/ }).click()
  await target.waitForTimeout(250)
}

async function dismissTour(target) {
  const card = target.locator('.tour-card')
  if ((await card.count()) === 0) return
  await card.getByRole('button', { name: 'Saltar tour' }).click()
  await target.waitForTimeout(200)
}

await mkdir(OUT, { recursive: true })
await page.goto(URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
if ((await page.locator('.intro-screen').count()) !== 1) {
  throw new Error('No apareció la presentación inicial')
}
const introText = (await page.locator('.intro-screen').innerText()).toLowerCase()
if (!introText.includes('objetivo') || !introText.includes('era 0')) {
  throw new Error(`La presentación no explica el objetivo: ${introText}`)
}
await page.screenshot({ path: `${OUT}/00-intro.png` })
await dismissIntro(page)

const tour = page.locator('.tour-card')
if ((await tour.count()) !== 1) {
  throw new Error('El tour de la interfaz no arranca tras la introducción')
}
const tourFirst = await tour.innerText()
if (!/retos y taller/i.test(tourFirst) || !/1 \/ 5/.test(tourFirst)) {
  throw new Error(`El tour no empieza en el panel de retos: ${tourFirst}`)
}
await page.screenshot({ path: `${OUT}/01-tour.png` })
await tour.getByRole('button', { name: /Siguiente/ }).click()
await page.waitForTimeout(250)
if (!/componentes/i.test(await page.locator('.tour-card h3').innerText())) {
  throw new Error('El tour no avanza a los componentes')
}
await tour.getByRole('button', { name: 'Anterior' }).click()
await page.waitForTimeout(200)
if (!/retos y taller/i.test(await page.locator('.tour-card h3').innerText())) {
  throw new Error('El tour no permite volver al paso anterior')
}
await dismissTour(page)

// El botón ? reabre la guía y permite repetir el tour en cualquier momento.
await page.getByRole('button', { name: 'Cómo jugar' }).click()
await page.waitForTimeout(200)
if ((await page.locator('.intro-screen').count()) !== 1) {
  throw new Error('El botón ? no reabrió la guía')
}
await page.getByRole('button', { name: 'Repetir tour' }).click()
await page.waitForTimeout(350)
if (!/retos y taller/i.test(await page.locator('.tour-card h3').innerText())) {
  throw new Error('Repetir tour no reinició el tour genérico')
}
await dismissTour(page)
await page.screenshot({ path: `${OUT}/01-inicio.png` })

const canvas = page.locator('canvas.board')
const box = await canvas.boundingBox()
if (!box) throw new Error('No se encontró el tablero')

const cell = (x, y) => ({
  x: box.x + ((x + 0.5) * box.width) / BOARD_W,
  y: box.y + ((y + 0.5) * box.height) / BOARD_H,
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
  await place('Pila', 4, 4)
  if (component) {
    await tool(component.name)
    if (component.preset) {
      await page.getByRole('button', { name: component.preset, exact: true }).click()
    }
    await page.mouse.click(cell(component.x, component.y).x, cell(component.x, component.y).y)
  }
  await place('Lámpara', 10, 4)
  await tool('Cable')
  await drag([5, 4], [9, 4])
  await drag([11, 4], [12, 4])
  await drag([12, 4], [12, 7])
  await drag([12, 7], [3, 7])
  await drag([3, 7], [3, 4])
}

// Reto 1: el circuito directo enciende la lámpara y se completa al instante.
await buildLoop(null)
await page.waitForTimeout(120)
const firstPanel = await page.locator('.challenge').innerText()
if (!firstPanel.match(/reto completado/i)) throw new Error('El reto 1 no se completó')
await page.locator('.success-modal').waitFor({ state: 'visible', timeout: 5000 })
const firstModal = await page.locator('.success-modal').innerText()
if (!/completado/i.test(firstModal) || !/primer contacto/i.test(firstModal)) {
  throw new Error(`El modal de victoria no muestra el reto 1: ${firstModal}`)
}
await page.screenshot({ path: `${OUT}/02-lampara.png` })
await page.locator('.success-modal').getByRole('button', { name: /Siguiente reto/ }).click()
await page.waitForTimeout(300)

// Reto 2: 20 Ω en serie mantienen la lámpara sana.
await buildLoop({ name: 'Resistencia', x: 7, y: 4, preset: '20Ω' })
await page.mouse.move(720, 40)
await page.waitForTimeout(1500)
await page.locator('.success-modal').waitFor({ state: 'visible', timeout: 5000 })
const secondModal = await page.locator('.success-modal').innerText()
if (!/completado/i.test(secondModal) || !/no la quemes/i.test(secondModal)) {
  throw new Error(`El modal de victoria no muestra el reto 2: ${secondModal}`)
}
await page.locator('.success-modal').getByRole('button', { name: 'Seguir en este reto' }).click()

const status = await page.locator('.statusbar').innerText()
const match = status.match(/Corriente\s+([\d.]+)\s*A/)
const amps = match ? Number(match[1]) : NaN
if (!(amps > 0.28 && amps < 0.32)) {
  throw new Error(`La corriente no es la esperada: ${status}`)
}

await tool('Seleccionar')
await page.mouse.click(cell(10, 4).x, cell(10, 4).y)
const inspector = (await page.locator('.inspector').innerText()).toLowerCase()
if (!inspector.includes('lámpara')) throw new Error('El inspector no muestra la lámpara')
if (!inspector.includes('brillo')) throw new Error('El inspector no muestra el brillo')

await page.screenshot({ path: `${OUT}/03-circuito-seguro.png` })

const secondPanel = await page.locator('.challenge').innerText()
if (!secondPanel.match(/reto completado/i)) throw new Error('El reto 2 no se completó')

// El tablero del reto se guarda al ir al taller y se restaura al volver.
const attemptsBeforeWorkshop = await page.evaluate(() => {
  const study = JSON.parse(localStorage.getItem('corriente.study.v2') ?? '{}')
  return study.attempts?.length ?? 0
})
await page.getByRole('button', { name: 'Taller', exact: true }).click()
await page.waitForTimeout(250)
const workshopIntro = await page.locator('.workshop').innerText()
if (!/taller/i.test(workshopIntro)) throw new Error('El taller no se abrió')

await page.getByRole('button', { name: 'Retos', exact: true }).click()
await page.waitForTimeout(300)
const restoredAttempts = await page.evaluate(() => {
  const study = JSON.parse(localStorage.getItem('corriente.study.v2') ?? '{}')
  return study.attempts?.length ?? 0
})
if (restoredAttempts !== attemptsBeforeWorkshop) {
  throw new Error(
    `Restaurar el reto contó un intento: ${attemptsBeforeWorkshop} -> ${restoredAttempts}`,
  )
}
const savedChallenge = await page.evaluate(() => {
  const store = JSON.parse(localStorage.getItem('corriente.challenges.v1') ?? '{}')
  return store.boards?.['no-la-quemes'] ?? null
})
if (!savedChallenge?.cells?.some((cell) => cell?.kind === 'battery')) {
  throw new Error(`El tablero del reto no se restauró: ${JSON.stringify(savedChallenge)}`)
}
const restoredPanel = await page.locator('.challenge').innerText()
if (!/reto completado/i.test(restoredPanel)) {
  throw new Error('El panel no recuerda que el reto estaba completado')
}
if ((await page.locator('.success-modal').count()) !== 0) {
  throw new Error('El modal de victoria no debería reabrirse al restaurar')
}

// Reiniciar limpia el tablero guardado y empieza un intento nuevo.
await page.getByRole('button', { name: 'Reiniciar', exact: true }).click()
await page.waitForTimeout(300)
const clearedChallenge = await page.evaluate(() => {
  const store = JSON.parse(localStorage.getItem('corriente.challenges.v1') ?? '{}')
  return store.boards?.['no-la-quemes'] ?? null
})
if (clearedChallenge !== null) {
  throw new Error(`Reiniciar no borró el tablero guardado: ${JSON.stringify(clearedChallenge)}`)
}
const restartedAttempts = await page.evaluate(() => {
  const study = JSON.parse(localStorage.getItem('corriente.study.v2') ?? '{}')
  return study.attempts?.length ?? 0
})
if (restartedAttempts !== restoredAttempts + 1) {
  throw new Error(
    `Reiniciar no contó un intento nuevo: ${restoredAttempts} -> ${restartedAttempts}`,
  )
}

// Taller: el reto 2 deja el kit completo y el circuito estable produce chispas.
await page.getByRole('button', { name: 'Taller', exact: true }).click()
await page.waitForTimeout(250)

await buildLoop({ name: 'Resistencia', x: 7, y: 4, preset: '20Ω' })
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

// Reto 7: la pista debe explicar el concepto con esquema, no solo la solución.
await page.goto(`${URL}?reto=7`, { waitUntil: 'networkidle' })
await page.waitForTimeout(300)
await page.locator('.hint summary').click()
const hint = (await page.locator('.hint').innerText()).toLowerCase()
if (!hint.includes('dos caminos')) throw new Error('La pista del reto 7 no explica el concepto')
const diagram = await page.locator('.hint-diagram').innerText()
if (!diagram.includes('interruptor') || !diagram.includes('pila')) {
  throw new Error('El esquema de la pista del reto 7 no se renderiza')
}
await page.screenshot({ path: `${OUT}/04-pista-reto-7.png` })

// Reto 8: divisor 220/100 con la sonda en el punto medio.
await page.goto(`${URL}?reto=8`, { waitUntil: 'networkidle' })
await page.waitForTimeout(300)

await place('Pila', 4, 4)
await tool('Resistencia')
await page.getByRole('button', { name: '100Ω', exact: true }).click()
await page.mouse.click(cell(7, 4).x, cell(7, 4).y)
await tool('Resistencia')
await page.getByRole('button', { name: '220Ω', exact: true }).click()
await page.mouse.click(cell(10, 4).x, cell(10, 4).y)
await tool('Cable')
await drag([5, 4], [6, 4])
await drag([8, 4], [9, 4])
await drag([11, 4], [12, 4])
await drag([12, 4], [12, 7])
await drag([12, 7], [3, 7])
await drag([3, 7], [3, 4])
await page.mouse.move(720, 40)
await page.waitForTimeout(400)

await tool('Sonda')
await page.mouse.click(cell(9, 4).x, cell(9, 4).y)
await page.waitForTimeout(1500)

const probeRow = await page.locator('.probe-readout').innerText()
const probeValue = probeRow.match(/([\d.]+)\s*V/)
if (!probeValue) throw new Error(`La sonda no muestra lectura: ${probeRow}`)
if (!/pila/i.test(probeRow) || !/mA/.test(probeRow)) {
  throw new Error(`La sonda no muestra la corriente de la pila: ${probeRow}`)
}
const volts = Number(probeValue[1])
if (!(volts > 2.7 && volts < 3.3)) {
  throw new Error(`La sonda no está en la ventana del divisor: ${probeRow}`)
}

const sixthPanel = await page.locator('.challenge').innerText()
if (!sixthPanel.match(/reto completado/i)) throw new Error('El reto 8 no se completó')
await page.screenshot({ path: `${OUT}/05-divisor.png` })

// Panel de datos: se abre desde el modal de cierre de la era 0.
await page.locator('.success-modal').waitFor({ state: 'visible', timeout: 5000 })
await page.locator('.success-modal').getByRole('button', { name: /Terminar y enviar datos/ }).click()
await page.waitForTimeout(250)
const dataText = (await page.locator('.data-panel').innerText()).toLowerCase()
if (!dataText.includes('primer') || !dataText.includes('aha')) {
  throw new Error('El panel no muestra el tiempo del primer «aha»')
}
if (!dataText.includes('el divisor')) throw new Error('La tabla no incluye El divisor')
if (!dataText.includes('taller') || !dataText.includes('patente')) {
  throw new Error('El panel no muestra las métricas del bucle')
}
const retosMetric = await page
  .locator('.data-metric')
  .filter({ hasText: /retos/i })
  .innerText()
if (!/3\s*\/\s*9/i.test(retosMetric)) {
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
if ((await page.locator('.intro-screen').count()) !== 1) {
  throw new Error('Borrar datos no volvió a mostrar la presentación')
}
await dismissIntro(page)
await dismissTour(page)
const clearedPanel = await page.locator('.challenge').innerText()
if (!clearedPanel.toLowerCase().includes('primer contacto')) {
  throw new Error(`Borrar datos no reinició la partida: ${clearedPanel}`)
}

// Tablet: orden de lectura, zoom y colocación directa con rotación al segundo toque.
const tabletContext = await browser.newContext({ ...devices['iPad Pro 11'] })
const tablet = await tabletContext.newPage()
tablet.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
tablet.on('pageerror', (err) => errors.push(String(err)))
await tablet.goto(`${URL}?taller=1&chispas=300`, { waitUntil: 'networkidle' })
await tablet.waitForTimeout(600)
await dismissIntro(tablet)
await dismissTour(tablet)

const order = await tablet.evaluate(() => {
  const top = (selector) => {
    const element = document.querySelector(selector)
    return element ? element.getBoundingClientRect().top + window.scrollY : null
  }
  return {
    workshop: top('.workshop'),
    stage: top('.stage'),
    palette: top('.palette'),
  }
})
if (
  order.workshop == null ||
  order.stage == null ||
  order.palette == null ||
  !(order.workshop < order.stage && order.stage < order.palette)
) {
  throw new Error(`El orden en tablet no es instrucciones, tablero, piezas: ${JSON.stringify(order)}`)
}
if ((await tablet.locator('.rotate-hint').count()) !== 1) {
  throw new Error('No aparece el aviso de orientación en tablet')
}
if ((await tablet.locator('.board-tools-value').innerText()).trim() !== '1×') {
  throw new Error('El tablero en tablet no arranca a 1×')
}
if ((await tablet.locator('.panel-toggle').count()) !== 0) {
  throw new Error('La tablet no debería tener el dock móvil')
}

await tablet.getByRole('button', { name: 'Lámpara', exact: true }).click()
const tabletFrame = tablet.locator('.board-scroll')
await tabletFrame.scrollIntoViewIfNeeded()
await tablet.waitForTimeout(250)
const tapTabletCell = async (x, y) => {
  const box = await tablet.locator('canvas.board').boundingBox()
  if (!box) throw new Error('El tablero en tablet no tiene caja visible')
  await tablet.touchscreen.tap(
    box.x + ((x + 0.5) * box.width) / BOARD_W,
    box.y + ((y + 0.5) * box.height) / BOARD_H,
  )
}
const tabletCell = async (x, y) => {
  return tablet.evaluate(({ x, y }) => {
    const raw = localStorage.getItem('corriente.workshop.v1')
    if (!raw) return null
    const data = JSON.parse(raw)
    return data.board?.cells?.[y * data.board.w + x] ?? null
  }, { x, y })
}
await tapTabletCell(7, 7)
await tablet.waitForTimeout(1900)
const placedOnTablet = await tabletCell(7, 7)
if (placedOnTablet?.kind !== 'lamp' || placedOnTablet?.rot !== 0) {
  throw new Error(`La tablet no colocó la lámpara al primer toque: ${JSON.stringify(placedOnTablet)}`)
}
await tapTabletCell(7, 7)
await tablet.waitForTimeout(1900)
const rotatedOnTablet = await tabletCell(7, 7)
if (rotatedOnTablet?.kind !== 'lamp' || rotatedOnTablet?.rot !== 1) {
  throw new Error(`El segundo toque no rotó la lámpara: ${JSON.stringify(rotatedOnTablet)}`)
}
if ((await tablet.locator('.place-preview').count()) !== 0) {
  throw new Error('La vista previa táctil debería haber desaparecido')
}
await tablet.screenshot({ path: `${OUT}/16-tablet-tactil.png`, fullPage: true })
await tabletContext.close()

// Teléfono: grid arriba y dock inferior con navegación y tarjetas.
const phoneContext = await browser.newContext({ ...devices['iPhone 13'] })
const phone = await phoneContext.newPage()
phone.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
phone.on('pageerror', (err) => errors.push(String(err)))
await phone.addInitScript(() => {
  localStorage.setItem(
    'corriente.progress.v1',
    JSON.stringify({ version: 1, unlocked: 5, lastIndex: 0, best: {} }),
  )
})
await phone.goto(`${URL}?taller=1&chispas=300`, { waitUntil: 'networkidle' })
await phone.waitForTimeout(500)
await dismissIntro(phone)
await dismissTour(phone)

if ((await phone.locator('.mobile-app').count()) !== 1) {
  throw new Error('El teléfono no usa el shell móvil')
}
if ((await phone.locator('.topbar').count()) !== 0) {
  throw new Error('El shell móvil no debe mostrar la barra superior de escritorio')
}
if ((await phone.locator('canvas.board').count()) !== 1) {
  throw new Error('El teléfono no montó el tablero')
}
if ((await phone.locator('.board-zoom-overlay').count()) !== 1) {
  throw new Error('El teléfono no tiene el control de zoom sobre el grid')
}
if ((await phone.locator('.board-tools').count()) !== 0) {
  throw new Error('El teléfono no debe reservar una fila para el zoom')
}
const navLabels = await phone.locator('.mobile-nav-item').allInnerTexts()
if (navLabels.length !== 5) {
  throw new Error(`La barra inferior no tiene 5 secciones: ${JSON.stringify(navLabels)}`)
}
const navOrder = navLabels.map((label) => label.replace(/\s+/g, ' ').trim()).join(' | ')
if (!/Reto.*Piezas.*Ruta.*Taller.*Más/.test(navOrder)) {
  throw new Error(`El orden de la barra inferior es incorrecto: ${navOrder}`)
}
const activeTab = (await phone.locator('.mobile-nav-item.is-active').innerText()).trim()
if (!/taller/i.test(activeTab)) {
  throw new Error(`El dock no arranca en Taller: ${activeTab}`)
}
const dockBefore = await phone.locator('.mobile-dock').boundingBox()
if (!dockBefore) throw new Error('No se encontró el dock móvil')
const viewport = await phone.evaluate(() => innerHeight)
if (dockBefore.height < viewport * 0.25 || dockBefore.height > viewport * 0.35) {
  throw new Error(`El dock no arranca entre 25 % y 35 %: ${dockBefore.height}/${viewport}`)
}
await phone.locator('.mobile-dock-head').click()
await phone.waitForTimeout(250)
const dockExpanded = await phone.locator('.mobile-dock').boundingBox()
if (!dockExpanded || dockExpanded.height < viewport * 0.45) {
  throw new Error(`El dock no se expande al 50 %: ${JSON.stringify(dockExpanded)}`)
}
await phone.locator('.mobile-dock-head').click()
await phone.waitForTimeout(250)

// Cambio de modo desde la barra inferior.
await phone.getByRole('button', { name: 'Reto', exact: true }).click()
await phone.waitForTimeout(300)
if (!/reto/i.test((await phone.locator('.mobile-nav-item.is-active').innerText()).trim())) {
  throw new Error('La pestaña Reto no se activó')
}
if ((await phone.locator('.mobile-dock-title').innerText()).trim() !== 'Primer contacto') {
  throw new Error('La cabecera del dock no muestra el título del reto')
}
if ((await phone.locator('.mobile-dock-status').innerText()).trim() !== 'Cierra el circuito') {
  throw new Error('La cabecera del dock no muestra el tagline del reto')
}
await phone.getByRole('button', { name: 'Taller', exact: true }).click()
await phone.waitForTimeout(300)

// Piezas: la paleta vive dentro del dock.
await phone.getByRole('button', { name: 'Piezas', exact: true }).click()
await phone.waitForTimeout(200)
if ((await phone.locator('.mobile-dock .palette').count()) !== 1) {
  throw new Error('La paleta no está en el dock de Piezas')
}
await phone.getByRole('button', { name: 'Lámpara', exact: true }).click()

const phoneCell = async (x, y) => {
  return phone.evaluate(({ x, y }) => {
    const raw = localStorage.getItem('corriente.workshop.v1')
    if (!raw) return null
    const data = JSON.parse(raw)
    return data.board?.cells?.[y * data.board.w + x] ?? null
  }, { x, y })
}
const tapPhoneCell = async (x, y) => {
  await phone.locator('.board-scroll').scrollIntoViewIfNeeded()
  await phone.locator('.board-scroll').evaluate((el) => {
    el.scrollLeft = 0
    el.scrollTop = 0
  })
  const box = await phone.locator('canvas.board').boundingBox()
  if (!box) throw new Error('El tablero del teléfono no tiene caja visible')
  await phone.touchscreen.tap(
    box.x + ((x + 0.5) * box.width) / BOARD_W,
    box.y + ((y + 0.5) * box.height) / BOARD_H,
  )
}
await tapPhoneCell(2, 2)
await phone.waitForTimeout(1900)
const phoneLamp = await phoneCell(2, 2)
if (phoneLamp?.kind !== 'lamp' || phoneLamp?.rot !== 0) {
  throw new Error(`El teléfono no colocó la lámpara al toque: ${JSON.stringify(phoneLamp)}`)
}
await tapPhoneCell(2, 2)
await phone.waitForTimeout(1900)
const phoneLampRotated = await phoneCell(2, 2)
if (phoneLampRotated?.kind !== 'lamp' || phoneLampRotated?.rot !== 1) {
  throw new Error(`El segundo toque no rotó la lámpara en el teléfono: ${JSON.stringify(phoneLampRotated)}`)
}

// Resistencia: la fila se expande y configura la próxima pieza.
await phone.getByRole('button', { name: /Resistencia/ }).click()
await phone.waitForTimeout(200)
if ((await phone.locator('.mobile-dock .tool-config').count()) !== 1) {
  throw new Error('La fila de Resistencia no se expandió en Piezas')
}
await phone.getByRole('button', { name: '220Ω', exact: true }).click()
await tapPhoneCell(6, 2)
await phone.waitForTimeout(1900)
const phoneResistor = await phoneCell(6, 2)
if (phoneResistor?.kind !== 'resistor' || phoneResistor?.value !== 220) {
  throw new Error(`La resistencia no usó el valor configurado: ${JSON.stringify(phoneResistor)}`)
}

// Interruptor: Interruptor rota, Seleccionar abre/cierra.
await phone.getByRole('button', { name: 'Interruptor', exact: true }).click()
await tapPhoneCell(4, 2)
await phone.waitForTimeout(1900)
let phoneSwitch = await phoneCell(4, 2)
if (phoneSwitch?.kind !== 'switch' || phoneSwitch?.closed !== true) {
  throw new Error(`El interruptor no se colocó cerrado: ${JSON.stringify(phoneSwitch)}`)
}
const switchRot = phoneSwitch.rot
await phone.getByRole('button', { name: 'Seleccionar', exact: true }).click()
await tapPhoneCell(4, 2)
await phone.waitForTimeout(1900)
phoneSwitch = await phoneCell(4, 2)
if (phoneSwitch?.closed !== false || phoneSwitch?.rot !== switchRot) {
  throw new Error(`Seleccionar no abrió el interruptor sin rotarlo: ${JSON.stringify(phoneSwitch)}`)
}
await phone.getByRole('button', { name: 'Interruptor', exact: true }).click()
await tapPhoneCell(4, 2)
await phone.waitForTimeout(1900)
phoneSwitch = await phoneCell(4, 2)
if (phoneSwitch?.rot === switchRot || phoneSwitch?.closed !== false) {
  throw new Error(`Interruptor no rotó sin accionar: ${JSON.stringify(phoneSwitch)}`)
}

// El Inspector aparece como overlay del tablero, no como pestaña.
if ((await phone.locator('.inspector-overlay').count()) !== 1) {
  throw new Error('El inspector no está como overlay del tablero')
}
if ((await phone.locator('.inspector-overlay .inspector').count()) !== 1) {
  throw new Error('El inspector no muestra el componente seleccionado')
}

// La Ruta es una pantalla completa, no un panel del dock.
await phone.getByRole('button', { name: 'Ruta', exact: true }).click()
await phone.waitForTimeout(200)
if ((await phone.locator('.route-screen .development').count()) !== 1) {
  throw new Error('La ruta de desarrollo no se abre como pantalla completa')
}
await phone.getByRole('button', { name: 'Cerrar ruta' }).click()
await phone.waitForTimeout(150)

// El panel de datos se abre desde Más y se puede desplazar hasta el final.
await phone.getByRole('button', { name: 'Más', exact: true }).click()
await phone.waitForTimeout(200)
await phone.getByRole('button', { name: /Datos del playtest/ }).click()
await phone.waitForTimeout(300)
const panelBefore = await phone.evaluate(() => {
  const panel = document.querySelector('.data-panel')
  const rect = panel.getBoundingClientRect()
  return {
    client: panel.clientHeight,
    scroll: panel.scrollHeight,
    bottom: rect.bottom,
    inner: innerHeight,
  }
})
if (panelBefore.bottom > panelBefore.inner + 1) {
  throw new Error(`El panel de datos se sale del viewport: ${JSON.stringify(panelBefore)}`)
}
if (panelBefore.scroll <= panelBefore.client) {
  throw new Error('El panel de datos no tiene contenido desplazable en móvil')
}
await phone.locator('.data-panel').evaluate((panel) => {
  panel.scrollTop = panel.scrollHeight
})
await phone.waitForTimeout(200)
const footerVisible = await phone.evaluate(() => {
  const footer = document.querySelector('.data-actions').getBoundingClientRect()
  return footer.bottom <= innerHeight + 1 && footer.top >= 0
})
if (!footerVisible) {
  throw new Error('No se puede hacer scroll hasta las acciones del panel de datos')
}
await phone.getByRole('button', { name: 'Cerrar', exact: true }).click()
await phone.waitForTimeout(200)

// Solo se permite una pila: la segunda colocación avisa con un modal de 5 s.
await phone.getByRole('button', { name: 'Piezas', exact: true }).click()
await phone.waitForTimeout(200)
await phone.getByRole('button', { name: 'Pila', exact: true }).click()
await tapPhoneCell(5, 4)
await phone.waitForTimeout(1900)
await tapPhoneCell(6, 4)
await phone.locator('.battery-limit-modal').waitFor({ state: 'visible', timeout: 2000 })
const batteryModalText = (await phone.locator('.battery-limit-modal').innerText()).toLowerCase()
if (!batteryModalText.includes('solo se permite una batería')) {
  throw new Error(`El aviso de fuente única no es claro: ${batteryModalText}`)
}
const batteryCount = await phone.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem('corriente.workshop.v1') ?? '{}')
  return (raw.board?.cells ?? []).filter((cell) => cell?.kind === 'battery').length
})
if (batteryCount !== 1) {
  throw new Error(`Se colocó más de una pila: ${batteryCount}`)
}
await phone.locator('.battery-limit-modal').waitFor({ state: 'hidden', timeout: 7000 })

const batteryBeforeRotate = await phoneCell(5, 4)
await tapPhoneCell(5, 4)
await phone.waitForTimeout(1900)
const batteryAfterRotate = await phoneCell(5, 4)
if (batteryAfterRotate?.rot === batteryBeforeRotate?.rot) {
  throw new Error(`La pila existente no se pudo rotar: ${JSON.stringify(batteryBeforeRotate)}`)
}

await phone.getByRole('button', { name: 'Taller', exact: true }).click()
await phone.waitForTimeout(200)
await phone.screenshot({ path: `${OUT}/19-movil.png` })
await phoneContext.close()


// Fundación Era 1: transistor en taller de desarrollo.
const devContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const dev = await devContext.newPage()
dev.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
dev.on('pageerror', (err) => errors.push(String(err)))
await dev.goto(`${URL}?taller=1&era1=1&chispas=300`, { waitUntil: 'networkidle' })
await dev.waitForTimeout(400)
await dismissIntro(dev)
await dismissTour(dev)
if ((await dev.getByRole('button', { name: /Transistor/ }).count()) !== 1) {
  throw new Error('La herramienta Transistor no está disponible en el taller de desarrollo')
}
await dev.getByRole('button', { name: /Transistor/ }).click()
const devBox = await dev.locator('canvas.board').boundingBox()
if (!devBox) throw new Error('El tablero de desarrollo no tiene caja')
await dev.mouse.click(devBox.x + devBox.width / 2, devBox.y + devBox.height / 2)
await dev.waitForTimeout(300)
const inspectorText = await dev.locator('.inspector').innerText()
if (!/transistor/i.test(inspectorText) || !/tensi[oó]n b-e/i.test(inspectorText)) {
  throw new Error(`El inspector no muestra el transistor: ${inspectorText}`)
}
await dev.screenshot({ path: `${OUT}/20-era1-transistor.png` })
await devContext.close()


// Ruta funcional: patente, nodo Transistor, entrada y vuelta de era.
const eraContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const era = await eraContext.newPage()
era.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
era.on('pageerror', (err) => errors.push(String(err)))
await era.goto(`${URL}?taller=1&chispas=300`, { waitUntil: 'networkidle' })
await era.waitForTimeout(400)
await dismissIntro(era)
await dismissTour(era)
await era.getByRole('button', { name: /Patentar y reiniciar/ }).click()
await era.locator('.prestige-modal').waitFor({ state: 'visible', timeout: 3000 })
await era.locator('.prestige-modal').getByRole('button', { name: /Seguir en el taller/ }).click()
await era.getByRole('button', { name: 'Ruta', exact: true }).click()
await era.getByRole('button', { name: /Desbloquear/ }).click()
await era.getByRole('button', { name: 'Entrar a Era 1' }).click()
await era.waitForTimeout(400)
if (!/Era 1 · Transistor/i.test(await era.locator('.era-chip').innerText())) {
  throw new Error('La entrada a Era 1 no actualizó el chip de era')
}
if ((await era.locator('.challenge h2').innerText()).trim() !== 'El grifo') {
  throw new Error('La Era 1 no abrió el reto El grifo')
}
if ((await era.getByRole('button', { name: /Transistor/ }).count()) < 1) {
  throw new Error('La paleta de Era 1 no ofrece el transistor')
}
await era.screenshot({ path: `${OUT}/21-era1-entrada.png` })
await era.getByRole('button', { name: 'Ruta', exact: true }).click()
await era.getByRole('button', { name: 'Volver a Era 0' }).click()
await era.waitForTimeout(350)
if (!/Era 0 · Electricidad/i.test(await era.locator('.era-chip').innerText())) {
  throw new Error('No se pudo volver a Era 0 desde la Ruta')
}
await eraContext.close()

await browser.close()

if (errors.length) {
  console.error('Errores de consola:\n' + errors.join('\n'))
  process.exit(1)
}
console.log(
  'OK: retos, taller, patente, tablet, móvil, tour, dock, sonda, panel de datos, encuesta, JSON, persistencia, reset, transistor y Era 1 verificados.',
)
