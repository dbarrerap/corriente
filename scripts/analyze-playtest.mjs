/**
 * Agrega los JSON exportados desde el panel «Datos» del juego.
 *
 *   node scripts/analyze-playtest.mjs playtest/*.json
 *   node scripts/analyze-playtest.mjs            # lee playtest/*.json
 *
 * No necesita dependencias: el JSON ya trae eventos, intentos y encuesta.
 */
import { readdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

const CATALOG = [
  { id: 'primer-contacto', title: 'Primer contacto' },
  { id: 'no-la-quemes', title: 'No la quemes' },
  { id: 'dos-bocas', title: 'Dos bocas' },
  { id: 'control-remoto', title: 'Control remoto' },
  { id: 'dia-y-noche', title: 'Día y noche' },
  { id: 'el-divisor', title: 'El divisor' },
]

const inputs = process.argv.slice(2)
let files = inputs
if (files.length === 0) {
  const dir = 'playtest'
  if (existsSync(dir)) {
    files = (await readdir(dir))
      .filter((name) => name.endsWith('.json'))
      .map((name) => join(dir, name))
  }
}
if (files.length === 0) {
  console.error('Uso: node scripts/analyze-playtest.mjs <archivo.json> [...]')
  console.error('     (o coloca los JSON en la carpeta playtest/)')
  process.exit(1)
}

const studies = []
for (const file of files) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'))
    if (!data || data.version !== 2 || !Array.isArray(data.attempts)) {
      console.warn(`Aviso: ${basename(file)} no parece un estudio válido; se ignora.`)
      continue
    }
    studies.push({ file, data })
  } catch (error) {
    console.warn(`Aviso: no se pudo leer ${basename(file)} (${error.message}).`)
  }
}

if (studies.length === 0) {
  console.error('No hay estudios válidos que analizar.')
  process.exit(1)
}

