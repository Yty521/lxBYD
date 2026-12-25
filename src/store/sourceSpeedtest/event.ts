import Event from '@/event/Event'

class SourceSpeedtestEvent extends Event {
  matrix_changed(matrix: import('./state').SpeedtestMatrix) {
    this.emit('matrix_changed', matrix)
  }

  policy_changed(policy: import('./state').PolicyMap) {
    this.emit('policy_changed', policy)
  }

  status_changed(status: { running: boolean, lastTestedAt: number, autoTestOnStartup: boolean }) {
    this.emit('status_changed', status)
  }

  policy_item_changed(source: import('./state').SpeedtestSourceId, policy: import('./state').SourcePolicy) {
    this.emit('policy_item_changed', source, policy)
  }
}

type EventMethods = Omit<EventType, keyof Event>

declare class EventType extends SourceSpeedtestEvent {
  on<K extends keyof EventMethods>(event: K, listener: EventMethods[K]): any
  off<K extends keyof EventMethods>(event: K, listener: EventMethods[K]): any
}

type SourceSpeedtestEventTypes = Omit<EventType, keyof Omit<Event, 'on' | 'off'>>

export const event: SourceSpeedtestEventTypes = new SourceSpeedtestEvent()
