# CORRIENTE

Prototipo jugable de un incremental de ingeniería: de un electrón a una instrucción.
Esta primera entrega cubre la **era 0 (electricidad)**: circuitos básicos, ley de Ohm y el
primer paso hacia la lógica.

## Qué hay

- Simulación eléctrica real en el navegador: red resistiva resuelta por análisis nodal
  modificado, con pila no ideal, lámparas con inercia térmica y resistencias que se calientan.
- Lámparas que se funden si las exiges por encima de su potencia nominal.
- Tablero de rejilla con cables ortogonales, pila, lámpara, resistencia, interruptor y sonda
  de medida.
- Seis retos con validación objetiva sobre el comportamiento del circuito (no hay una
  solución única).
- **Taller incremental**: cada lámpara estable produce chispas ✦, con dos líneas de mejora
  (Filamento y Reflector) y una **patente** que reinicia la run y da +20 % permanente.
- Progreso persistente (retos y taller) y panel de datos de playtest con encuesta y
  exportación a JSON.
- Estética retro-futurista de garaje: fósforo verde, osciloscopio, plano técnico.
- Cero backend, cero dependencias de red en tiempo de ejecución.

## Arrancar

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`.

```bash
npm test      # 52 tests del solver, el motor, los retos, el estudio y el taller
npm run build # typecheck + build de producción
npm run e2e   # verificación en Chromium (requiere `npm run dev` en otra terminal)
npm run smoke # verifica el build de producción (requiere `npm run preview`)
npm run analyze # agrega los JSON de la carpeta playtest/
```

## Controles

| Acción | Cómo |
| --- | --- |
| Colocar componente | Elige en la paleta y haz clic en el tablero |
| Tender cable | Elige Cable y arrastra |
| Rotar | `R` o clic sobre el mismo componente |
| Borrar | Clic derecho, tecla `0` o `Supr` |
| Abrir/cerrar interruptor | Clic sobre él |
| Atajos de paleta | `1` seleccionar, `2` cable, `3` pila, `4` lámpara, `5` resistencia, `6` interruptor, `7` sonda, `0` borrar |
| Medir una tensión | Elige Sonda y haz clic sobre un cable |
| Reparar lámparas fundidas | Botón **Reparar** |

En móvil y tableta el orden de lectura es **instrucciones, tablero, piezas, inspector**. El
tablero arranca con zoom 2× y se puede alejar o acercar; con zoom hay que arrastrarlo para
desplazarse. Para colocar una pieza, toca una celda: verás una vista previa con su orientación
y los botones **Colocar**, **Girar** y **Cancelar**. Un segundo toque en la misma celda también
confirma. En horizontal el tablero gana espacio y el aviso de orientación desaparece.

En desarrollo, `?reto=6` abre ese reto directamente para probarlo sin desbloquear la
secuencia. `?taller=1&chispas=300` abre el taller con 300 chispas para probar compras y
patente. Ambos atajos se ignoran en el build de producción.

## El bucle incremental

El taller se desbloquea al completar el reto 1. Es un tablero libre y persistente que sigue
produciendo mientras estás en él:

- **Chispa ✦**: una lámpara a su tensión nominal (3 V, 0,3 A, 0,9 W) produce 1 ✦/s.
  Sobrecargarla no da más: el exceso solo la calienta y la funde.
- **Mejoras**: Filamento (×1,25 por nivel, 3 niveles) y Reflector (×1,15 por nivel, 2
  niveles). Multiplican la producción de todo el tablero; no sustituyen el diseño.
- **Patente**: al producir 300 ✦ en una run se puede patentar. Reinicia chispas y mejoras,
  conserva el tablero y suma +20 % permanente por patente. La primera patente abre el
  expediente de la era 1 (transistor).
- La producción se pausa mientras estás en un reto. El progreso offline no entra en esta
  capa.
- Los retos dan chispas una sola vez (+5, +15, +30, +50, +80 y +120) y desbloquean
  interruptor y sonda para el taller.

## Playtest

El juego guarda el progreso en `localStorage` y retoma el último modo (retos o taller) al
recargar. El botón **Datos** de la barra superior abre el panel del playtest:

- tiempo hasta el primer brillo («aha»), hasta la primera victoria y hasta el taller;
- primera producción, primera mejora y primera patente, con el total de compras;
- retos completados, lámparas fundidas, pistas abiertas y reinicios;
- tabla por reto con intentos, mejor tiempo, mediana, fundidas y pistas;
- encuesta de claridad y ganas de seguir a la era 1;
- **Descargar JSON** y **Copiar** para sacar los datos del navegador;
- **Borrar datos**, que limpia estudio, progreso y taller para el siguiente tester.

Todo vive en el navegador: no hay red ni backend. Cada tester genera un estudio con un id
anónimo, eventos, intentos y su encuesta.

### Protocolo de 5 testers

1. `npm run build` y publica `dist/` en cualquier hosting estático (Vercel, Netlify, GitHub
   Pages). El build usa rutas relativas, así que funciona igual en la raíz o en un
   subdirectorio. `npm run smoke` comprueba el `dist/` publicado con `npm run preview`.
2. Pasa el enlace a 5 personas con una consigna corta: 10-15 minutos, jugar sin ayuda y
   rellenar la encuesta al final.
3. Pídeles que pulsen **Datos → Descargar JSON** y te manden el archivo.
4. Guarda los archivos en `playtest/` y ejecuta `npm run analyze`. También puedes pasar
   rutas sueltas: `node scripts/analyze-playtest.mjs ~/descargas/*.json`.
5. Mira: tiempo del primer «aha», si el reto 2 se resuelve sin abrir la pista, cuántos
   funden una lámpara a propósito, cuántos entran al taller y cuántos llegan a patentar.

El JSON exportado contiene `context` (idioma, zona horaria, viewport y user agent), `events`
(cronología, incluidos `workshop_enter`, `production_start`, `upgrade_buy` y `prestige`),
`attempts` (una entrada por visita a un reto) y `survey`.

## Los seis retos

1. **Primer contacto** — cerrar el circuito. La lámpara brilla… y se funde: eso abre el reto 2.
2. **No la quemes** — bajar 9 V a 3 V con una resistencia en serie (ley de Ohm y potencia).
3. **Dos bocas** — dos lámparas en serie con un presupuesto de corriente de 0,5 A.
4. **Control remoto** — un interruptor que enciende y apaga sin fundir la lámpara.
5. **Día y noche** — dos niveles de brillo con un interruptor que desvía una resistencia.
6. **El divisor** — dos resistencias en serie reparten los 9 V. La sonda debe leer un tercio
   de la tensión sin que la pila entregue más de 50 mA: la primera «señal» del juego.

## Arquitectura

```
src/sim/        Motor puro (sin React, sin DOM)
  types.ts      Tablero, celdas y lecturas
  netlist.ts    Conectividad por terminales y construcción de la red
  solver.ts     Eliminación gaussiana con pivoteo
  engine.ts     Paso fijo, análisis nodal, modelo térmico y estados de fallo
src/game/       Retos como datos + validación + playtest + economía
  challenges.ts Retos y predicados de victoria
  workshop.ts   Modelo puro del taller: producción, compras, patente y serialización
  workshopStorage.ts Persistencia del taller en localStorage
  study.ts      Modelo puro del estudio: eventos, intentos y métricas
  telemetry.ts  Ciclo de sesión y almacenamiento en localStorage
  progress.ts   Progreso persistente y mejores tiempos
src/ui/         Canvas del tablero, paleta, inspector y paneles
  WorkshopPanel.tsx Producción, mejoras y patente
  PrestigeModal.tsx Cierre de run y aviso de la era 1
  DataPanel.tsx Panel del playtest, encuesta y exportación
src/App.tsx     Bucle de simulación (120 Hz), modos y orquestación de la UI
tests/          Solver, motor, retos, estudio, progreso y taller
scripts/        E2E en Chromium, smoke del build y agregador de JSON de playtest
```

### Modelo de simulación

- **Paso fijo de 1/120 s**, sin aleatoriedad: misma entrada, misma salida.
- **Análisis nodal modificado** sobre una matriz de conductancias. La pila se modela como
  equivalente Norton (fuente de corriente + resistencia interna), así que la matriz es
  simétrica y definida positiva.
- **Lámpara**: resistencia dependiente de la temperatura (`R = 2 Ω` en frío, `10 Ω` a
  potencia nominal) con constante térmica de 0,12 s. El brillo es la temperatura normalizada.
- **Quemado**: si la temperatura supera 1,8× durante 0,55 s, la lámpara pasa a circuito
  abierto. Es reversible con **Reparar**.
- **Cortocircuito**: se marca cuando la pila entrega más de 6 A.
- Los cables son conectividad pura (0 Ω); los componentes tienen dos terminales que solo
  conectan por sus lados activos.
- Cada lectura expone la **caída de tensión del componente** y la **tensión del nodo**
  respecto a la masa. La sonda lee esta última sobre un cable del circuito.

### Decisiones de esta iteración

- La simulación corre en el hilo principal (el solver tarda microsegundos con decenas de
  nodos). `src/sim` no toca el DOM, así que moverla a un Web Worker es un cambio local.
- **Progreso local** en `localStorage` (`corriente.progress.v1`): reto actual, desbloqueados
  y mejor tiempo por reto.
- **Taller local** en `localStorage` (`corriente.workshop.v1`): chispas, producción de la run,
  patentes, mejoras, recompensas cobradas, tablero y último modo. Al guardar se descarta el
  estado térmico: las lámparas vuelven sanas.
- **Estudio de playtest** en `localStorage` (`corriente.study.v2`): un id anónimo, eventos,
  intentos y encuesta. El panel **Datos** lo resume y lo exporta a JSON.
- Sin backend, sin cuentas y sin envío de datos: el tester decide cuándo descargar el archivo.
- La economía es **fina y física**: la producción sale de la potencia real de las lámparas y
  las mejoras multiplican esa base. No hay multiplicadores que trivialicen los retos.
- La patente es **suave**: conserva el tablero para que la segunda run empiece en segundos.
- Solo era 0 jugable. La era 1 (transistor) aparece como teaser tras la primera patente.

## Siguiente paso sugerido

Probar el bucle con 2 personas y ejecutar el protocolo de 5 testers. Mira el tiempo hasta el
primer «aha», el reto 2 sin pista, la entrada al taller, la primera mejora y la primera
patente. Con esos datos se decide si la capa fina basta para sostener la sesión de 15 minutos
o si hace falta más contenido antes de construir la era 1.
