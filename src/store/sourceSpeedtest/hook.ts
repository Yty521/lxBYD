import { useEffect, useState } from 'react'
import { state } from './state'
import { event } from './event'

export const useMatrix = () => {
  const [value, update] = useState(state.matrix)
  useEffect(() => {
    event.on('matrix_changed', update)
    return () => { event.off('matrix_changed', update) }
  }, [])
  return value
}

export const usePolicy = () => {
  const [value, update] = useState(state.policy)
  useEffect(() => {
    event.on('policy_changed', update)
    return () => { event.off('policy_changed', update) }
  }, [])
  return value
}

export const useSpeedtestStatus = () => {
  const [value, update] = useState({ running: state.running, lastTestedAt: state.lastTestedAt, autoTestOnStartup: state.autoTestOnStartup })
  useEffect(() => {
    event.on('status_changed', update)
    return () => { event.off('status_changed', update) }
  }, [])
  return value
}
