import { useEffect, useState } from 'react'
import state from './state'

export const useWyAccount = () => {
  const [, update] = useState(0)

  useEffect(() => {
    const listener = () => update(n => n + 1)
    global.state_event.on('wyAccountUpdated', listener)
    return () => {
      global.state_event.off('wyAccountUpdated', listener)
    }
  }, [])

  return state
}
