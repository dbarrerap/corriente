/**
 * Persistencia de los tableros de reto. Un único mapa por navegador:
 * `{ version, boards: { [challengeId]: Board } }`.
 *
 * Los tableros se guardan saneados (sin estado térmico) y se descartan los
 * vacíos. Es localStorage a propósito: los tableros son pequeños, el arranque
 * del juego es síncrono y no compensa introducir IndexedDB para 6 circuitos.
 */

import { sanitizeBoard } from './workshop'
import type { Board } from '../sim/types'

export const CHALLENGE_STORAGE_KEY = 'corriente.challenges.v1'
const VERSION = 1

interface StoredBoards {
  version: number
  boards: Record<string, Board>
}

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function hasContent(board: Board): boolean {
  return board.probe != null || board.cells.some(Boolean)
}

function readBoards(): Record<string, Board> {
  const store = storage()
  if (!store) return {}
  try {
    const raw = store.getItem(CHALLENGE_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<StoredBoards> | null
    if (!parsed || parsed.version !== VERSION || !parsed.boards) return {}
    const boards: Record<string, Board> = {}
    for (const [id, board] of Object.entries(parsed.boards)) {
      const clean = sanitizeBoard(board as Board)
      if (hasContent(clean)) boards[id] = clean
    }
    return boards
  } catch {
    return {}
  }
}

function writeBoards(boards: Record<string, Board>): void {
  const store = storage()
  if (!store) return
  try {
    if (Object.keys(boards).length === 0) {
      store.removeItem(CHALLENGE_STORAGE_KEY)
    } else {
      const data: StoredBoards = { version: VERSION, boards }
      store.setItem(CHALLENGE_STORAGE_KEY, JSON.stringify(data))
    }
  } catch {
    // Cuota, modo privado o almacenamiento bloqueado: seguimos en memoria.
  }
}

export function loadChallengeBoard(id: string): Board | null {
  return readBoards()[id] ?? null
}

export function saveChallengeBoard(id: string, board: Board): void {
  const clean = sanitizeBoard(board)
  const boards = readBoards()
  if (hasContent(clean)) boards[id] = clean
  else delete boards[id]
  writeBoards(boards)
}

export function clearChallengeBoard(id: string): void {
  const boards = readBoards()
  if (!(id in boards)) return
  delete boards[id]
  writeBoards(boards)
}

export function clearAllChallengeBoards(): void {
  writeBoards({})
}
