import themeActions from '@/store/theme/action'
import { getTheme } from '@/theme/themes'
import { updateSetting } from './common'
import themeState from '@/store/theme/state'

export const setShouldUseDarkColors = (shouldUseDarkColors: boolean) => {
  themeActions.setShouldUseDarkColors(shouldUseDarkColors)
}

export const applyTheme = (theme: LX.Theme) => {
  themeActions.setTheme(theme)
}

export const setTheme = (id: string) => {
  const patch: Partial<LX.AppSetting> = { 'theme.id': id }
  // 跟随模式下按当前明暗记住所选主题，避免开跟随 / 昼夜切换时回落到默认 green/black
  if (themeState.shouldUseDarkColors) patch['theme.darkId'] = id
  else patch['theme.lightId'] = id
  updateSetting(patch)
  void getTheme().then(theme => {
    if (theme.id == themeState.theme.id) return
    applyTheme(theme)
  })
}
