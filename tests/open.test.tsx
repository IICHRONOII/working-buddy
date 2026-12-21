import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const BAND = { plugin: 'working-buddy', component: 'AbovePrompt', surface: 'desktop' } as const
type Kit = Parameters<TestBody>

async function twoHelpers($: Kit[0], on: Kit[1], answer: object = {}) {
  const clock = mock.clock(on, { now: 100_000 })
  const went: unknown[] = [], said: string[] = []
  on('agent.list', () => ({ value: [] }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.view', (_, e) => { went.push(e.agentId ?? 'main'); return { value: answer } as never })
  on('ui.toast', (_, e) => { said.push(String(e.text)); return { value: undefined } as never })
  await $.turn.start({ turnId: 'main', text: '' })
  await $.turn.start({ turnId: 'a', text: '', agentId: 'a1' })
  await $.turn.start({ turnId: 'b', text: '', agentId: 'b1' })
  return { went, said, clock }
}

test('each helper has a button that opens that helper', async ($, on) => {
  const { went, said } = await twoHelpers($, on)
  const ui = await $.ui.mount({ ...BAND, props: {} } as never)
  await ui.press({ key: 'open-b1' })
  await ui.press({ key: 'open-a1' })
  expect(went).toEqual(['b1', 'a1'])
  expect(said).toEqual([])
  expect(await ui.find({ key: 'back' })).toBeUndefined()
  await ui.unmount()
})

test('while one is open its button gives way to a way back', async ($, on) => {
  const { went } = await twoHelpers($, on)
  const ui = await $.ui.mount({ ...BAND, props: { view: { agentId: 'a1' } } } as never)
  expect(await ui.find({ key: 'open-a1' })).toBeUndefined()
  expect(await ui.find({ key: 'open-b1' })).toBeDefined()
  await ui.press({ key: 'back' })
  expect(went).toEqual(['main'])
  await ui.unmount()
})

test("he says so when a helper can't be opened", async ($, on) => {
  const { said } = await twoHelpers($, on, { deny: 'no agent holds the id' })
  const ui = await $.ui.mount({ ...BAND, props: {} } as never)
  await ui.press({ key: 'open-a1' })
  expect(said[0]).toContain("Couldn't open Helper")
  await ui.unmount()
})

test('someone still reading a helper keeps the way back after everything has ended', async ($, on) => {
  const { clock } = await twoHelpers($, on)
  for (const agentId of ['a1', 'b1', undefined]) await $.turn.complete({ turnId: 'x', answer: 'Done.', reason: 'answer', ...(agentId ? { agentId } : {}) } as never)
  await clock.advance(20_000)
  const ui = await $.ui.mount({ ...BAND, props: { view: { agentId: 'a1' } } } as never)
  expect(await ui.find({ key: 'back' })).toBeDefined()
  await ui.unmount()
})
