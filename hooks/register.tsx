import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Helper, Kind, Work } from '../types'

const work = atom({ plugin: 'working-buddy', key: 'work' } as const, null)
const crew = atom({ plugin: 'working-buddy', key: 'crew' } as const, [])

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
  powering: ['......', '......', '......', '......', '......', '......', '......', '......'],
  done: ['.....k', '....ky', 'k..ky.', 'ykky..', '.yy...', '......', '......', '......'],
}

// the powered-up form: golden body, glowing eyes, a little crown of spikes
const POWER_PAL: Record<string, string> = { o: '#ffcf4a', O: '#e0a526', e: '#2fd6ff', a: '#ffffff', c: '#ffe9a8' }
const CROWN = [
  '..y..y..y..',
  '..yk.yk.yk.',
  '.kyykyykyyk',
]

// a sub-agent: a mini robot with its own shirt colour, and a tiny tool for what it's doing
const MINI = [
  '...a...',
  '.kkkkk.',
  'koooook',
  'kwewewk',
  'kwwwwwk',
  '.kkkkk.',
  '.koOok.',
  '.k...k.',
]
const SHIRTS = [['#5aa9e6', '#3d82b8'], ['#6cc58a', '#469a63'], ['#b48ae6', '#8a62bd'], ['#f07ca8', '#c4557f'], ['#4fc4c0', '#33938f'], ['#f2a65a', '#c77f38']] as const
const MINI_PROPS: Record<Kind, string[]> = {
  thinking: [], helpers: [], powering: [],
  reading: ['gpg', 'gpg', 'ggg'],
  searching: ['bb.', 'bb.', '..g'],
  writing: ['..y', '.y.', 'g..'],
  running: ['ggg', 'gbg', 'ggg'],
  shipping: ['.y.', 'yyy', '.y.'],
  done: ['..y', 'y.y', '.y.'],
}
const MAX_MINIS = 6 // more than this are counted in words, not drawn

const PX = 3
function rects(rows: string[], ox: number, oy: number, pal: Record<string, string> = PAL) {
  let out = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x] ?? '.'
      const c = pal[ch] ?? PAL[ch]
      if (c) out += `<rect x="${(ox + x) * PX}" y="${(oy + y) * PX}" width="${PX}" height="${PX}" fill="${c}"/>`
    }
  })
  return out
}