const round1 = (n) => Math.round(n * 10) / 10
const median = (values) => {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
const mean = (values) =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length
const fmt = (value) => (value == null ? '—' : `${round1(value).toFixed(1)} s`)

const attemptsOf = (study, id) => study.attempts.filter((attempt) => attempt.challenge === id)
const completedOf = (study, id) =>
  attemptsOf(study, id).filter((attempt) => attempt.completed && attempt.seconds != null)

const firstAha = studies
  .map(({ data }) => data.events?.find((event) => event.type === 'first_lamp_lit')?.elapsed)
  .filter((value) => typeof value === 'number')
const firstWin = studies
  .map(({ data }) => data.events?.find((event) => event.type === 'challenge_complete')?.elapsed)
  .filter((value) => typeof value === 'number')
const firstWorkshop = studies
  .map(({ data }) => data.events?.find((event) => event.type === 'workshop_enter')?.elapsed)
  .filter((value) => typeof value === 'number')
const firstProduction = studies
  .map(({ data }) => data.events?.find((event) => event.type === 'production_start')?.elapsed)
  .filter((value) => typeof value === 'number')
const firstUpgrade = studies
  .map(({ data }) => data.events?.find((event) => event.type === 'upgrade_buy')?.elapsed)
  .filter((value) => typeof value === 'number')
const firstPatent = studies
  .map(({ data }) => data.events?.find((event) => event.type === 'prestige')?.elapsed)
  .filter((value) => typeof value === 'number')
const upgradeEvents = studies.flatMap(({ data }) =>
  (data.events ?? []).filter((event) => event.type === 'upgrade_buy'),
)
const patentEvents = studies.flatMap(({ data }) =>
  (data.events ?? []).filter((event) => event.type === 'prestige'),
)
const patentsByTester = studies.map(({ data }) => {
  const events = (data.events ?? []).filter((event) => event.type === 'prestige')
  return events.length ? Number(events[events.length - 1].data?.patents ?? 0) : 0
})
const testersWhoPatented = patentsByTester.filter((value) => value > 0).length
const reachedWorkshop = studies.filter(({ data }) =>
  (data.events ?? []).some((event) => event.type === 'workshop_enter'),
).length

const rows = CATALOG.map(({ id, title }) => {
  const attempts = studies.flatMap(({ data }) => attemptsOf(data, id))
  const winners = studies.map(({ data }) => completedOf(data, id)).filter((list) => list.length > 0)
  const bests = winners.map((list) => Math.min(...list.map((attempt) => attempt.seconds)))
  const allTimes = attempts.filter((attempt) => attempt.completed).map((attempt) => attempt.seconds)
  const testersHinted = studies.filter(({ data }) =>
    attemptsOf(data, id).some((attempt) => attempt.hints > 0),
  ).length
  return {
    title,
    testers: winners.length,
    hinted: testersHinted,
    best: allTimes.length ? Math.min(...allTimes) : null,
    medianBest: median(bests),
    burns: attempts.reduce((total, attempt) => total + (attempt.burns || 0), 0),
    restarts: attempts.filter((attempt) => attempt.outcome === 'restarted').length,
  }
})

const secondWinsClean = studies.filter(({ data }) => {
  const events = data.events ?? []
  const firstWin = events.find(
    (event) => event.type === 'challenge_complete' && event.challenge === 'no-la-quemes',
  )
  if (!firstWin) return false
  return !events.some(
    (event) =>
      event.type === 'hint_open' &&
      event.challenge === 'no-la-quemes' &&
      event.at <= firstWin.at,
  )
}).length
const testersWhoBurned = studies.filter(({ data }) =>
  data.attempts.some((attempt) => (attempt.burns || 0) > 0),
).length
const clarity = studies
  .map(({ data }) => data.survey?.clarity)
  .filter((value) => typeof value === 'number')
const fun = studies.map(({ data }) => data.survey?.fun).filter((value) => typeof value === 'number')

const total = studies.length
console.log('')
console.log(`CORRIENTE · playtest (${total} tester${total === 1 ? '' : 's'})`)
console.log('='.repeat(70))
console.log(`Primer «aha»: mediana ${fmt(median(firstAha))} · ${firstAha.filter((v) => v < 180).length}/${total} en < 3 min`)
console.log(`Primer reto:  mediana ${fmt(median(firstWin))}`)
console.log(`Taller:       ${reachedWorkshop}/${total} entraron · primera entrada mediana ${fmt(median(firstWorkshop))}`)
console.log(`Producción:   mediana ${fmt(median(firstProduction))} · primera mejora ${fmt(median(firstUpgrade))}`)
console.log(
  `Patente:      ${testersWhoPatented}/${total} patentaron · primera patente ${fmt(median(firstPatent))}` +
    ` · ${upgradeEvents.length} mejoras, ${patentEvents.length} patentes en total`,
)
console.log(`Reto 2 sin abrir la pista: ${secondWinsClean}/${total}`)
console.log(`Fundieron alguna lámpara: ${testersWhoBurned}/${total}`)
console.log('')
console.log(
  'Reto'.padEnd(20) +
    'Compl.'.padEnd(9) +
    'Pista'.padEnd(8) +
    'Mejor'.padEnd(10) +
    'Med. mejor'.padEnd(12) +
    'Fund.'.padEnd(7) +
    'Rein.',
)
console.log('-'.repeat(70))
for (const row of rows) {
  console.log(
    row.title.padEnd(20) +
      `${row.testers}/${total}`.padEnd(9) +
      `${row.hinted}/${total}`.padEnd(8) +
      fmt(row.best).padEnd(10) +
      fmt(row.medianBest).padEnd(10) +
      String(row.burns).padEnd(7) +
      String(row.restarts),
  )
}
console.log('')
console.log(
  `Encuesta: claridad ${clarity.length ? round1(mean(clarity)).toFixed(1) : '—'}/5` +
    ` · ganas de seguir ${fun.length ? round1(mean(fun)).toFixed(1) : '—'}/5` +
    ` (${clarity.length}/${total} respondieron)`,
)
console.log('')
console.log('Lectura rápida:')
console.log(`  · aha < 3 min: ${firstAha.filter((v) => v < 180).length}/${total}`)
console.log(`  · taller < 6 min: ${firstWorkshop.filter((v) => v < 360).length}/${total}`)
console.log(`  · patentaron: ${testersWhoPatented}/${total}`)
console.log(`  · reto 2 sin texto: ${secondWinsClean}/${total}`)
console.log(`  · quemaron a propósito: ${testersWhoBurned}/${total}`)
console.log('')
