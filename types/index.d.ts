export type Kind = 'thinking' | 'reading' | 'searching' | 'writing' | 'running' | 'shipping' | 'helpers' | 'powering' | 'asking' | 'done'
export type Work = { active: boolean; kind: Kind; label: string; steps: number; startedAt: number; summary: string; powered?: boolean; chargeUntil?: number; beats?: number[]; lookedAt?: number; isPlanned?: boolean; ask?: string; jobSteps?: number; after?: { kind: Kind; label: string } }

// Claude is stuck until the person answers: what it needs, the call it's about when that's certain, and since when
export type Alert = { about: string; detail: string; since: number; lookedAt?: number }

// one entry of the task list Claude keeps for a job
export type PlanItem = { id: string; status: 'pending' | 'in_progress' | 'completed' }
// one sub-agent at work: what it's doing, its shirt colour, when it joined, whether it's just arriving,
// what it was sent to do, its steps so far, when its recent steps began, and its own task list
export type Helper = { id: string; kind: Kind; label: string; shirt: number; since: number; isNew: boolean; name?: string; steps?: number; beats?: number[]; plan?: PlanItem[] }

declare module 'claude-code' {
  interface PluginState {
    'working-buddy': { work: Work | null; crew: Helper[]; plan: PlanItem[]; alert: Alert | null }
  }
}