const SVG_OPEN = (W: number, H: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" shape-rendering="crispEdges">`
const W = 18 * PX, H = 17 * PX
const CX = 7.5 * PX, CY = 9 * PX

// a soft golden glow behind the powered-up buddy
const glow = (dur: string) =>
  `<ellipse cx="${CX}" cy="${CY}" rx="${7 * PX}" ry="${7.5 * PX}" fill="#ffd45c" opacity="0.18"><animate attributeName="opacity" values="0.1;0.3;0.1" dur="${dur}" repeatCount="indefinite"/></ellipse>`

function body(powered: boolean) {
  return powered
    ? rects(BODY.slice(2), 0, 3, POWER_PAL) + rects(CROWN, 2, 0)
    : rects(BODY, 0, 1)
}

// powering up: energy swirls around him, he shakes, sparks rise, then a flash and he transforms
function powerUp() {
  const T = 2.4 // seconds of charging before the transform
  const colors = ['#ffd45c', '#7fd1c7', '#ffffff', '#ffd45c', '#7fd1c7', '#ffffff', '#ffd45c', '#7fd1c7']
  // two rings of pixels orbiting him in opposite directions
  const ring = (r: number, dur: string, dir: 1 | -1) => colors.map((c, i) => {
    const a = (i / colors.length) * Math.PI * 2
    const x = CX + Math.cos(a) * r * PX, y = CY + Math.sin(a) * r * 0.85 * PX
    return `<rect x="${x - PX / 2}" y="${y - PX / 2}" width="${PX}" height="${PX}" fill="${c}"/>`
  }).join('') +
    `<animateTransform attributeName="transform" type="rotate" values="0 ${CX} ${CY};${dir * 360} ${CX} ${CY}" dur="${dur}" repeatCount="indefinite"/>`
  // sparks rising up from his feet
  const sparks = [2, 5, 9, 13, 15].map((x, i) =>
    `<rect x="${x * PX}" y="${15 * PX}" width="${PX}" height="${PX * 2}" fill="${i % 2 ? '#ffd45c' : '#7fd1c7'}" opacity="0">` +
    `<animate attributeName="y" values="${15 * PX};${2 * PX}" dur="0.7s" begin="${i * 0.14}s" repeatCount="indefinite"/>` +
    `<animate attributeName="opacity" values="0;1;0" dur="0.7s" begin="${i * 0.14}s" repeatCount="indefinite"/></rect>`).join('')
  // the aura grows brighter while he charges
  const aura = `<ellipse cx="${CX}" cy="${CY}" rx="${8 * PX}" ry="${8 * PX}" fill="#ffd45c" opacity="0">` +
    `<animate attributeName="opacity" values="0;0.35" dur="${T}s" fill="freeze"/>` +
    `<animate attributeName="rx" values="${6 * PX};${8.5 * PX};${7.5 * PX};${8.5 * PX}" dur="0.4s" repeatCount="indefinite"/></ellipse>`
  const shake = `<animateTransform attributeName="transform" type="translate" values="0 0;-1 0;1 -1;0 0;1 0;-1 -1;0 0" dur="0.18s" repeatCount="indefinite"/>`
  const hide = `<set attributeName="opacity" to="0" begin="${T}s" fill="freeze"/>`
  const show = `<animate attributeName="opacity" values="0;1" begin="${T}s" dur="0.15s" fill="freeze"/>`
  const flash = `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" opacity="0"><animate attributeName="opacity" values="0;0.95;0" begin="${T - 0.1}s" dur="0.4s" fill="freeze"/></rect>`
  const bob = `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX};0 0" dur="0.8s" repeatCount="indefinite"/>`
  return `<g>${hide}${aura}<g>${ring(7, '1s', 1)}</g><g>${ring(5, '0.7s', -1)}</g><g>${shake}${body(false)}</g>${sparks}</g>` +
    `<g opacity="0">${show}${glow('1.4s')}<g>${bob}${body(true)}</g></g>` +
    flash
}

function buddy(kind: Kind, powered: boolean) {
  if (kind === 'powering') return powerUp()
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
  const antenna = powered ? '' : `<g>${blink}${rects(['a'], 7, 1)}</g>`
  return (powered ? glow('1.4s') : '') +
    `<g>${bob}${body(powered)}${antenna}<g>${wiggle}${rects(PROPS[kind], 11, 8, powered ? POWER_PAL : PAL)}</g></g>${dots}`
}

// the sub-agents stand beside him: up to three in front, the rest in a row behind
const spriteWidth = (n: number) => W + Math.min(n, 3) * 11 * PX

function minis(helpers: readonly Helper[]) {
  const drawn = helpers.slice(0, MAX_MINIS).map((h, i) => {
    const [o, O] = SHIRTS[h.shirt % SHIRTS.length]!
    const x = 18 + (i % 3) * 11, y = i < 3 ? 9 : 0
    const beat = `begin="-${i * 0.17}s" repeatCount="indefinite"`
    // busy ones bob out of step with each other; a finished one hops
    const move = h.kind === 'done'
      ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX};0 0" dur="0.4s" repeatCount="indefinite"/>`
      : `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX / 2};0 0" dur="0.7s" ${beat}/>`
    // a new one beams in: a column of light, and he fades up inside it
    const beam = h.isNew
      ? `<rect x="${x * PX}" y="${y * PX}" width="${7 * PX}" height="${8 * PX}" fill="#7fd1c7" opacity="0"><animate attributeName="opacity" values="0.9;0" dur="0.8s" fill="freeze"/></rect>`
      : ''
    const fade = h.isNew ? `<animate attributeName="opacity" values="0;0;1" dur="0.8s" fill="freeze"/>` : ''
    const lamp = `<animate attributeName="opacity" values="1;0.2;1" dur="1.2s" ${beat}/>`
    return `<g>${fade}<g>${move}${rects(MINI.slice(1), x, y + 1, { o, O })}<g>${lamp}${rects(['a'], x + 3, y)}</g>${rects(MINI_PROPS[h.kind], x + 7, y + 4)}</g></g>${beam}`
  })
  // the back row first, so the front row overlaps it
  return drawn.slice(3).join('') + drawn.slice(0, 3).join('')
}

