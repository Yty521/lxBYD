
import { AppState } from 'react-native'
import { getIsSupportedAutoTheme, onAppearanceChange } from '@/utils/tools'
import { getAmbientLightLux } from '@/utils/nativeModules/utils'
import { setShouldUseDarkColors, applyTheme } from '@/core/theme'
import { getTheme } from '@/theme/themes'
import settingState from '@/store/setting/state'
import StatusBar from '@/components/common/StatusBar'

type Scheme = 'light' | 'dark' | 'unknown'

/**
 * 白天/夜间光照度分界（车机实测：白天 2880 lux、夜间 0 lux）。
 * >= 100 lux 判白天，<= 30 lux 判夜间，中间过渡区间保持上一状态防抖动。
 */
const LIGHT_DAY_THRESHOLD = 100
const LIGHT_NIGHT_THRESHOLD = 30

/** 本地时段兜底：夜间 19:00 至次日 6:00 判为夜间（光照读不到时使用）。 */
const isNightByTime = (): boolean => {
  const h = new Date().getHours()
  return h >= 19 || h < 6
}

// 过渡区间（30~100 lux）保持上一状态，避免黄昏/地库光线波动反复切主题。
let lastLuxScheme: Scheme | null = null

const schemeFromLux = (lux: number, prev: Scheme | null): Scheme | null => {
  if (lux < 0) return null
  if (lux >= LIGHT_DAY_THRESHOLD) return 'light'
  if (lux <= LIGHT_NIGHT_THRESHOLD) return 'dark'
  return prev
}

const readLuxScheme = async(): Promise<Scheme | null> => {
  try {
    const lux = await getAmbientLightLux()
    const scheme = schemeFromLux(lux, lastLuxScheme)
    console.log('[theme] ambientLux=', lux, '=>', scheme)
    return scheme
  } catch (err) {
    console.log('[theme] read ambient lux failed', err)
    return null
  }
}

const applyAutoTheme = async() => {
  // 1. 光线传感器为主信号（车机系统 uiMode 固定深色、近光灯被权限拒绝，均不可用）
  const luxScheme = await readLuxScheme()
  let scheme: Scheme
  if (luxScheme) {
    scheme = luxScheme
    lastLuxScheme = luxScheme
  } else {
    // 2. 光照读不到时回落时段兜底
    scheme = isNightByTime() ? 'dark' : 'light'
    console.log('[theme] lux unavailable, time fallback=', scheme)
  }
  setShouldUseDarkColors(scheme === 'dark')
  if (settingState.setting['common.isAutoTheme']) void getTheme().then(applyTheme)
}

// 光线变化不一定触发系统回调，前台轻量轮询光照度，跨边时才刷新主题。
let lightTimer: ReturnType<typeof setInterval> | null = null

const startLightPolling = () => {
  if (lightTimer) return
  lightTimer = setInterval(async() => {
    if (AppState.currentState !== 'active') return
    const luxScheme = await readLuxScheme()
    if (luxScheme && luxScheme !== lastLuxScheme) {
      lastLuxScheme = luxScheme
      void applyAutoTheme()
    }
  }, 2000)
}

/** 设置页切换“跟随系统”后，重新读取昼夜并刷新主题 */
export const refreshAutoTheme = applyAutoTheme

export default async(setting: LX.AppSetting) => {
  if (getIsSupportedAutoTheme()) {
    await applyAutoTheme()
    startLightPolling()

    onAppearanceChange(() => {
      // 昼夜切换（configChanges 已声明 uiMode，Activity 不重建），重新读取光照
      void applyAutoTheme()
    })
  }

  applyTheme(await getTheme())

  global.state_event.on('themeUpdated', (theme) => {
    StatusBar.setBarStyle(theme.isDark ? 'light-content' : 'dark-content')
  })
}
