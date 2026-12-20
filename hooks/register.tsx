import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Kind, Work } from '../types'

const work = atom({ plugin: 'working-buddy', key: 'work' } as const, null)

// ---------- what Claude is doing, in plain words ----------

const base = (p: unknown) => String(p ?? '').split(/[\\/]/).pop() || 'a file'
const clip = (s: string, n = 60) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const words = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()

function describe(e: { tool: string; [k: string]: unknown }): { kind: Kind; label: string } {
  const t = e.tool
  switch (t) {
    case 'Read': return { kind: 'reading', label: `Reading ${base(e.file_path)}` }
    case 'Glob': case 'Grep': return { kind: 'searching', label: `Searching for ${clip(String(e.pattern ?? 'files'), 40)}` }
    case 'Edit': case 'Write': case 'NotebookEdit': return { kind: 'writing', label: `Editing ${base(e.file_path ?? e.notebook_path)}` }
    case 'Bash': return { kind: 'running', label: clip(String(e.description || 'Running a command')) }
    case 'WebFetch': case 'WebSearch': return { kind: 'searching', label: 'Looking something up online' }
    case 'Agent': return { kind: 'helpers', label: clip(`Sending a helper: ${String(e.description ?? '')}`) }
    case 'Skill': return { kind: 'thinking', label: `Loading ${String(e.skill ?? 'a skill')}` }
  }
  const m = /^mcp__(.+?)__(.+)$/.exec(t)
  if (m) {
    const server = words(m[1] ?? ''), tool = m[2] ?? ''
    if (/search|list|read|get|query/i.test(tool)) return { kind: 'reading', label: clip(`${server}: ${words(tool)}`) }
    if (/publish|edit_version|create|write|draft|upload/i.test(tool)) return { kind: 'shipping', label: clip(`${server}: ${words(tool)}`) }
    if (/memory/i.test(server)) return { kind: 'thinking', label: 'Checking my notes' }
    return { kind: 'running', label: clip(`${server}: ${words(tool)}`) }
  }
  return { kind: 'thinking', label: `Using ${words(t)}` }
}

// ---------- the pixel buddy ----------
// 16 x 16 sprite. Letters are palette keys; '.' is empty.
const PAL: Record<string, string> = {
  k: '#1b2233', // outline
  o: '#d97757', // body (warm orange)
  O: '#b85c3e', // body shade
  w: '#fff4e6', // face plate
  e: '#1b2233', // eyes
  c: '#f2a65a', // cheeks
  a: '#7fd1c7', // antenna light
  g: '#8a94a6', // grey prop
  y: '#ffd45c', // yellow prop
  b: '#5aa9e6', // blue prop
  p: '#ffffff', // paper
}
const BODY = [
  '.......a........',
  '.......k........',
  '....kkkkkkkk....',
  '...koooooooook..',
  '...kowwwwwwwok..',
  '...kowewwwewok..',
  '...kowwwwwwwok..',
  '...kocwwkkwcok..',
  '...koooooooook..',
  '....kkkkkkkk....',
  '.....kOooOk.....',
  '....kOoooooOk...',
  '....kooooooook..',
  '....kOoooooOk...',
  '.....kk..kk.....',
  '.....kk..kk.....',
]
// little props held to the right of the buddy, 6 x 8, drawn at x=10, y=8
const PROPS: Record<Kind, string[]> = {
  thinking: ['......', '......', '......', '......', '......', '......', '......', '......'],
  reading: ['.kkkkk', '.kpppk', '.kpkpk', '.kpppk', '.kpkpk', '.kpppk', '.kkkkk', '......'],
  searching: ['.kkk..', 'kbbbk.', 'kbbbk.', 'kbbbk.', '.kkkk.', '....kk', '.....k', '......'],
  writing: ['....ky', '...kyk', '..kyk.', '.kyk..', 'kgk...', 'kk....', '......', '......'],
  running: ['kkkkkk', 'kbbbbk', 'kbkbbk', 'kbbbbk', 'kkkkkk', 'gggggg', '......', '......'],
  shipping: ['..kk..', '.kyyk.', 'kyyyyk', 'kgyygk', 'kggggk', 'kkkkkk', '......', '......'],
  helpers: ['......', '.kkk..', 'kooOk.', 'kwewk.', 'kooOk.', '.k.k..', '......', '......'],
  done: ['.....k', '....ky', 'k..ky.', 'ykky..', '.yy...', '......', '......', '......'],
}

