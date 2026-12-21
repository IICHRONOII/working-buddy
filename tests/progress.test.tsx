import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const BAND = { plugin: 'working-buddy', component: 'AbovePrompt', props: {} } as const
type Kit = Parameters<TestBody>
// a Progress comes back as the engine draws it: a line of text, then a track with its fill
type Node = { type: string; props?: { width?: string; alt?: string }; children?: (Node | string)[] }
type Bar = { label: string; value: number; valueText: string }
const kids = (n: Node) => (n.children ?? []).filter((c): c is Node => typeof c === 'object')
const words = (n: Node | string): string => (typeof n === 'string' ? n : (n.children ?? []).map(words).join(''))
function barsIn(n: Node): Bar[] {
  const [line, track] = kids(n)
  const figure = line?.type === 'Text' ? kids(line)[0] : undefined
  if (line && figure && track?.type === 'Box') {
    const valueText = words(figure), fill = kids(track)[0]
    return [{ label: words(line).slice(0, -valueText.length).trim(), valueText, value: parseFloat(fill?.props?.width ?? '0') / 100 }]
  }
  return kids(n).flatMap(barsIn)
}

function engine(on: Kit[1]) {
  let made = 0
  const clock = mock.clock(on, { now: 100_000 })
  on('tool.call', (_, e) => ({ result: e.tool === 'TaskCreate' ? { task: { id: String(++made), subject: 'x' } } : {} }) as never)
  on('agent.list', () => ({ value: [{ id: 'a1', status: 'running', description: 'Check the README' }] }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  return clock
}
async function bars($: Kit[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const root = await ui.find({ type: 'Box' } as never) as unknown as Node
  const svgs = await ui.findAll({ type: 'Svg' } as never) as unknown as { props: { alt: string } }[]
  await ui.unmount()
  return { bars: barsIn(root), pace: svgs.map(x => x.props.alt).filter(a => a.startsWith('Pace')) }
}
const call = ($: Kit[0], tool: string, input: object = {}) => $.tool.call({ tool, ...input } as never)
const PLAN = 'mcp__ccd_turn__update_plan'

test("the bar follows the desktop app's task list", async ($, on) => {
  engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  expect((await bars($)).bars[0]?.valueText).toBe('step 1')
  await call($, PLAN, { items: [{ content: 'a', status: 'in_progress' }, { content: 'b', status: 'pending' }, { content: 'c', status: 'pending' }, { content: 'd', status: 'pending' }] })
  expect((await bars($)).bars[0]).toMatchObject({ value: 0, valueText: '0 of 4 tasks' })
  await call($, PLAN, { advance: true })
  expect((await bars($)).bars[0]).toMatchObject({ value: 0.25, valueText: '1 of 4 tasks' })
  await call($, PLAN, { done: [2, 3], start: 4 })
  expect((await bars($)).bars[0]).toMatchObject({ value: 0.75, valueText: '3 of 4 tasks' })

  // stopping short is shown as it is, not as a full bar
  await $.turn.complete({ turnId: 'main', answer: '', reason: 'aborted' } as never)
  const end = (await bars($)).bars[0]
  expect(end?.value).toBe(0.75)
  expect(end?.valueText).toContain('3 of 4 tasks')

  // the next job doesn't inherit the old list
  await $.turn.start({ turnId: 'next', text: '' })
  expect((await bars($)).bars[0]?.valueText).toBe('step 1')
})

test("the bar follows Claude Code's own task lists", async ($, on) => {
  engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  await call($, 'TaskCreate', { subject: 'a', description: 'a' })
  await call($, 'TaskCreate', { subject: 'b', description: 'b' })
  await call($, 'TaskUpdate', { taskId: '1', status: 'completed' })
  expect((await bars($)).bars[0]).toMatchObject({ value: 0.5, valueText: '1 of 2 tasks' })
  await call($, 'TodoWrite', { todos: [{ content: 'a', status: 'completed', activeForm: 'a' }] })
  expect((await bars($)).bars[0]).toMatchObject({ value: 1, valueText: '1 of 1 task' })
})

test('each helper has its own row, counted in steps unless it keeps a task list', async ($, on) => {
  const clock = engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  await $.turn.start({ turnId: 'a', text: '', agentId: 'a1' })
  await clock.advance(1100)
  await call($, 'Read', { file_path: '/x/notes.md', agentId: 'a1' })
  let row = (await bars($)).bars[1]
  expect(row?.label).toBe('Check the README: Reading notes.md')
  expect(row?.valueText).toBe('1 step')
  expect(row?.value).toBeLessThan(0.2)
  // one that keeps a list of its own gets a real bar, and leaves the main one alone
  await call($, 'TodoWrite', { agentId: 'a1', todos: [{ content: 'a', status: 'completed', activeForm: 'a' }, { content: 'b', status: 'pending', activeForm: 'b' }] })
  row = (await bars($)).bars[1]
  expect(row).toMatchObject({ value: 0.5, valueText: '1 of 2 tasks · 1 step' })
  expect((await bars($)).bars[0]?.valueText).toContain('step')
})

test('the pace rises with quick steps and falls when they stop', async ($, on) => {
  const clock = engine(on)
  await $.turn.start({ turnId: 'main', text: '' })
  await clock.advance(60_000)
  expect((await bars($)).pace[0]).toBe('Pace: taking it easy')
  for (let i = 0; i < 10; i++) await call($, 'Bash', { command: 'ls' })
  expect((await bars($)).pace[0]).toBe('Pace: working hard')
  await clock.advance(70_000)
  expect((await bars($)).pace[0]).toBe('Pace: taking it easy')
})
