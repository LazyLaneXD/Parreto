import assert from "node:assert/strict"
import { test } from "node:test"
import { historyReducer } from "./edit-history.ts"

const initial = () => ({
  past: [],
  present: { photo: "original", adjustments: { brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0 } },
  future: [],
})
const editPhoto = (state, photo) => historyReducer(state, { type: "edit", update: (edit) => ({ ...edit, photo }) })

test("undo and redo restore image and adjustments in order", () => {
  let state = editPhoto(initial(), "drawn")
  state = historyReducer(state, { type: "edit", update: (edit) => ({ ...edit, adjustments: { ...edit.adjustments, brightness: 120 } }) })
  state = historyReducer(state, { type: "undo" })
  assert.equal(state.present.photo, "drawn")
  assert.equal(state.present.adjustments.brightness, 100)
  state = historyReducer(state, { type: "undo" })
  assert.equal(state.present.photo, "original")
  state = historyReducer(state, { type: "redo" })
  state = historyReducer(state, { type: "redo" })
  assert.equal(state.present.photo, "drawn")
  assert.equal(state.present.adjustments.brightness, 120)
})

test("a new edit after undo clears redo and history is bounded", () => {
  let state = initial()
  for (let i = 0; i < 25; i++) state = editPhoto(state, String(i))
  assert.equal(state.past.length, 20)
  state = historyReducer(state, { type: "undo" })
  state = editPhoto(state, "new")
  assert.equal(state.future.length, 0)
  assert.equal(historyReducer(state, { type: "redo" }).present.photo, "new")
})

test("one slider drag is one undo step", () => {
  let state = initial()
  for (const brightness of [105, 110, 120]) state = historyReducer(state, {
    type: "edit", group: "brightness", update: (edit) => ({ ...edit, adjustments: { ...edit.adjustments, brightness } }),
  })
  state = historyReducer(state, { type: "end-group" })
  assert.equal(state.past.length, 1)
  state = historyReducer(state, { type: "undo" })
  assert.equal(state.present.adjustments.brightness, 100)
  state = historyReducer(state, { type: "redo" })
  assert.equal(state.present.adjustments.brightness, 120)
})