const PX = 3
function rects(rows: string[], ox: number, oy: number) {
  let out = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = PAL[row[x] ?? '.']
      if (c) out += `<rect x="${(ox + x) * PX}" y="${(oy + y) * PX}" width="${PX}" height="${PX}" fill="${c}"/>`
    }
  })
  return out
}

function sprite(kind: Kind) {
  const W = 18 * PX, H = 17 * PX
  const busy = kind !== 'done'
  // gentle bob while working, a hop when done; the prop wiggles; the antenna blinks
  const bob = busy
    ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX};0 0" dur="0.8s" repeatCount="indefinite"/>`
    : `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX * 2};0 0" dur="0.5s" repeatCount="3"/>`
  const wiggle = busy
    ? `<animateTransform attributeName="transform" type="rotate" values="-8 ${13 * PX} ${12 * PX};8 ${13 * PX} ${12 * PX};-8 ${13 * PX} ${12 * PX}" dur="0.6s" repeatCount="indefinite"/>`
    : ''
  const blink = `<animate attributeName="opacity" values="1;0.2;1" dur="1.2s" repeatCount="indefinite"/>`
  const dots = kind === 'thinking'
    ? [0, 1, 2].map(i => `<rect x="${(12 + i * 2) * PX}" y="${1 * PX}" width="${PX}" height="${PX}" fill="#1b2233"><animate attributeName="opacity" values="0;1;0" dur="1.2s" begin="${i * 0.3}s" repeatCount="indefinite"/></rect>`).join('')
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" shape-rendering="crispEdges">` +
    `<g>${bob}${rects(BODY, 0, 1)}<g>${blink}${rects(['a'], 7, 1)}</g><g>${wiggle}${rects(PROPS[kind], 11, 8)}</g></g>${dots}</svg>`
}

// a text buddy for the terminal
const TEXT_FACE: Record<Kind, string> = {
  thinking: '[o_o] …', reading: '[o_o]▤', searching: '[o_o]⌕', writing: '[o_o]✎',
  running: '[o_o]▣', shipping: '[o_o]⇪', helpers: '[o_o][o]', done: '[^_^]✓',
}

// ---------- hooks ----------

export const register: Register = on => {
  let clearTimer: { cancel: () => void } | null = null

  on('turn.start', async ($, e, next) => {
    clearTimer?.cancel(); clearTimer = null
    const now = await $.clock.now()
    await update($, work, () => ({ active: true, kind: 'thinking', label: 'Thinking it over', steps: 0, startedAt: now, summary: '' }) as Work)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const d = describe(e as { tool: string })
    await update($, work, w => w && w.active ? { ...w, kind: d.kind, label: d.label } : w)
    const result = await next(e)
    await update($, work, w => w && w.active ? { ...w, steps: w.steps + 1 } : w)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const now = await $.clock.now()
    const w = await read($, work)
    if (w && w.active) {
      const secs = Math.max(1, Math.round((now - w.startedAt) / 1000))
      const time = secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`
      const how = e.reason === 'aborted' ? 'Stopped' : e.reason === 'answer' ? 'All done' : 'Finished'
      await update($, work, () => ({ ...w, active: false, kind: 'done', label: how, summary: `${w.steps} step${w.steps === 1 ? '' : 's'} · ${time}` }) as Work)
      clearTimer?.cancel()
      clearTimer = $.clock.after(8000, () => { void update($, work, x => (x && !x.active ? null : x)) })
    }
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const w = await read($, work)
    if (!w) return next(e)
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    // the bar fills toward the end as steps add up; it never claims a real percentage
    const value = w.active ? 1 - Math.pow(0.82, w.steps + 1) : 1
    const figure = w.active ? `step ${w.steps + 1}` : w.summary

    if (!('Svg' in ui) || !('Progress' in ui)) {
      return (
        <Box gap="sm">
          <Text color="claude">{TEXT_FACE[w.kind]}</Text>
          <Text>{w.label}</Text>
          <Text dimColor>{figure}</Text>
        </Box>
      )
    }

    const { Svg, Progress } = ui
    return (
      <Box gap="sm" alignItems="center">
        <Svg source={sprite(w.kind)} alt={`Claude's helper: ${w.label}`} width={54} height={51} isInteractive />
        <Box flexDirection="column" flexGrow={1} gap="xs">
          <Box gap="sm">
            <Text bold>{w.label}</Text>
            <Text dimColor>{figure}</Text>
          </Box>
          <Progress label={w.label} value={value} valueText={figure} color={w.active ? '#d97757' : 'success'} />
        </Box>
      </Box>
    )
  })
}
