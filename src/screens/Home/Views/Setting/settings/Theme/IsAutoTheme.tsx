import { memo } from 'react'
import { View } from 'react-native'

import CheckBoxItem from '../../components/CheckBoxItem'
import { createStyle, getIsSupportedAutoTheme } from '@/utils/tools'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { getTheme } from '@/theme/themes'
import { applyTheme } from '@/core/theme'
import { refreshAutoTheme } from '@/core/init/theme'
import themeState from '@/store/theme/state'

const isSupportedAutoTheme = getIsSupportedAutoTheme()

export default memo(() => {
  const t = useI18n()
  const isAutoTheme = useSettingValue('common.isAutoTheme')
  const setIsAutoTheme = (isAutoTheme: boolean) => {
    updateSetting({ 'common.isAutoTheme': isAutoTheme })
    if (isAutoTheme) {
      // 开启跟随前把当前在用主题记到对应时段，避免旧设置里默认 green/black 被取到而跳色
      const currentId = themeState.theme.id
      if (currentId) {
        updateSetting(themeState.shouldUseDarkColors
          ? { 'theme.darkId': currentId }
          : { 'theme.lightId': currentId })
      }
      // 开启跟随：重新读取系统昼夜后落主题
      void refreshAutoTheme()
    } else {
      void getTheme().then(theme => {
        if (theme.id == themeState.theme.id) return
        applyTheme(theme)
      })
    }
  }


  return (
    isSupportedAutoTheme
      ? (
          <View style={styles.content}>
            <CheckBoxItem check={isAutoTheme} label={t('setting_basic_theme_auto_theme')} onChange={setIsAutoTheme} />
          </View>
        )
      : null
  )
})

const styles = createStyle({
  content: {
    marginTop: 5,
    // marginBottom: 5,
  },
})
