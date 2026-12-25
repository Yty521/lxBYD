import { NativeModules } from 'react-native'

const { UtilsModule } = NativeModules

/** 灯带视图挂载到当前 Activity（播放器页面进入时调用） */
export const attachLightStrip = (): void => {
  UtilsModule?.attachLightStrip?.()
}

/** 灯带视图移除（播放器页面离开时调用） */
export const detachLightStrip = (): void => {
  UtilsModule?.detachLightStrip?.()
}

/** 下发灯带配置：是否开启、模式（rhythm/fixed）、固定色 #RRGGBB */
export const setLightStripState = (enabled: boolean, mode: string, color: string): void => {
  UtilsModule?.setLightStripState?.(enabled, mode, color)
}
