import { expect, mock, test } from 'claude-code/testing'

const BAND = { plugin: 'working-buddy', component: 'AbovePrompt', props: {} } as const
type Drawn = { props: { alt: string; source: string; width: number } } | undefined

test('sub-agents join, work, finish and leave without ending the main job', async ($, on) => {
  const clock = mock.clock(on, { now: 1000 })
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: [] }))
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  const look = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
    const svg = await ui.find({ type: 'Svg' } as never) as unknown as Drawn
    await ui.unmount()
    return svg?.props
  }

  // the drawing of the helpers beside him
  const beside = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
    const all = await ui.findAll({ type: 'Svg' } as never) as unknown as NonNullable<Drawn>[]
    await ui.unmount()
    return all.find(x => /beside him/.test(x.props.alt))?.props.width
  }

  await $.turn.start({ turnId: 'main', text: '' })
  await $.tool.call({ tool: 'Agent', description: 'look around', prompt: 'x' } as never)
  await $.turn.start({ turnId: 'a', text: '', agentId: 'a1' })
  await $.turn.start({ turnId: 'b', text: '', agentId: 'b1' })
  expect((await look())?.alt).toContain('2 helpers working')
  expect(await beside()).toBe(2 * 33)

  await $.turn.complete({ turnId: 'b', agentId: 'b1', answer: '', reason: 'answer' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/x/notes.md', agentId: 'a1' } as never)
  expect((await look())?.alt).toContain('1 helper working')
  await clock.advance(2500)
  expect(await beside()).toBe(33)

  // the main job ends first: the band stays for the helper that's still out
  await $.turn.complete({ turnId: 'main', answer: '', reason: 'answer' } as never)
  expect((await look())?.alt).toContain('All done, with 1 helper')
  // it vanished without a word (no longer listed): it's tidied away and the band goes
  await clock.advance(20_000)
  expect(await look()).toBeUndefined()
})
