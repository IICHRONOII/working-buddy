import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'working-buddy', component: 'AbovePrompt', props: {} } as const

test('he powers up on a big job and stays golden', async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  let t = 1000
  on('clock.now', () => ({ value: (t += 500) }))
  on('turn.start', () => ({ turnId: 't1' }) as never)
  await $.turn.start({ turnId: 't1' } as never)
  for (let i = 0; i < 7; i++) await $.tool.call({ tool: 'Bash', command: 'ls', description: `step ${i}` })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const svg = await ui.find({ type: 'Svg' } as never) as unknown as { props: { alt: string; source: string } } | undefined
  expect(svg?.props.alt).toContain('Powering up')
  await ui.unmount()
})

test('/power-up makes him power up on demand', async ($, on) => {
  let t = 1000
  on('clock.now', () => ({ value: (t += 500) }))
  on('clock.after', () => ({ value: { cancel: () => {} } }) as never)
  const out = await $.command.run({ command: 'power-up', args: '' } as never)
  expect(out.text).toBe('Powering up!')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const svg = await ui.find({ type: 'Svg' } as never) as unknown as { props: { alt: string } } | undefined
  expect(svg?.props.alt).toContain('Powering up')
  await ui.unmount()
})
