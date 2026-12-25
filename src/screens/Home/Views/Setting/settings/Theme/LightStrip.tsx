import { memo } from 'react'
import { View, TouchableOpacity } from 'react-native'

import CheckBoxItem from '../../components/CheckBoxItem'
import Text from '@/components/common/Text'
import { createStyle } from '@/utils/tools'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { setLightStripState } from '@/utils/nativeModules/lightStrip'

const PRESET_COLORS = [
  { name: '舒适蓝', value: '#3FA9F5' },
  { name: '青绿', value: '#2FD6A7' },
  { name: '柔紫', value: '#9B7BE8' },
  { name: '暖橙', value: '#FF8A5C' },
  { name: '绯红', value: '#E8453C' },
  { name: '薄荷绿', value: '#5EC96B' },
  { name: '柔粉', value: '#F27EA6' },
  { name: '琥珀', value: '#E8B33D' },
]

const syncState = (enabled: boolean, mode: string, color: string) => {
  setLightStripState(enabled, mode, color)
}

export default memo(() => {
  const theme = useTheme()
  const enable = useSettingValue('lightStrip.enable')
  const mode = useSettingValue('lightStrip.mode')
  const color = useSettingValue('lightStrip.color')

  const setEnable = (v: boolean) => {
    updateSetting({ 'lightStrip.enable': v })
    syncState(v, mode, color)
  }
  const setMode = (m: 'rhythm' | 'fixed') => {
    updateSetting({ 'lightStrip.mode': m })
    syncState(enable, m, color)
  }
  const setColor = (c: string) => {
    updateSetting({ 'lightStrip.color': c })
    syncState(enable, mode, c)
  }

  return (
    <View style={styles.content}>
      <CheckBoxItem check={enable} label="两侧律动灯带" onChange={setEnable} />
      {enable && (
        <View style={styles.body}>
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeBtn, mode === 'rhythm' ? styles.modeBtnActive : null]}
              onPress={() => { setMode('rhythm') }}
            >
              <Text size={13} color={mode === 'rhythm' ? theme['c-primary-font'] : theme['c-font-label']}>音乐律动</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, mode === 'fixed' ? styles.modeBtnActive : null]}
              onPress={() => { setMode('fixed') }}
            >
              <Text size={13} color={mode === 'fixed' ? theme['c-primary-font'] : theme['c-font-label']}>固定色</Text>
            </TouchableOpacity>
          </View>
          {mode === 'fixed' && (
            <View style={styles.swatchRow}>
              {PRESET_COLORS.map(c => (
                <TouchableOpacity
                  key={c.value}
                  onPress={() => { setColor(c.value) }}
                  style={[styles.swatch, { backgroundColor: c.value }, color === c.value ? styles.swatchActive : null]}
                  accessibilityLabel={c.name}
                />
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  )
})

const styles = createStyle({
  content: {
    marginTop: 5,
  },
  body: {
    paddingLeft: 25,
    paddingTop: 8,
    paddingBottom: 5,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.35)',
  },
  modeBtnActive: {
    borderColor: 'rgba(128,128,128,0.7)',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  swatchActive: {
    borderWidth: 2,
    borderColor: '#fff',
  },
})
