# CORRIENTE

Prototipo jugable de un incremental de ingeniería: de un electrón a una instrucción.
Esta entrega cubre la **era 0 (electricidad)** completa y el primer vertical slice de la
**era 1 (transistor)**: El grifo. Está pensado para **escritorio, tablet y teléfono**, con un
tablero cuadrado que se adapta a la pantalla. En móvil usa un shell propio: grid arriba y
dock inferior de tarjetas con navegación.

## Qué hay

- Simulación eléctrica real en el navegador: red resistiva resuelta por análisis nodal
  modificado, con pila no ideal, lámparas con inercia térmica y resistencias que se calientan.
- Lámparas que se funden si las exiges por encima de su potencia nominal.
- Tablero cuadrado de **15×15** con cables ortogonales, pila, lámpara, resistencia,
  interruptor y sonda de medida. Se adapta a la altura en escritorio y al ancho en móvil.
- Seis retos con validación objetiva sobre el comportamiento del circuito (no hay una
  solución única). Al completar uno, un modal muestra tiempo, lámparas fundidas y recompensa,
  con el botón para pasar al siguiente reto.
- **Taller incremental**: cada lámpara estable produce chispas ✦, con dos líneas de mejora
  (Filamento y Reflector) y una **patente** que reinicia la run y da +20 % permanente.
- Progreso persistente (retos, tableros de reto y taller) y panel de datos de playtest con
  encuesta y exportación a JSON.
- Pantalla de presentación en el primer arranque: explica el objetivo de la era 0 y cómo
  empezar. Se puede reabrir con el botón **?** de la barra superior.
- **Tour de la interfaz**: tooltips con spotlight que recorren retos, componentes, espacio
  de trabajo e inspector. En móvil incluye Piezas, Ruta y Más. Se reabre desde **?**.
- Estética retro-futurista de garaje: fósforo verde, osciloscopio, plano técnico.
- Cero backend, cero dependencias de red en tiempo de ejecución.

