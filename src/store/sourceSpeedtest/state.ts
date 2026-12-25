
export type SpeedtestSourceId = 'kw' | 'kg' | 'tx' | 'wy' | 'mg'

export interface SpeedtestRecord {
  latencyMs: number | null
  success: boolean
  error?: string
  lastTestedAt: number
}

/** matrix[apiId][source] */
export type SpeedtestMatrix = Record<string, Partial<Record<SpeedtestSourceId, SpeedtestRecord | undefined>>>

export type SourcePolicyMode = 'auto' | 'manual'

export interface SourcePolicy {
  mode: SourcePolicyMode
  /** manual 模式下固定使用的自定义源 id；auto 模式忽略 */
  apiId?: string
}

export type PolicyMap = Record<SpeedtestSourceId, SourcePolicy>

const defaultPolicy = (): PolicyMap => ({
  kw: { mode: 'auto' },
  kg: { mode: 'auto' },
  tx: { mode: 'auto' },
  wy: { mode: 'auto' },
  mg: { mode: 'auto' },
})

interface InitState {
  matrix: SpeedtestMatrix
  policy: PolicyMap
  running: boolean
  lastTestedAt: number
  autoTestOnStartup: boolean
}

const state: InitState = {
  matrix: {},
  policy: defaultPolicy(),
  running: false,
  lastTestedAt: 0,
  autoTestOnStartup: true,
}

export {
  state,
  defaultPolicy,
}
