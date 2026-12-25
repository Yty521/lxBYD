import { state, type SpeedtestMatrix, type PolicyMap, type SpeedtestSourceId, type SourcePolicy } from './state'
import { event } from './event'

export const setMatrix = (matrix: SpeedtestMatrix) => {
  state.matrix = matrix
  event.matrix_changed(matrix)
}

export const setRecord = (apiId: string, source: SpeedtestSourceId, record: import('./state').SpeedtestRecord) => {
  if (!state.matrix[apiId]) state.matrix[apiId] = {}
  state.matrix[apiId][source] = record
  event.matrix_changed({ ...state.matrix })
}

export const setPolicy = (policy: PolicyMap) => {
  state.policy = policy
  event.policy_changed(policy)
}

export const setPolicyItem = (source: SpeedtestSourceId, policy: SourcePolicy) => {
  state.policy[source] = policy
  event.policy_item_changed(source, policy)
  event.policy_changed({ ...state.policy })
}

export const setRunning = (running: boolean) => {
  state.running = running
  event.status_changed({ running: state.running, lastTestedAt: state.lastTestedAt, autoTestOnStartup: state.autoTestOnStartup })
}

export const setLastTestedAt = (lastTestedAt: number) => {
  state.lastTestedAt = lastTestedAt
  event.status_changed({ running: state.running, lastTestedAt: state.lastTestedAt, autoTestOnStartup: state.autoTestOnStartup })
}

export const setAutoTestOnStartup = (enable: boolean) => {
  state.autoTestOnStartup = enable
  event.status_changed({ running: state.running, lastTestedAt: state.lastTestedAt, autoTestOnStartup: state.autoTestOnStartup })
}
