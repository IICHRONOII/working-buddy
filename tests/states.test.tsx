import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const BAND = { plugin: 'working-buddy', component: 'AbovePrompt', props: {} } as const
const GOLD = '#ffcf4a'
type Drawn = { props: { alt: string; source: string } } | undefined
type Kit = Parameters<TestBody>

// the engine beneath the add-on: a clock the test moves, and the agents it says are running
function engine(on: Kit[1], agents: () => { id: string; status: string }[] = () => []) {
  const clock = mock.clock(on, { now: 1000 })
  on('tool.call', (_, e) => ((e as { slow?: boolean }).slow ? new Promise(() => {}) : { result: {} }) as never)
  on('agent.list', () => ({ value: agents() }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  return clock
}
async function look($: Kit[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const svg = await ui.find({ type: 'Svg' } as never) as unknown as Drawn
  await ui.unmount()
  return svg?.props
}
const read = ($: Kit[0], file: string, agentId?: string) =>
  $.tool.call({ tool: 'Read', file_path: `/x/${file}`, ...(agentId ? { agentId } : {}) } as never)

test('he powers up on step 5, not before, then goes back to work still golden', async ($, on) => {
  const clock = engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  for (let i = 1; i <= 4; i++) await read($, `${i}.md`)
  expect((await look($))?.alt).toContain('Reading 4.md')
  await read($, '5.md')
  expect((await look($))?.alt).toContain('Powering up')
  await clock.advance(3100)
  await read($, '6.md')
  const after = await look($)
  expect(after?.alt).toContain('Reading 6.md')
  expect(after?.source).toContain(GOLD)
})

test('/power-up between jobs charges, says so, then clears', async ($, on) => {
  const clock = engine(on)
  await $.command.run({ command: 'power-up', args: '' } as never)
  await clock.advance(3300)
  expect((await look($))?.alt).toContain('Fully powered up')
  await clock.advance(8100)
  expect(await look($)).toBeUndefined()
})

test('/power-up during a job powers him up without ending it', async ($, on) => {
  const clock = engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  await $.command.run({ command: 'power-up', args: '' } as never)
  expect((await look($))?.alt).toContain('Powering up')
  await clock.advance(15_000)
  await read($, 'a.md')
  const after = await look($)
  expect(after?.alt).toContain('Reading a.md')
  expect(after?.source).toContain(GOLD)
})

test('a long-running sub-agent stays until it really stops', async ($, on) => {
  let agents = [{ id: 'a1', status: 'running' }]
  const clock = engine(on, () => agents)
  await $.turn.start({ turnId: 'main', text: '' })
  await $.turn.start({ turnId: 'a', text: '', agentId: 'a1' })
  await $.turn.complete({ turnId: 'main', answer: '', reason: 'answer' } as never)
  await clock.advance(60_000)
  await read($, 'big.md', 'a1')
  expect((await look($))?.alt).toContain('1 helper working')
  agents = [{ id: 'a1', status: 'killed' }]
  await clock.advance(6000)
  expect(await look($)).toBeUndefined()
})

test('the terminal gets a text buddy, with one small face per sub-agent', async ($, on) => {
  engine(on)
  const line = async (text: RegExp) => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
    const found = await ui.find({ type: 'Text', text } as never)
    await ui.unmount()
    return found?.text
  }
  await $.turn.start({ turnId: 'main', text: '' })
  await read($, 'a.md')
  expect(await line(/o_o/)).toContain('[o_o]')
  expect(await line(/Reading/)).toBe('Reading a.md step 2')
  await $.turn.start({ turnId: 'a', text: '', agentId: 'a1' })
  await $.turn.start({ turnId: 'b', text: '', agentId: 'b1' })
  expect(await line(/o_o/)).toContain('[o][o]')
  expect(await line(/step/)).toContain('step 2 · 2 helpers')
})

test('a long step shows its own name once the charge is over', async ($, on) => {
  const clock = engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  for (let i = 1; i <= 4; i++) await read($, `${i}.md`)
  void $.tool.call({ tool: 'Bash', command: 'x', description: 'Run every test', slow: true } as never)
  await clock.advance(100)
  expect((await look($))?.alt).toContain('Powering up')
  await clock.advance(3100)
  expect((await look($))?.alt).toContain('Run every test')
  // and on demand, mid-step, it comes back to the same step
  await $.command.run({ command: 'power-up', args: '' } as never)
  expect((await look($))?.alt).toContain('Powering up')
  await clock.advance(3100)
  expect((await look($))?.alt).toContain('Run every test')
})

test("a helper's steps aren't counted as his own", async ($, on) => {
  engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  await read($, 'a.md')
  await $.turn.start({ turnId: 'a', text: '', agentId: 'a1' })
  for (let i = 0; i < 3; i++) await read($, 'b.md', 'a1')
  await $.turn.complete({ turnId: 'main', answer: 'Done.', reason: 'answer' } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const box = await ui.find({ type: 'Box' } as never) as unknown as { text: string }
  expect(box.text).toContain('All done 1 step')
  await ui.unmount()
})
