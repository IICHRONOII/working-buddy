export type Kind = 'thinking' | 'reading' | 'searching' | 'writing' | 'running' | 'shipping' | 'helpers' | 'done'
export type Work = { active: boolean; kind: Kind; label: string; steps: number; startedAt: number; summary: string }

declare module 'claude-code' {
  interface PluginState {
    'working-buddy': { work: Work | null }
  }
}
