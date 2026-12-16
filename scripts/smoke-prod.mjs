/**
 * Verificación del build de producción. No usa `?reto` ni el servidor de
 * desarrollo: sirve para comprobar que `dist/` funciona tal y como se publica.
 *
 *   npm run build
 *   npm run preview -- --port 4173
 *   npm run smoke
 */
import { chromium, devices } from 'playwright'

const URL = process.env.URL ?? 'http://localhost:4173/'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('pageerror', (err) => errors.push(String(err)))

await page.goto(URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
if ((await page.locator('.intro-screen').count()) !== 1) {
  throw new Error('No apareció la presentación inicial en producción')
}
await page.locator('.intro-screen').getByRole('button', { name: /Empezar|Volver al juego/ }).click()
await page.waitForTimeout(250)
if ((await page.locator('.tour-card').count()) !== 1) {
  throw new Error('El tour de la interfaz no aparece en producción')
}
await page.getByRole('button', { name: 'Saltar tour' }).click()
await page.waitForTimeout(200)
const title = await page.locator('.challenge h2').innerText()
if (title.trim() !== 'Primer contacto') throw new Error(`Título inesperado: ${title}`)

// El atajo de QA no debe existir en producción.
await page.goto(`${URL}?reto=8`, { waitUntil: 'networkidle' })
await page.waitForTimeout(300)
const deepTitle = await page.locator('.challenge h2').innerText()
if (deepTitle.trim() !== 'Primer contacto') {
  throw new Error(`?reto debería ignorarse en producción: ${deepTitle}`)
}

// Los atajos del taller tampoco deben existir en producción.
await page.goto(`${URL}?taller=1&chispas=300`, { waitUntil: 'networkidle' })
await page.waitForTimeout(300)
const seededTitle = await page.locator('.challenge h2').innerText()
if (seededTitle.trim() !== 'Primer contacto') {
  throw new Error(`?taller debería ignorarse en producción: ${seededTitle}`)
}
if ((await page.locator('.workshop').count()) !== 0) {
  throw new Error('El taller no debería abrirse en producción sin completar el reto 1')
}
if ((await page.locator('.resource-chip').count()) !== 0) {
  throw new Error('El recurso no debería existir antes de desbloquear el taller')
}
await page.goto(URL, { waitUntil: 'networkidle' })

const canvas = page.locator('canvas.board')
const box = await canvas.boundingBox()
if (!box) throw new Error('No se encontró el tablero')
const cell = (x, y) => ({
  x: box.x + ((x + 0.5) * box.width) / 15,
  y: box.y + ((y + 0.5) * box.height) / 15,
})
const tool = (name) => page.getByRole('button', { name: new RegExp(name) }).click()
async function drag(from, to) {
  const a = cell(...from)
  const b = cell(...to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  for (let i = 1; i <= 40; i++) {
    await page.mouse.move(a.x + ((b.x - a.x) * i) / 40, a.y + ((b.y - a.y) * i) / 40)
  }
  await page.mouse.up()
}

await tool('Pila')
await page.mouse.click(cell(4, 4).x, cell(4, 4).y)
await tool('Lámpara')
await page.mouse.click(cell(10, 4).x, cell(10, 4).y)
await tool('Cable')
await drag([5, 4], [9, 4])
await drag([11, 4], [12, 4])
await drag([12, 4], [12, 7])
await drag([12, 7], [3, 7])
await drag([3, 7], [3, 4])
await page.waitForTimeout(300)

const panel = await page.locator('.challenge').innerText()
if (!/reto completado/i.test(panel)) throw new Error('El reto 1 no se completó en producción')
await page.locator('.success-modal').waitFor({ state: 'visible', timeout: 5000 })
if ((await page.locator('.success-modal').count()) !== 1) {
  throw new Error('El modal de victoria no apareció en producción')
}

const stored = await page.evaluate(() => ({
  progress: JSON.parse(localStorage.getItem('corriente.progress.v2') ?? 'null'),
  study: JSON.parse(localStorage.getItem('corriente.study.v2') ?? 'null'),
}))
if (!stored.progress || stored.progress.unlocked < 1) {
  throw new Error(`Progreso no guardado: ${JSON.stringify(stored.progress)}`)
}
if (!stored.study || stored.study.version !== 2) throw new Error('Estudio no guardado')
const types = stored.study.events.map((event) => event.type)
if (!types.includes('session_start') || !types.includes('challenge_complete')) {
  throw new Error(`Eventos incompletos: ${types.join(',')}`)
}
if (!types.includes('first_lamp_lit')) throw new Error('Falta el primer brillo')

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(300)
const resumed = await page.locator('.challenge h2').innerText()
if (resumed.trim() !== 'No la quemes') throw new Error(`No retomó el reto 2: ${resumed}`)

const icon = await page.evaluate(async () => {
  const response = await fetch('./favicon.svg')
  return { ok: response.ok, type: response.headers.get('content-type') }
})
if (!icon.ok) throw new Error('El favicon no se sirve')

// El móvil entra directamente al shell con grid arriba y dock inferior.
const phoneContext = await browser.newContext({ ...devices['iPhone 13'] })
const phone = await phoneContext.newPage()
phone.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
phone.on('pageerror', (err) => errors.push(String(err)))
await phone.goto(URL, { waitUntil: 'networkidle' })
await phone.waitForTimeout(400)
if ((await phone.locator('.intro-screen').count()) !== 1) {
  throw new Error('El teléfono no ve la presentación inicial')
}
await phone.locator('.intro-screen').getByRole('button', { name: /Empezar|Volver al juego/ }).click()
await phone.waitForTimeout(250)
if ((await phone.locator('.tour-card').count()) !== 1) {
  throw new Error('El tour móvil no aparece en producción')
}
await phone.getByRole('button', { name: 'Saltar tour' }).click()
await phone.waitForTimeout(200)
if ((await phone.locator('.mobile-app').count()) !== 1) {
  throw new Error('El teléfono no usa el layout móvil en producción')
}
if ((await phone.locator('.topbar').count()) !== 0) {
  throw new Error('El layout móvil no debe mostrar la barra superior')
}
if ((await phone.locator('canvas.board').count()) !== 1) {
  throw new Error('El teléfono no monta el tablero en producción')
}
if ((await phone.locator('.mobile-nav-item').count()) !== 5) {
  throw new Error('La barra inferior móvil no tiene 5 secciones')
}
if (!/reto/i.test((await phone.locator('.mobile-nav-item.is-active').innerText()).trim())) {
  throw new Error('El dock móvil no arranca en el reto')
}
await phoneContext.close()

await browser.close()
if (errors.length) throw new Error(`Errores de consola:\n${errors.join('\n')}`)
console.log(
  'OK: build de producción, progreso, estudio, retoma, tour y móvil verificados.',
)