function sprite(kind: Kind, powered = false, helpers: readonly Helper[] = []) {
  // with real helpers beside him he doesn't also hold the little helper prop
  const held = kind === 'helpers' && helpers.length ? 'thinking' : kind
  return SVG_OPEN(spriteWidth(helpers.length), H) + buddy(held, powered) + minis(helpers) + '</svg>'
}

// a text buddy for the terminal
const TEXT_FACE: Record<Kind, string> = {
  thinking: '[o_o] …', reading: '[o_o]▤', searching: '[o_o]⌕', writing: '[o_o]✎',
  running: '[o_o]▣', shipping: '[o_o]⇪', helpers: '[o_o][o]', powering: '[O_O]⚡ ~*~', done: '[^_^]✓',
}

// ---------- hooks ----------

const POWER_AT = 5 // he powers up as this step of a turn begins

const busyOnes = (helpers: readonly Helper[]) => helpers.filter(h => h.kind !== 'done')
const count = (n: number) => `${n} helper${n === 1 ? '' : 's'}`

// drop helpers that ended without saying so (stopped, or lost in a reload)
async function tidyCrew($: EngineInterface) {
  const [now, agents] = [await $.clock.now(), await $.agent.list()]
  const live = new Set(agents.filter(a => a.status === 'running' || a.status === 'pending' || a.status === 'waiting').map(a => a.id))
  const keep = (h: Helper) => live.has(h.id) || now - h.since < 10_000
  if ((await read($, crew)).every(keep)) return
  await update($, crew, hs => hs.filter(keep))
}

// while any helper is out, check now and then that it's still really there
let isWatching = false
function watchCrew($: EngineInterface) {
  if (isWatching) return
  isWatching = true
  $.clock.after(5000, async () => {
    isWatching = false
    try { await tidyCrew($) } catch { /* try again next time */ }
    if ((await read($, crew)).length) watchCrew($)
  })
}