## Arrancar

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`. La primera vez verás una presentación con el objetivo del juego;
después puedes reabrirla con el botón **?** de la barra superior.

```bash
npm test      # 77 tests del solver, el motor, los retos, el estudio, el taller, el transistor y los dispositivos
npm run build # typecheck + build de producción
npm run e2e   # verificación en Chromium (requiere `npm run dev` en otra terminal)
npm run smoke # verifica el build de producción (requiere `npm run preview`)
npm run analyze # agrega los JSON de la carpeta playtest/
```

## Controles

| Acción | Cómo |
| --- | --- |
| Colocar componente | Elige en la paleta y toca/haz clic en el tablero |
| Tender cable | Elige Cable y arrastra |
| Rotar | `R` o vuelve a tocar el mismo componente con su herramienta |
| Borrar | Clic derecho, tecla `0` o `Supr` |
| Abrir/cerrar interruptor | Con **Seleccionar**, toca el interruptor |
| Atajos de paleta | `1` seleccionar, `2` cable, `3` pila, `4` lámpara, `5` resistencia, `6` interruptor, `7` sonda, `0` borrar |
| Medir una tensión | Elige Sonda y haz clic sobre un cable |
| Reparar lámparas fundidas | Botón **Reparar** |
| Ver la presentación | Botón **?** en escritorio/tablet; pestaña **Más** en móvil |

En tablet el orden de lectura es **instrucciones, tablero, piezas, inspector**. El tablero
arranca a 1×; en teléfono arranca a 2× para que las celdas sean cómodas. Con zoom hay que
arrastrarlo para desplazarse. En horizontal el tablero gana espacio y el aviso de orientación
desaparece.

La sonda muestra la tensión del nodo y, cuando el reto tiene límite de consumo, también la
corriente que entrega la pila. En el reto 8 esto hace visible por qué un divisor de 20/10 Ω
da la tensión correcta pero consume demasiado.

La colocación es directa: **el primer toque coloca y el segundo, sobre la misma pieza, la
rota**. No hay vista previa. Para accionar un interruptor hay que elegir **Seleccionar**;
cualquier herramienta de componente solo coloca, rota o selecciona. La pila ya no cambia
automáticamente a Cable al colocarla.

Solo se admite **una pila por tablero**. Si intentas colocar una segunda, no se coloca y
aparece un aviso temporal de 5 segundos; la pila existente se puede seguir rotando o borrando.

En **Piezas**, la fila de Resistencia se expande para elegir el valor de la **próxima**
resistencia. Una resistencia ya colocada es inmutable: para cambiar su valor hay que borrarla
y colocar otra. El Inspector muestra el valor y las lecturas, pero es solo lectura: no permite
editar, rotar ni quitar desde el overlay.

En móvil el layout es distinto: la parte superior es solo el tablero y la inferior es un
**dock fijo** con tarjetas y navegación. El dock arranca al 30 % de la altura y se puede
expandir al 50 % tocando su cabecera; contiene las pestañas **Reto**, **Piezas**, **Ruta**,
**Taller** y **Más**. El zoom vive en un overlay compacto sobre la esquina superior derecha
del grid, sin ocupar una fila propia. En Reto, la cabecera muestra el título y el tagline del reto. La barra superior de escritorio no se muestra. La pestaña contextual cambia entre
Retos y Taller, y Datos, la guía, reparar y reiniciar viven en **Más**. En escritorio y tablet
se mantiene el layout anterior.

Al cerrar la presentación inicial aparece un **tour genérico de la interfaz** con tooltips
anclados a cada zona. En escritorio recorre retos y taller, componentes, espacio de trabajo e
inspector; en móvil añade las pestañas Piezas, Ruta y Más. No está atado a ningún reto:
se puede repetir en cualquier momento desde **? → Repetir tour**. También se puede saltar y
queda marcado como visto en `corriente.tour.v1`; borrar los datos lo reinicia.

En desarrollo, `?reto=8` abre ese reto directamente para probarlo sin desbloquear la
secuencia. `?taller=1&chispas=300` abre el taller con 300 chispas para probar compras y
patente. Ambos atajos se ignoran en el build de producción.

## Dispositivos

CORRIENTE funciona en **escritorio, tablet y teléfono**. `DeviceGate` clasifica el
dispositivo y elige el shell:

- **teléfono** → grid arriba y dock inferior;
- **tablet/escritorio** → layout de tres columnas y paneles laterales.

La clasificación de [`src/game/device.ts`](src/game/device.ts) también decide el zoom inicial
(2× en teléfono, 1× en tablet/escritorio). Un teléfono en horizontal sigue contando como
teléfono.

El tablero es cuadrado y se dimensiona así:

- en escritorio, la altura disponible manda: el lado nunca supera los 750 px;
- en tablet, cabe a 1× y se puede acercar con los controles;
- en teléfono, arranca a 2× y se desplaza en ambos ejes.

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
- **Borrar datos**, que limpia estudio, progreso, taller y tableros de reto, y vuelve a
  mostrar la presentación para el siguiente tester.

Todo vive en el navegador: no hay red ni backend. Cada tester genera un estudio con un id
anónimo, eventos, intentos y su encuesta.

### Protocolo de 5 testers

1. `npm run build` y publica `dist/` en cualquier hosting estático (Vercel, Netlify, GitHub
   Pages). El build usa rutas relativas, así que funciona igual en la raíz o en un
   subdirectorio. `npm run smoke` comprueba el `dist/` publicado con `npm run preview`.
2. Pasa el enlace a 5 personas con una consigna corta: 10-15 minutos, jugar sin ayuda y
   rellenar la encuesta al final. Pueden usar ordenador, tablet o teléfono; conviene anotar
   el dispositivo porque el layout cambia.
3. Pídeles que pulsen **Datos → Descargar JSON** y te manden el archivo.
4. Guarda los archivos en `playtest/` y ejecuta `npm run analyze`. También puedes pasar
   rutas sueltas: `node scripts/analyze-playtest.mjs ~/descargas/*.json`.
5. Mira: tiempo del primer «aha», si el reto 2 se resuelve sin abrir la pista, cuántos
   funden una lámpara a propósito, cuántos entran al taller y cuántos llegan a patentar.

El JSON exportado contiene `context` (idioma, zona horaria, viewport y user agent), `events`
(cronología, incluidos `workshop_enter`, `production_start`, `upgrade_buy` y `prestige`),
`attempts` (una entrada por visita a un reto) y `survey`.

## Los ocho retos de la Era 0

1. **Primer contacto** — cerrar el circuito. La lámpara se enciende… y se funde: eso abre el reto 2.
2. **No la quemes** — bajar 9 V a 3 V con una resistencia en serie (ley de Ohm y potencia).
3. **Dos bocas** — dos lámparas en serie con un presupuesto de corriente de 0,5 A.
4. **Control remoto** — un interruptor que enciende y apaga sin fundir la lámpara.
5. **Dos ramas** — dos lámparas en paralelo: la tensión es la misma y las corrientes se suman.
6. **Ramas independientes** — un interruptor en una sola rama; la otra sigue encendida.
7. **Día y noche** — dos niveles de brillo con un interruptor que desvía una resistencia.
8. **El divisor** — dos resistencias en serie reparten los 9 V. La sonda debe leer un tercio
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
  challengeStorage.ts Tableros de reto persistidos en localStorage
  study.ts      Modelo puro del estudio: eventos, intentos y métricas
  telemetry.ts  Ciclo de sesión y almacenamiento en localStorage
  progress.ts   Progreso persistente y mejores tiempos
  device.ts     Clasificación de dispositivo para elegir el shell
  tour.ts       Persistencia del tour de la interfaz
src/ui/         Canvas del tablero, paleta, inspector y paneles
  DeviceGate.tsx Elige el shell móvil o el de escritorio/tablet
  MobileDock.tsx Grid de tarjetas, pestañas y navegación inferior móvil
  IntroSplash.tsx Presentación y objetivo del primer arranque
  TourOverlay.tsx Tooltips y spotlight del tour genérico de la interfaz
  WorkshopPanel.tsx Producción, mejoras y patente
  PrestigeModal.tsx Cierre de run y aviso de la era 1
  DataPanel.tsx Panel del playtest, encuesta y exportación
src/App.tsx     Bucle de simulación (120 Hz), modos y orquestación de la UI
tests/          Solver, motor, retos, estudio, progreso, taller y dispositivos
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
- Los cables son conectividad pura (0 Ω); los componentes de dos terminales solo conectan por
  sus lados activos. El transistor de desarrollo usa tres terminales: base, colector y emisor.
- **Transistor (modelo A)**: la base detecta tensión sin consumir corriente. El colector-emisor
  conduce con `Vbe ≥ 0,65 V` y se abre por debajo de `0,50 V`; el solver itera el estado hasta
  converger.
- Cada lectura expone la **caída de tensión del componente** y la **tensión del nodo**
  respecto a la masa. La sonda lee esta última sobre un cable del circuito.

### Decisiones de esta iteración

- La simulación corre en el hilo principal (el solver tarda microsegundos con decenas de
  nodos). `src/sim` no toca el DOM, así que moverla a un Web Worker es un cambio local.
- **Progreso local** en `localStorage` (`corriente.progress.v2`): era activa, progreso y mejor
  tiempo por era, y nodos de la Ruta. Los datos v1 se migran a la Era 0 al cargar.
- **Taller local** en `localStorage` (`corriente.workshop.v1`): chispas, producción de la run,
  patentes, mejoras, recompensas cobradas, tablero y último modo. Al guardar se descarta el
  estado térmico: las lámparas vuelven sanas.
- **Tableros de reto** en `localStorage` (`corriente.challenges.v1`): un circuito saneado por
  reto. Se guarda con debounce, al completar y al cambiar de modo. Al entrar se restaura sin
  abrir un intento nuevo; el intento empieza con la primera edición o al pulsar **Reiniciar**.
  **Reiniciar** borra el tablero guardado de ese reto y cuenta un intento nuevo. Un reto ya
  completado se restaura mostrando el panel de completado, sin reabrir el modal de victoria.
- **Estudio de playtest** en `localStorage` (`corriente.study.v2`): un id anónimo, eventos,
  intentos y encuesta. El panel **Datos** lo resume y lo exporta a JSON.
- Sin backend, sin cuentas y sin envío de datos: el tester decide cuándo descargar el archivo.
- La economía es **fina y física**: la producción sale de la potencia real de las lámparas y
  las mejoras multiplican esa base. No hay multiplicadores que trivialicen los retos.
- La patente es **suave**: conserva el tablero para que la segunda run empiece en segundos.
- **Móvil soportado**: `DeviceGate` enruta el teléfono al shell móvil (grid + dock) y mantiene
  el layout actual en tablet/escritorio. La clasificación solo decide el shell y el zoom.
- **Rejilla 15×15**: tablero cuadrado de 50 px por celda (750×750 nativo). En escritorio se
  limita por la altura disponible; en móvil ocupa la zona superior del shell y se desplaza
  dentro de ella.
- **Interacción directa**: primer toque coloca, segundo toque en el mismo componente lo rota.
  El interruptor se acciona solo con **Seleccionar**; la pila no cambia de herramienta.
- **Configuración en Piezas**: la Resistencia expande su fila para elegir el valor de la
  próxima pieza. El valor de una resistencia colocada queda fijo; el Inspector solo informa.
- **Dock móvil**: grid arriba y panel inferior con tarjetas, 30 % por defecto y 50 % expandido.
  Pestañas Reto, Piezas, Ruta, Taller y Más. El tablero conserva pan/zoom; la página no
  scrollea en móvil. El estado del dock dura solo la sesión.
- **Inspector overlay**: las lecturas del componente seleccionado viven en una tarjeta flotante
  semi-transparente (60 %) en la esquina inferior derecha del tablero. Es solo lectura y
  muestra únicamente los datos del componente, sin botones de Rotar ni Quitar.
- **Ruta de desarrollo**: pantalla completa superpuesta, accesible desde la pestaña Ruta en
  móvil y el botón Ruta en escritorio. Cada patente da un punto; invertirlo en Transistor
  desbloquea la Era 1. Los siguientes hitos siguen bloqueados.
- **Tour de la interfaz**: onboarding no bloqueante con spotlight y tarjetas ancladas. Recorre
  retos, piezas, tablero e inspector (y Más en móvil). Los pasos son manuales
  (Siguiente/Anterior), se puede saltar y se reabre desde **?**.
- **Transistor de Era 1**: una celda con base, colector y emisor; modelo de interruptor con
  umbral e histéresis. Para probarlo sin desbloquear la era se puede usar el taller de
  desarrollo con `?taller=1&era1=1&chispas=300`. No forma parte de los retos de la Era 0.
- Los tableros de taller guardados con 26×15 o 17×10 se trasladan al 15×15 al cargar si el
  circuito cabe; si no cabe, se conservan intactos para no recortarlo.
- **Era 0 y primer reto de Era 1 jugables**. La Era 1 se desbloquea desde la Ruta con el primer
  punto de patente; su vertical slice es **El grifo**. El resto de retos de Era 1 y el árbol
  completo quedan pendientes.

## Siguiente paso sugerido

Probar el bucle con 2 personas en escritorio, tablet y teléfono y ejecutar el protocolo de
5 testers, prestando especial atención al dock móvil.
Mira el tiempo hasta el primer «aha», el reto 2 sin pista, la entrada al taller, la primera
mejora y la primera patente. Con esos datos se decide si la capa fina basta para sostener la
sesión de 15 minutos o si hace falta más contenido antes de construir la era 1.
