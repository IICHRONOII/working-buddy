export type Kind = 'thinking' | 'reading' | 'searching' | 'writing' | 'running' | 'shipping' | 'helpers' | 'powering' | 'done'
export type Work = { active: boolean; kind: Kind; label: string; steps: number; startedAt: number; summary: string; powered?: boolean; chargeUntil?: number }
// one sub-agent at work: what it's doing, its shirt colour, when it joined, and whether it's just arriving
export type Helper = { id: string; kind: Kind; label: string; shirt: number; since: number; isNew: boolean }

declare module 'claude-code' {
  interface PluginState {
    'working-buddy': { work: Work | null; crew: Helper[] }
  }
}
