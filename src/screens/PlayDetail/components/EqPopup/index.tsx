import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Popup, { type PopupType, type PopupProps } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Slider from '@/components/common/Slider'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import {
  EQ_FREQUENCIES,
  EQ_MIN_DB,
  EQ_MAX_DB,
  EQ_STEP,
  EQ_PRESETS,
  EQ_CUSTOM_ID,
  type EqPreset,
} from '@/config/equalizer'
import { syncEqToNative } from '@/plugins/player/eq'
import { createStyle } from '@/utils/tools'

export interface EqPopupType {
  show: () => void
}

export interface EqPopupProps extends Omit<PopupProps, 'children'> {}

const fmtFreq = (hz: number) => (hz >= 1000 ? `${hz / 1000}kHz` : `${hz}Hz`)

const PRESET_LABEL_KEY: Record<string, string> = {
  flat: 'eq_preset_flat',
  pop: 'eq_preset_pop',
  rock: 'eq_preset_rock',
  classical: 'eq_preset_classical',
  jazz: 'eq_preset_jazz',
  hiphop: 'eq_preset_hiphop',
  vocal: 'eq_preset_vocal',
  dance: 'eq_preset_dance',
  acoustic: 'eq_preset_acoustic',
  gufeng: 'eq_preset_gufeng',
  electronic: 'eq_preset_electronic',
  bass: 'eq_preset_bass',
  treble: 'eq_preset_treble',
  live: 'eq_preset_live',
  [EQ_CUSTOM_ID]: 'eq_preset_custom',
}

const EqPopup = forwardRef<EqPopupType, EqPopupProps>((props, ref) => {
  const popupRef = useRef<PopupType>(null)
  const [visible, setVisible] = useState(false)
  const theme = useTheme()
  const t = useI18n()

  const enabled = useSettingValue('player.equalizerEnabled')
  const presetId = useSettingValue('player.equalizerPreset')
  const bands = useSettingValue('player.equalizerBands')

  const isCustom = presetId === EQ_CUSTOM_ID

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => {
          popupRef.current?.setVisible(true)
        })
      }
    },
  }))

  const toggleEnabled = (value: boolean) => {
    updateSetting({ 'player.equalizerEnabled': value })
    syncEqToNative()
  }

  const hasNonZero = (list: number[]) => list.some(v => Math.abs(v) > 0.01)

  const selectPreset = (preset: EqPreset) => {
    // 选非平直预设时自动启用音效，避免只改曲线而开关未开、DSP 仍直通。
    const next: Record<string, unknown> = {
      'player.equalizerPreset': preset.id,
      'player.equalizerBands': [...preset.bands],
    }
    if (hasNonZero(preset.bands)) next['player.equalizerEnabled'] = true
    updateSetting(next)
    syncEqToNative()
  }

  const selectCustom = () => {
    updateSetting({ 'player.equalizerPreset': EQ_CUSTOM_ID })
    syncEqToNative()
  }

  const changeBand = (index: number, db: number) => {
    const next = bands.map((v, i) => (i === index ? Math.round(db * 10) / 10 : v))
    updateSetting({ 'player.equalizerBands': next, 'player.equalizerPreset': EQ_CUSTOM_ID, 'player.equalizerEnabled': true })
    syncEqToNative()
  }

  const reset = () => {
    updateSetting({
      'player.equalizerPreset': 'flat',
      'player.equalizerBands': EQ_FREQUENCIES.map(() => 0),
    })
    syncEqToNative()
  }

  const formatDb = (db: number) => {
    const v = Math.round(db * 10) / 10
    return v > 0 ? `+${v}` : `${v}`
  }

  return (
    visible
      ? (
          <Popup ref={popupRef} title={t('eq_title')} position="bottom" {...props}>
            <ScrollView keyboardShouldPersistTaps="always">
              <View style={styles.container}>
                <View style={styles.row}>
                  <TouchableOpacity style={styles.switchBtn} onPress={() => toggleEnabled(!enabled)}>
                    <Icon
                      name={enabled ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={18}
                      color={enabled ? theme['c-primary-font'] : theme['c-font-label']}
                    />
                    <Text style={styles.switchLabel}>{t('eq_enable')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={reset}>
                    <Text color={theme['c-font-label']}>{t('eq_reset')}</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
                  {EQ_PRESETS.map(preset => {
                    const active = presetId === preset.id
                    return (
                      <TouchableOpacity
                        key={preset.id}
                        style={{ ...styles.chip, backgroundColor: active ? theme['c-primary-alpha-500'] : 'transparent' }}
                        onPress={() => selectPreset(preset)}
                      >
                        <Text color={active ? theme['c-primary-font'] : theme['c-font']} size={13}>
                          {t(PRESET_LABEL_KEY[preset.id] ?? preset.id)}
                        </Text>
                      </TouchableOpacity>
                    )
                  })}
                  <TouchableOpacity
                    style={{ ...styles.chip, backgroundColor: isCustom ? theme['c-primary-alpha-500'] : 'transparent' }}
                    onPress={selectCustom}
                  >
                    <Text color={isCustom ? theme['c-primary-font'] : theme['c-font']} size={13}>
                      {t(PRESET_LABEL_KEY[EQ_CUSTOM_ID])}
                    </Text>
                  </TouchableOpacity>
                </ScrollView>

                {isCustom && (
                  <View style={styles.bands}>
                    {EQ_FREQUENCIES.map((hz, index) => (
                      <View key={hz} style={styles.bandRow}>
                        <Text style={styles.freqLabel} size={12} color={theme['c-font-label']}>
                          {fmtFreq(hz)}
                        </Text>
                        <Slider
                          minimumValue={EQ_MIN_DB}
                          maximumValue={EQ_MAX_DB}
                          step={EQ_STEP}
                          value={bands[index] ?? 0}
                          onValueChange={value => changeBand(index, value)}
                        />
                        <Text style={styles.dbLabel} size={12} color={theme['c-font-label']}>
                          {formatDb(bands[index] ?? 0)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </ScrollView>
          </Popup>
        )
      : null
  )
})

const styles = createStyle({
  container: {
    paddingTop: 5,
    paddingLeft: 15,
    paddingRight: 15,
    paddingBottom: 15,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchLabel: {
    paddingLeft: 8,
  },
  chips: {
    flexGrow: 0,
    paddingVertical: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.3)',
  },
  bands: {
    paddingTop: 5,
  },
  bandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  freqLabel: {
    width: 58,
  },
  dbLabel: {
    width: 42,
    textAlign: 'right',
  },
})

export default EqPopup
