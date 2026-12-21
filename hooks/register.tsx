import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Alert, Helper, Kind, PlanItem, Work } from '../types'

const work = atom({ plugin: 'working-buddy', key: 'work' } as const, null)
const crew = atom({ plugin: 'working-buddy', key: 'crew' } as const, [])
const plan = atom({ plugin: 'working-buddy', key: 'plan' } as const, [])
const alert = atom({ plugin: 'working-buddy', key: 'alert' } as const, null)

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
    case 'AskUserQuestion': {
      const first = (Array.isArray(e.questions) ? e.questions[0] : undefined) as { question?: unknown } | undefined
      return { kind: 'thinking', label: clip(String(first?.question ?? 'Asking you something'), 80) }
    }
    case 'ExitPlanMode': return { kind: 'thinking', label: 'Look over the plan' }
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

// ---------- when Claude is waiting for the person ----------

// a dialog the person opened themself ('dialog open') is no reason to wave
const NEEDS: { [waitingFor: string]: string } = {
  'permission prompt': 'I need your OK',
  'input needed': 'I have a question for you',
  'goal proposal': 'I need your OK on a goal',
  'sandbox request': 'I need your OK for extra access',
  'worker request': 'A helper needs your OK',
}
// an answer whose last line is a question leaves the next move to the person
function closingQuestion(answer: unknown) {
  const last = String(answer ?? '').trim().split('\n').pop()!.replace(/[*_`#>]/g, '').trim()
  if (!last.endsWith('?')) return ''
  return clip(last.split(/(?<=[.!?:])\s+/).pop() ?? last, 90)
}
const lasted = (ms: number) => {
  const secs = Math.max(1, Math.round(ms / 1000))
  return secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`
}

// ---------- real progress: the task list Claude keeps ----------

// keeping the list isn't work itself: these calls move the bar, and count as no step
const isPlanTool = (tool: string) => /^(TodoWrite|Task(Create|Update|List|Get))$|^mcp__ccd_turn__(update_plan|wrap_up)$/.test(tool)
type Loose = { [k: string]: unknown }
const list = (v: unknown): Loose[] => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []) as Loose[]
const statusOf = (v: unknown): PlanItem['status'] => (v === 'completed' || v === 'in_progress' ? v : 'pending')

// the list after one of those calls
function nextPlan(items: readonly PlanItem[], e: { tool: string } & Loose, result: unknown): PlanItem[] {
  const whole = (v: unknown) => list(v).map((t, i) => ({ id: String(i + 1), status: statusOf(t.status) }))
  const set = (id: string, status: PlanItem['status'], from = items) => from.map(t => (t.id === id ? { ...t, status } : t))
  switch (e.tool) {
    case 'TodoWrite': return whole(e.todos)
    case 'TaskCreate': {
      const id = (result as { task?: { id?: unknown } } | undefined)?.task?.id
      if (id === undefined) return [...items]
      // a finished list gives way to a new one
      const kept = items.every(t => t.status === 'completed') ? [] : items.filter(t => t.id !== String(id))
      return [...kept, { id: String(id), status: 'pending' }]
    }
    case 'TaskUpdate':
      if (e.status === 'deleted') return items.filter(t => t.id !== String(e.taskId))
      return e.status === undefined ? [...items] : set(String(e.taskId), statusOf(e.status))
    case 'mcp__ccd_turn__wrap_up': return items.map(t => ({ ...t, status: 'completed' as const }))
    case 'mcp__ccd_turn__update_plan': {
      if (Array.isArray(e.items)) return whole(e.items)
      let now = [...items]
      if (e.advance === true) {
        now = now.map(t => (t.status === 'in_progress' ? { ...t, status: 'completed' as const } : t))
        const next = now.find(t => t.status === 'pending')
        if (next) now = set(next.id, 'in_progress', now)
      }
      if (Array.isArray(e.done)) for (const n of e.done) now = set(String(n), 'completed', now)
      if (typeof e.start === 'number') now = set(String(e.start), 'in_progress', now)
      return now
    }
  }
  return [...items]
}
const doneOf = (items: readonly PlanItem[]) => items.filter(t => t.status === 'completed').length
// no list, no real figure: the bar creeps toward the end with each step and never gets there
const creep = (steps: number) => 1 - Math.pow(0.82, steps)
const tasksText = (items: readonly PlanItem[]) => `${doneOf(items)} of ${items.length} task${items.length === 1 ? '' : 's'}`

// ---------- how hard someone is working: steps in the last minute ----------

const MINUTE = 60_000
const beat = (beats: readonly number[], now: number) => [...beats, now].filter(t => now - t < MINUTE).slice(-40)
const PACE = ['taking it easy', 'steady', 'busy', 'working hard', 'flat out'] as const
const PACE_COLORS = ['#8a94a6', '#6cc58a', '#ffd45c', '#f2a65a', '#e5604d'] as const

// 0 to 4; someone who joined moments ago is judged on the time they've had
function paceOf(beats: readonly number[], since: number, now: number) {
  const span = Math.min(MINUTE, Math.max(20_000, now - since))
  const perMinute = (beats.filter(t => now - t < MINUTE).length * MINUTE) / span
  return perMinute >= 15 ? 4 : perMinute >= 8 ? 3 : perMinute >= 4 ? 2 : perMinute >= 1 ? 1 : 0
}

// five rising bars, lit up to the pace
function meter(pace: number) {
  const bars = PACE.map((_, i) => {
    const h = 4 + i * 3
    return `<rect x="${i * 5}" y="${16 - h}" width="4" height="${h}" fill="${i <= pace ? PACE_COLORS[pace] : '#8a94a6'}" opacity="${i <= pace ? 1 : 0.3}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" width="24" height="16" shape-rendering="crispEdges">${bars}</svg>`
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
  asking: [],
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
  thinking: [], helpers: [], powering: [], asking: [],
  reading: ['gpg', 'gpg', 'ggg'],
  searching: ['bb.', 'bb.', '..g'],
  writing: ['..y', '.y.', 'g..'],
  running: ['ggg', 'gbg', 'ggg'],
  shipping: ['.y.', 'yyy', '.y.'],
  done: ['..y', 'y.y', '.y.'],
}
const MAX_MINIS = 6 // more than this are counted in words, not drawn
const MAX_ROWS = 4 // helpers with a row of their own under the bar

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

function body(powered: boolean, pal?: Record<string, string>) {
  return powered
    ? rects(BODY.slice(2), 0, 3, pal ?? POWER_PAL) + rects(CROWN, 2, 0)
    : rects(BODY, 0, 1, pal)
}

// waving for the person, with a speech bubble. Stuck until they answer, he turns blue, waves
// fast and shows "!"; done with a question left for them, he keeps his colours and shows "?"
const ALERT_PAL: Record<string, string> = { o: '#3d9bff', O: '#2673cc' }
const ARM = ['kkk', 'kok', 'kok', 'kok', 'kok']
const BUBBLE = ['.yyy.', 'yyyyy', 'yyyyy', 'yyyyy', 'yyyyy', 'yyyyy', '.yyy.']
const BANG = ['k', 'k', 'k', '.', 'k']
const QUERY = ['kk.', '..k', '.k.', '...', '.k.']
function waving(powered: boolean, isStuck: boolean) {
  const pal = isStuck ? ALERT_PAL : powered ? POWER_PAL : PAL
  const x = 13 * PX, y = 13 * PX // his shoulder
  const wave = `<animateTransform attributeName="transform" type="rotate" values="5 ${x} ${y};40 ${x} ${y};5 ${x} ${y}" dur="${isStuck ? 0.45 : 0.9}s" repeatCount="indefinite"/>`
  const hop = `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX};0 0" dur="${isStuck ? 0.45 : 0.9}s" repeatCount="indefinite"/>`
  const pulse = isStuck ? `<animate attributeName="opacity" values="1;0.45;1" dur="0.9s" repeatCount="indefinite"/>` : ''
  return `<g>${hop}${body(powered, pal)}<g>${wave}${rects(ARM, 11, 9, pal)}</g></g>` +
    `<g>${pulse}${rects(BUBBLE, 13, 0)}${isStuck ? rects(BANG, 15, 1) : rects(QUERY, 14, 1)}</g>`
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

// drops of sweat flying off someone who's working hard
const sweat = (x: number, y: number) => [[-1, 0], [1, 0.35]].map(([dir, begin]) =>
  `<rect x="${x * PX}" y="${y * PX}" width="${PX}" height="${PX}" fill="#5aa9e6" opacity="0">` +
  `<animateTransform attributeName="transform" type="translate" values="0 0;${dir! * 2 * PX} -${PX};${dir! * 3 * PX} ${PX}" dur="0.7s" begin="${begin}s" repeatCount="indefinite"/>` +
  `<animate attributeName="opacity" values="0;1;0" dur="0.7s" begin="${begin}s" repeatCount="indefinite"/></rect>`).join('')

function buddy(kind: Kind, powered: boolean, isHard: boolean) {
  if (kind === 'asking') return waving(powered, false)
  if (kind === 'powering') return powerUp()
  const busy = kind !== 'done'
  // gentle bob while working, a hop when done; the prop wiggles; the antenna blinks
  const bob = busy
    ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX};0 0" dur="${isHard ? 0.4 : 0.8}s" repeatCount="indefinite"/>`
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
    `<g>${bob}${body(powered)}${antenna}<g>${wiggle}${rects(PROPS[kind], 11, 8, powered ? POWER_PAL : PAL)}</g></g>${dots}${isHard && busy ? sweat(7, 3) : ''}`
}

// the sub-agents stand beside him, in a drawing of their own so that a change to one
// doesn't restart his animation: up to three in front, the rest in a row behind
const crewWidth = (n: number) => Math.min(n, 3) * 11 * PX

function minis(helpers: readonly (Helper & { pace: number })[]) {
  const drawn = helpers.slice(0, MAX_MINIS).map((h, i) => {
    const [o, O] = SHIRTS[h.shirt % SHIRTS.length]!
    const isHard = h.pace >= 3 && h.kind !== 'done'
    const x = (i % 3) * 11, y = i < 3 ? 9 : 0
    const beat = `begin="-${i * 0.17}s" repeatCount="indefinite"`
    // busy ones bob out of step with each other; a finished one hops
    const move = h.kind === 'done'
      ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX};0 0" dur="0.4s" repeatCount="indefinite"/>`
      : `<animateTransform attributeName="transform" type="translate" values="0 0;0 -${PX / 2};0 0" dur="${isHard ? 0.35 : 0.7}s" ${beat}/>`
    // a new one beams in: a column of light, and he fades up inside it
    const beam = h.isNew
      ? `<rect x="${x * PX}" y="${y * PX}" width="${7 * PX}" height="${8 * PX}" fill="#7fd1c7" opacity="0"><animate attributeName="opacity" values="0.9;0" dur="0.8s" fill="freeze"/></rect>`
      : ''
    const fade = h.isNew ? `<animate attributeName="opacity" values="0;0;1" dur="0.8s" fill="freeze"/>` : ''
    const lamp = `<animate attributeName="opacity" values="1;0.2;1" dur="1.2s" ${beat}/>`
    return `<g>${fade}<g>${move}${rects(MINI.slice(1), x, y + 1, { o, O })}<g>${lamp}${rects(['a'], x + 3, y)}</g>${rects(MINI_PROPS[h.kind], x + 7, y + 4)}</g>${isHard ? sweat(x + 3, y + 1) : ''}</g>${beam}`
  })
  // the back row first, so the front row overlaps it
  return SVG_OPEN(crewWidth(helpers.length), H) + drawn.slice(3).join('') + drawn.slice(0, 3).join('') + '</svg>'
}

function sprite(kind: Kind, powered = false, isHard = false, isStuck = false) {
  return SVG_OPEN(W, H) + (isStuck ? waving(powered, true) : buddy(kind, powered, isHard)) + '</svg>'
}

// a text buddy for the terminal
const TEXT_FACE: Record<Kind, string> = {
  thinking: '[o_o] …', reading: '[o_o]▤', searching: '[o_o]⌕', writing: '[o_o]✎',
  running: '[o_o]▣', shipping: '[o_o]⇪', helpers: '[o_o][o]', powering: '[O_O]⚡ ~*~', asking: '[o_o]/ ?', done: '[^_^]✓',
}

// ---------- hooks ----------

const POWER_AT = 5 // he powers up as this step of a job begins, the helpers' steps included

const busyOnes = (helpers: readonly Helper[]) => helpers.filter(h => h.kind !== 'done')
const count = (n: number) => `${n} helper${n === 1 ? '' : 's'}`

// learn what each helper was sent to do, and drop any that ended without saying so (stopped, or lost in a reload)
async function tidyCrew($: EngineInterface) {
  const [now, agents] = [await $.clock.now(), await $.agent.list()]
  const live = new Set(agents.filter(a => a.status === 'running' || a.status === 'pending' || a.status === 'waiting').map(a => a.id))
  const keep = (h: Helper) => live.has(h.id) || now - h.since < 10_000
  const names = new Map(agents.map(a => [a.id, a.description]))
  const named = (h: Helper) => { const name = names.get(h.id); return name && name !== h.name ? { ...h, name } : h }
  if ((await read($, crew)).every(h => keep(h) && named(h) === h)) return
  await update($, crew, hs => hs.filter(keep).map(named))
}

// the charge is over: back to showing the step under way
async function endCharge($: EngineInterface) {
  const now = await $.clock.now()
  await update($, work, w => (w && w.active && w.kind === 'powering' && now >= (w.chargeUntil ?? 0)
    ? { ...w, kind: w.after?.kind ?? 'thinking', label: w.after?.label ?? 'Thinking it over' } : w))
}

// while anyone is working, look again every few seconds: at who's still here, and at how hard they're going
let isWatching = false
function keepWatch($: EngineInterface) {
  if (isWatching) return
  isWatching = true
  $.clock.after(5000, async () => {
    isWatching = false
    try {
      if ((await read($, crew)).length) await tidyCrew($)
      await endCharge($)
      const now = await $.clock.now()
      await update($, work, w => (w && w.active ? { ...w, lookedAt: now } : w))
      await update($, alert, a => (a ? { ...a, lookedAt: now } : a))
    } catch { /* try again next time */ }
    if ((await read($, crew)).length || (await read($, work))?.active || await read($, alert)) keepWatch($)
  })
}

export const register: Register = on => {
  let clearTimer: { cancel: () => void } | null = null
  // the calls under way, by what they say they're doing
  const open = new Map<object, string>()

  // the app says when it starts and stops waiting for the person, and on what
  on('session.state', async ($, e, next) => {
    const about = e.status === 'waiting' ? NEEDS[e.waitingFor ?? ''] : undefined
    const since = await $.clock.now()
    // name the call it's about only when there's no doubt which one that is
    const detail = open.size === 1 ? [...open.values()][0]! : ''
    await update($, alert, (): Alert | null => (about ? { about, detail, since } : null))
    if (about) keepWatch($)
    return next(e)
  })

  // a conversation that's cleared or swapped for another takes its question and task list with it
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') {
      await update($, work, () => null)
      await update($, plan, () => [])
      await update($, alert, () => null)
    }
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'power-up', description: 'Make the working buddy power up right now' })
    // one left over from before a reload, answered since
    try { if ((await $.session.info()).state?.status !== 'waiting') await update($, alert, () => null) } catch { /* it clears at the next change */ }
    // a reload takes the timers with it: finish what they were going to do
    const old = await read($, work)
    if (old && !old.active && old.kind === 'powering') await update($, work, () => null)
    if (old && !old.active && old.kind === 'done') clearTimer = $.clock.after(8000, () => { void update($, work, x => (x && !x.active && x.kind === 'done' ? null : x)) })
    if ((await read($, crew)).length || old?.active) keepWatch($)
    return next(e)
  })

  // /power-up: show the power-up on demand, mid-job or between jobs
  on('command.run', { command: 'power-up' }, async $ => {
    try {
      const now = await $.clock.now()
      const w = await read($, work)
      clearTimer?.cancel(); clearTimer = null
      if (w && w.active) {
        await update($, work, (x): Work | null => x && x.active ? { ...x, after: x.kind === 'powering' ? x.after : { kind: x.kind, label: x.label }, kind: 'powering', label: 'Powering up!', powered: true, chargeUntil: now + 3000 } : x)
        $.clock.after(3050, () => { void endCharge($) })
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
        return [...others, { id, kind: 'thinking' as const, name: 'Helper', label: 'Getting started', steps: 0, beats: [], plan: [], shirt: shirt < 0 ? others.length % SHIRTS.length : shirt, since, isNew: true }]
      })
      $.clock.after(1000, async () => {
        await update($, crew, hs => hs.map(h => (h.id === id && h.isNew ? { ...h, isNew: false } : h)))
        await tidyCrew($)
      })
      keepWatch($)
      return next(e)
    }
    clearTimer?.cancel(); clearTimer = null
    const now = await $.clock.now()
    await update($, work, () => ({ active: true, kind: 'thinking', label: 'Thinking it over', steps: 0, startedAt: now, summary: '', beats: [] }) as Work)
    keepWatch($)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (isPlanTool(e.tool)) {
      const done = await next(e)
      if (done.deny !== undefined || done.isError) return done
      const change = (items: readonly PlanItem[]) => nextPlan(items, e as { tool: string } & Loose, done.result)
      const who = e.agentId
      if (who !== undefined) await update($, crew, hs => hs.map(h => (h.id === who ? { ...h, plan: change(h.plan ?? []) } : h)))
      else if (!/^Task(List|Get)$/.test(e.tool)) {
        await update($, plan, change)
        // a list left over from an earlier job shows only once this one touches it
        const ask = e.tool === 'mcp__ccd_turn__wrap_up' ? clip(String((e as Loose).ask ?? ''), 90) : undefined
        await update($, work, w => (w && w.active ? { ...w, isPlanned: true, ...(ask === undefined ? {} : { ask }) } : w))
      }
      return done
    }
    const d = describe(e as { tool: string })
    const now = await $.clock.now()
    const id = e.agentId
    if (id !== undefined) await update($, crew, hs => hs.map(h => (h.id === id ? { ...h, kind: d.kind, label: d.label, steps: (h.steps ?? 0) + 1, beats: beat(h.beats ?? [], now) } : h)))
    else await update($, work, w => (w && w.active ? { ...w, beats: beat(w.beats ?? [], now) } : w))
    await update($, work, (w): Work | null => {
      if (!w || !w.active) return w
      // a big job: on reaching step POWER_AT he powers up once, then stays transformed for the rest of the turn
      if (!w.powered && (w.jobSteps ?? w.steps) + 1 >= POWER_AT) return { ...w, after: id === undefined ? d : { kind: w.kind, label: w.label }, kind: 'powering', label: 'Powering up for a big job', powered: true, chargeUntil: now + 3000 }
      // a helper's own steps show on the helper, not on the main robot
      if (id !== undefined) return w
      if (w.chargeUntil && now < w.chargeUntil) return { ...w, after: d }
      return { ...w, kind: d.kind, label: d.label }
    })
    if ((await read($, work))?.chargeUntil === now + 3000) $.clock.after(3050, () => { void endCharge($) })
    const call = {}
    open.set(call, d.label)
    try {
      const result = await next(e)
      await update($, work, w => w && w.active ? { ...w, steps: w.steps + (id === undefined ? 1 : 0), jobSteps: (w.jobSteps ?? w.steps) + 1 } : w)
      return result
    } finally { open.delete(call) }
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
      const time = lasted(now - w.startedAt)
      const tasks = await read($, plan)
      const steps = `${w.steps} step${w.steps === 1 ? '' : 's'}`
      const ask = e.reason === 'answer' ? w.ask || closingQuestion(e.answer) : ''
      const how = ask ? `Your turn: ${ask}` : e.reason === 'aborted' ? 'Stopped' : e.reason === 'answer' ? 'All done' : 'Finished'
      await update($, work, () => ({ ...w, active: false, kind: ask ? 'asking' : 'done', label: how, summary: [w.isPlanned && tasks.length ? tasksText(tasks) : '', steps, time].filter(Boolean).join(' · ') }) as Work)
      clearTimer?.cancel()
      // a question stays up until it's answered; anything else clears by itself
      if (!ask) clearTimer = $.clock.after(8000, () => { void update($, work, x => (x && !x.active ? null : x)) })
    }
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await $.clock.now()
    const helpers = (await read($, crew)).map(h => ({ ...h, pace: paceOf(h.beats ?? [], h.since, now) }))
    const busy = busyOnes(helpers)
    // helpers can outlast the main job: keep showing them until they finish
    const need = await read($, alert)
    const w = await read($, work) ?? (helpers.length || need
      ? { active: true, kind: 'helpers' as const, label: '', steps: 0, startedAt: 0, summary: '' } as Work
      : null)
    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    // opening a helper shows its own conversation; the app only allows it from a press like this
    const viewed = e.props.view?.agentId
    const show = async (agentId: string | undefined, name: string) => {
      const went = await $.ui.view(agentId === undefined ? {} : { agentId })
      if (went.deny !== undefined) $.ui.toast(`Couldn't open ${name}: ${went.deny}`)
    }
    const back = viewed === undefined ? null : <Button key="back" label="Back to main" onPress={() => show(undefined, 'the main conversation')} />
    // with nothing left to show, someone still reading a helper keeps the way back
    if (!w) return back ? <Box>{back}</Box> : next(e)
    const isCrewOnly = !w.startedAt
    // with a task list the bar is real: tasks done out of all of them. Without one it fills
    // toward the end as steps add up, and says "step 7" rather than claim a percentage
    const tasks = w.isPlanned ? await read($, plan) : []
    const value = isCrewOnly ? undefined
      : tasks.length ? doneOf(tasks) / tasks.length
      : w.active ? creep(w.steps + 1) : 1
    const isWaiting = w.kind === 'helpers' && helpers.length > 0
    const label = need ? `${need.about}${need.detail ? `: ${need.detail}` : ''}` : !isWaiting ? w.label : busy.length ? `${count(busy.length)} working` : 'Helpers finished'
    const team = busy.length && !isWaiting ? count(busy.length) : ''
    const progress = isCrewOnly ? '' : !w.active ? w.summary : tasks.length ? tasksText(tasks) : `step ${w.steps + 1}`
    const figure = [need ? `waiting ${lasted(now - need.since)}` : '', progress, team].filter(Boolean).join(' · ') || (busy.length ? 'in progress' : 'finishing up')
    const pace = w.active && !isCrewOnly && !need ? paceOf(w.beats ?? [], w.startedAt, now) : undefined
    const isFinished = !w.active && value === 1

    const { Progress } = ui
    // the bar draws its own label and figure, so they aren't repeated beside it
    const bar = <Progress label={label} value={value} valueText={figure} color={need ? ALERT_PAL.o : isFinished ? 'success' : '#d97757'} />
    const isText = e.surface === 'terminal' || !('Svg' in ui)
    const Pace = (p: number) => 'Svg' in ui && !isText
      ? <Box gap="xs" alignItems="center" width={15} flexShrink={0}><ui.Svg source={meter(p)} alt={`Pace: ${PACE[p]}`} width={24} height={16} /><Text dimColor>{PACE[p]}</Text></Box>
      : <Text color={PACE_COLORS[p]}>{'▂▃▅▆▇'.slice(0, p + 1)} {PACE[p]}</Text>

    // (nothing here may be called h: that's what the markup compiles to)
    // a row for each helper: what it was sent to do, what it's on now, and how hard it's going
    const room = isText ? Math.max(0, Math.floor(((e.props.maxRows ?? 12) - 3) / 2)) : MAX_ROWS
    const shown = helpers.slice(0, Math.min(MAX_ROWS, room))
    const hidden = helpers.length - shown.length
    const rows = shown.map(one => {
      const isDone = one.kind === 'done', own = one.plan ?? []
      const steps = `${one.steps ?? 0} step${one.steps === 1 ? '' : 's'}`
      const shirt = SHIRTS[one.shirt % SHIRTS.length]![0]
      return (
        <Box gap="sm" alignItems="center">
          <Text color={shirt}>●</Text>
          <Box flexDirection="column" flexGrow={1}>
            <Progress label={`${clip(one.name ?? 'Helper', 32)}: ${clip(one.label, 44)}`} value={isDone ? 1 : own.length ? doneOf(own) / own.length : creep(one.steps ?? 0)} valueText={own.length ? `${tasksText(own)} · ${steps}` : steps} color={isDone ? 'success' : shirt} />
          </Box>
          {isDone ? null : Pace(one.pace)}
          {one.id === viewed ? null : <Button key={`open-${one.id}`} label="Open" dimColor onPress={() => show(one.id, one.name ?? 'that helper')} />}
        </Box>
      )
    })
    const crewRows = [...rows, hidden > 0 && shown.length ? <Text dimColor>and {count(hidden)} more</Text> : null]

    // the terminal draws no pictures: a text face stands in for the robot, beside the same bars
    if (isText || !('Svg' in ui)) {
      return (
        <Box flexDirection="column">
        <Box gap="sm">
          <Text color={need ? ALERT_PAL.o : 'claude'}>{need ? '[o_o]/ !' : w.powered && w.kind !== 'powering' ? TEXT_FACE[w.kind].replace('[o_o]', '[★_★]').replace('[^_^]', '[★▽★]') : TEXT_FACE[w.kind]}{w.kind === 'helpers' && helpers.length ? '[o]'.repeat(Math.min(helpers.length, MAX_MINIS) - 1) : ' ' + '[o]'.repeat(Math.min(helpers.length, MAX_MINIS))}</Text>
          <Box flexDirection="column" flexGrow={1}>{bar}</Box>
          {pace === undefined ? null : Pace(pace)}
          {back}
        </Box>
        {crewRows}
        </Box>
      )
    }

    const { Svg } = ui
    // with real helpers beside him he doesn't also hold the little helper prop
    const held = w.kind === 'helpers' && helpers.length ? 'thinking' : w.kind
    return (
      <Box flexDirection="column" gap="xs">
        <Box gap="sm" alignItems="center">
          <Box>
            <Svg source={sprite(held, w.powered, (pace ?? 0) >= 3, need !== null)} alt={`Claude's helper: ${label}${team ? `, with ${team}` : ''}`} width={W} height={H} isInteractive />
            {helpers.length ? <Svg source={minis(helpers)} alt={`${count(helpers.length)} beside him`} width={crewWidth(helpers.length)} height={H} isInteractive /> : null}
          </Box>
          <Box flexDirection="column" flexGrow={1}>{bar}</Box>
          {pace === undefined ? null : Pace(pace)}
          {back}
        </Box>
        {crewRows}
      </Box>
    )
  })
}
