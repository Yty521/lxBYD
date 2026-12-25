import { NativeModules } from 'react-native'

const { EqModule } = NativeModules

/** 下发软件 DSP 均衡器：是否启用、各频段增益(dB)、对应中心频率(Hz) */
export const applyEqualizer = (enabled: boolean, bands: number[], frequencies: number[]): void => {
  if (!EqModule?.applyEqualizer) return
  EqModule.applyEqualizer(enabled, bands, frequencies)
}

/** 释放音频效果（应用退出时调用） */
export const destroyEq = (): void => {
  EqModule?.destroy?.()
}
