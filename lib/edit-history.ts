import type { ProjectAdjustments } from "./db/schema"

export type Edit = { photo: string; adjustments: ProjectAdjustments }
export type History = { past: Edit[]; present: Edit; future: Edit[]; group?: string }
export type HistoryAction =
  | { type: "initialize"; edit: Edit }
  | { type: "edit"; update: (edit: Edit) => Edit; group?: string }
  | { type: "end-group" }
  | { type: "undo" | "redo" }

export function historyReducer(state: History, action: HistoryAction): History {
  if (action.type === "initialize") return { past: [], present: action.edit, future: [] }
  if (action.type === "end-group") return { ...state, group: undefined }
  if (action.type === "edit") {
    const next = action.update(state.present)
    if (next === state.present) return state
    return { past: action.group && state.group === action.group ? state.past : [...state.past.slice(-19), state.present], present: next, future: [], group: action.group }
  }
  if (action.type === "undo" && state.past.length) return { past: state.past.slice(0, -1), present: state.past[state.past.length - 1], future: [state.present, ...state.future] }
  if (action.type === "redo" && state.future.length) return { past: [...state.past, state.present], present: state.future[0], future: state.future.slice(1) }
  return state
}
