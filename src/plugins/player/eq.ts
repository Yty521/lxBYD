import { EQ_FREQUENCIES, EQ_ENTRY_VISIBLE } from '@/config/equalizer'
import { applyEqualizer } from '@/utils/nativeModules/eq'
import settingState from '@/store/setting/state'

/** 按当前设置把均衡器档位同步到原生软件 DSP；未启用或平直曲线时原生侧直通 */
export const syncEqToNative = () => {
  if (!EQ_ENTRY_VISIBLE) return
  const s = settingState.setting
  const enabled = s['player.equalizerEnabled']
  applyEqualizer(enabled, [...s['player.equalizerBands']], [...EQ_FREQUENCIES])
}
