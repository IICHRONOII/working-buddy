import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const BAND = { plugin: 'working-buddy', component: 'AbovePrompt', props: {} } as const
const BLUE = '#3d9bff'
type Kit = Parameters<TestBody>

function engine(on: Kit[1], call: () => unknown = () => ({ result: {} })) {
  const clock = mock.clock(on, { now: 100_000 })
  on('tool.call', async () => (await call()) as never)
  on('agent.list', () => ({ value: [] }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('session.state', (_, e) => ({ status: e.status }))
  on('session.end', () => ({ sessionId: 's' }) as never)
  return clock
}
async function look($: Kit[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const box = await ui.find({ type: 'Box' } as never) as unknown as { text: string } | undefined
  const svg = await ui.find({ type: 'Svg' } as never) as unknown as { props: { source: string } } | undefined
  await ui.unmount()
  return svg ? { text: box?.text ?? '', isBlue: svg.props.source.includes(BLUE) } : undefined
}
const state = ($: Kit[0], status: string, waitingFor?: string) =>
  $.session.state({ status, ...(waitingFor ? { waitingFor } : {}) } as never)
const finish = ($: Kit[0], answer: string) =>
  $.turn.complete({ turnId: 'main', answer, reason: 'answer' } as never)

test('he turns blue and names the step while Claude waits for permission', async ($, on) => {
  let settle = () => {}
  const clock = engine(on, () => new Promise(r => { settle = () => r({ result: {} }) }))
  await $.turn.start({ turnId: 'main', text: '' })
  const held = $.tool.call({ tool: 'Bash', command: 'x', description: 'Delete old files' } as never)
  await clock.advance(10)
  await state($, 'waiting', 'permission prompt')
  await clock.advance(65_000)
  const asking = await look($)
  expect(asking?.isBlue).toBe(true)
  expect(asking?.text).toContain('I need your OK: Delete old files')
  expect(asking?.text).toContain('waiting 1m 5s')
  await state($, 'busy')
  settle()
  await held
  const after = await look($)
  expect(after?.isBlue).toBe(false)
  expect(after?.text).not.toContain('I need')
})

test('a question box says so; a dialog the person opened does not', async ($, on) => {
  engine(on)
  await state($, 'waiting', 'dialog open')
  expect(await look($)).toBeUndefined()
  await state($, 'waiting', 'input needed')
  expect((await look($))?.text).toContain('I have a question for you')
  await state($, 'idle')
  expect(await look($)).toBeUndefined()
})

test('a question at the end of an answer stays until the next message', async ($, on) => {
  const clock = engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  await finish($, 'All set.\n\nThe tests pass. **Want me to push it?**')
  await clock.advance(60_000)
  const asked = await look($)
  expect(asked?.text).toContain('Your turn: Want me to push it?')
  expect(asked?.isBlue).toBe(false)
  await $.turn.start({ turnId: 'next', text: 'yes' })
  expect((await look($))?.text).not.toContain('Your turn')
  await finish($, 'Pushed.')
  expect((await look($))?.text).toContain('All done')
  await clock.advance(9000)
  expect(await look($)).toBeUndefined()
})

test("the app's own question box is used when Claude fills it, and /clear takes it away", async ($, on) => {
  engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', ask: 'Which one first?', recap: 'x' } as never)
  await finish($, 'Here are two.')
  expect((await look($))?.text).toContain('Your turn: Which one first?')
  await $.session.end({ reason: 'clear' } as never)
  expect(await look($)).toBeUndefined()
})
