/**
 * Solver lineal denso con pivoteo parcial.
 * Las matrices del prototipo son pequeñas (decenas de nodos), así que
 * la eliminación gaussiana directa es más que suficiente y es determinista.
 */

export function solveLinear(G: Float64Array, b: Float64Array, n: number): Float64Array {
  const a = G.slice()
  const x = b.slice()

  for (let col = 0; col < n; col++) {
    // Pivote: mayor valor absoluto en la columna.
    let pivot = col
    let best = Math.abs(a[col * n + col])
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(a[row * n + col])
      if (v > best) {
        best = v
        pivot = row
      }
    }
    if (best < 1e-14) {
      // Red flotante o singular: tensión indefinida, la dejamos a cero.
      continue
    }
    if (pivot !== col) {
      for (let k = 0; k < n; k++) {
        const tmp = a[col * n + k]
        a[col * n + k] = a[pivot * n + k]
        a[pivot * n + k] = tmp
      }
      const tb = x[col]
      x[col] = x[pivot]
      x[pivot] = tb
    }

    const diag = a[col * n + col]
    for (let row = col + 1; row < n; row++) {
      const factor = a[row * n + col] / diag
      if (factor === 0) continue
      a[row * n + col] = 0
      for (let k = col + 1; k < n; k++) {
        a[row * n + k] -= factor * a[col * n + k]
      }
      x[row] -= factor * x[col]
    }
  }

  // Sustitución hacia atrás.
  for (let row = n - 1; row >= 0; row--) {
    let sum = x[row]
    for (let k = row + 1; k < n; k++) sum -= a[row * n + k] * x[k]
    const diag = a[row * n + row]
    x[row] = Math.abs(diag) < 1e-14 ? 0 : sum / diag
  }

  return x
}