export const register: Register = on => {
  let clearTimer: { cancel: () => void } | null = null

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'power-up', description: 'Make the working buddy power up right now' })
    if ((await read($, crew)).length) watchCrew($)
    return next(e)
  })

  // /power-up: show the power-up on demand, mid-job or between jobs
  on('command.run', { command: 'power-up' }, async $ => {
    try {
      const now = await $.clock.now()
      const w = await read($, work)
      clearTimer?.cancel(); clearTimer = null
      if (w && w.active) {
        await update($, work, (x): Work | null => x && x.active ? { ...x, kind: 'powering', label: 'Powering up!', powered: true, chargeUntil: now + 3000 } : x)
      } else {
        await update($, work, () => ({ active: false, kind: 'powering', label: 'Powering up!', steps: 0, startedAt: now, summary: 'charging…', powered: true, chargeUntil: now + 3000 }) as Work)
        clearTimer = $.clock.after(3200, () => {
          void update($, work, (x): Work | null => (x && !x.active ? { ...x, kind: 'done', label: 'Fully powered up', summary: '' } : x))
          clearTimer = $.clock.after(8000, () => { void update($, work, x => (x && !x.active ? null : x)) })
        })
      }
      return { text: 'Powering up!', isTextDisplayOnly: true as const }
    } catch { return { text: "Couldn't power up just now." } }
  })

  on('turn.start', async ($, e, next) => {
    // a sub-agent starting: it joins the crew, and the main job carries on
    const id = e.agentId
    if (id !== undefined) {
      const since = await $.clock.now()
      await update($, crew, hs => {
        const others = hs.filter(h => h.id !== id)
        const shirt = SHIRTS.findIndex((_, i) => !others.some(h => h.shirt === i))
        return [...others, { id, kind: 'thinking' as const, label: 'Getting started', shirt: shirt < 0 ? others.length % SHIRTS.length : shirt, since, isNew: true }]
      })
      $.clock.after(1000, () => { void update($, crew, hs => hs.map(h => (h.id === id && h.isNew ? { ...h, isNew: false } : h))) })
      watchCrew($)
      return next(e)
    }
    clearTimer?.cancel(); clearTimer = null
    const now = await $.clock.now()
    await update($, work, () => ({ active: true, kind: 'thinking', label: 'Thinking it over', steps: 0, startedAt: now, summary: '' }) as Work)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const d = describe(e as { tool: string })
    const now = await $.clock.now()
    const id = e.agentId
    if (id !== undefined) await update($, crew, hs => hs.map(h => (h.id === id ? { ...h, kind: d.kind, label: d.label } : h)))
    await update($, work, (w): Work | null => {
      if (!w || !w.active) return w
      // a big job: on reaching step POWER_AT he powers up once, then stays transformed for the rest of the turn
      if (!w.powered && w.steps + 1 >= POWER_AT) return { ...w, kind: 'powering', label: 'Powering up for a big job', powered: true, chargeUntil: now + 3000 }
      if (w.chargeUntil && now < w.chargeUntil) return w
      // a helper's own steps show on the helper, not on the main robot
      if (id !== undefined) return w.kind === 'powering' ? { ...w, kind: 'helpers', label: 'Working with helpers' } : w
      return { ...w, kind: d.kind, label: d.label }
    })
    const result = await next(e)
    await update($, work, w => w && w.active ? { ...w, steps: w.steps + 1 } : w)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    // a sub-agent finishing: a happy hop, then it leaves; the main job isn't done yet
    const id = e.agentId
    if (id !== undefined) {
      await update($, crew, hs => hs.map(h => (h.id === id ? { ...h, kind: 'done' as const, label: 'Finished', isNew: false } : h)))
      $.clock.after(2000, () => { void update($, crew, hs => hs.filter(h => h.id !== id || h.kind !== 'done')) })
      return next(e)
    }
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
    const helpers = await read($, crew)
    const busy = busyOnes(helpers)
    // helpers can outlast the main job: keep showing them until they finish
    const w = await read($, work) ?? (helpers.length
      ? { active: true, kind: 'helpers' as const, label: '', steps: 0, startedAt: 0, summary: '' }
      : null)
    if (!w) return next(e)
    const isCrewOnly = !w.startedAt
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    // the bar fills toward the end as steps add up; it never claims a real percentage
    const value = isCrewOnly ? undefined : w.active ? 1 - Math.pow(0.82, w.steps + 1) : 1
    const team = busy.length ? count(busy.length) : ''
    const progress = isCrewOnly ? '' : w.active ? `step ${w.steps + 1}` : w.summary
    const figure = [progress, team].filter(Boolean).join(' · ') || 'finishing up'
    // while he's waiting on helpers, say what they're up to
    const only = busy.length === 1 ? busy[0] : undefined
    const label = w.kind === 'helpers' && helpers.length
      ? only ? `Helper: ${only.label}` : busy.length ? `${count(busy.length)} working` : 'Helpers finished'
      : w.label

    const { Progress } = ui
    // the bar draws its own label and figure, so they aren't repeated beside it
    const bar = <Progress label={label} value={value} valueText={figure} color={w.active ? '#d97757' : 'success'} />

    // the terminal draws no pictures: a text face stands in for the robot, beside the same bar
    if (e.surface === 'terminal' || !('Svg' in ui)) {
      return (
        <Box gap="sm">
          <Text color="claude">{w.powered && w.kind !== 'powering' ? TEXT_FACE[w.kind].replace('[o_o]', '[★_★]').replace('[^_^]', '[★▽★]') : TEXT_FACE[w.kind]}{w.kind === 'helpers' && helpers.length ? '[o]'.repeat(Math.min(helpers.length, MAX_MINIS) - 1) : ' ' + '[o]'.repeat(Math.min(helpers.length, MAX_MINIS))}</Text>
          <Box flexDirection="column" flexGrow={1}>{bar}</Box>
        </Box>
      )
    }

    const { Svg } = ui
    return (
      <Box gap="sm" alignItems="center">
        <Svg source={sprite(w.kind, w.powered, helpers)} alt={`Claude's helper: ${label}${team ? `, with ${team}` : ''}`} width={spriteWidth(helpers.length)} height={51} isInteractive />
        <Box flexDirection="column" flexGrow={1}>
          {bar}
        </Box>
      </Box>
    )
  })
}
