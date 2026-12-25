import { memo, useMemo } from 'react'
import { View, ScrollView } from 'react-native'

import SubTitle from '../../components/SubTitle'
import CheckBox from '@/components/common/CheckBox'
import Button from '../../components/Button'
import Text from '@/components/common/Text'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { useMatrix, usePolicy, useSpeedtestStatus } from '@/store/sourceSpeedtest'
import { useUserApiList } from '@/store/userApi'
import {
  SPEEDTEST_SOURCES,
  resolveApiIdForSource,
  runSpeedtest,
  setPolicyItem,
  setAutoTestOnStartup,
} from '@/core/sourceSpeedtest'

const formatTime = (ts: number) => {
  if (!ts) return '-'
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const SourceBlock = ({ source }: { source: import('@/store/sourceSpeedtest').SpeedtestSourceId }) => {
  const t = useI18n()
  const theme = useTheme()
  const matrix = useMatrix()
  const policy = usePolicy()
  const list = useUserApiList()
  const currentPolicy = policy[source]
  const bestApiId = resolveApiIdForSource(source)

  const label = t(`setting_source_speedtest_source_${source}`)

  return (
    <View style={styles.sourceBlock}>
      <Text style={styles.sourceTitle} color={theme['c-primary-font']}>{label}</Text>

      <CheckBox
        marginBottom={5}
        check={currentPolicy.mode === 'auto'}
        onChange={() => { setPolicyItem(source, { mode: 'auto' }) }}
      >
        <Text size={14}>{t('setting_source_speedtest_auto')}</Text>
      </CheckBox>

      {
        list.map(api => {
          const record = matrix[api.id]?.[source]
          const isManualSelected = currentPolicy.mode === 'manual' && currentPolicy.apiId === api.id
          const isBest = currentPolicy.mode === 'auto' && bestApiId === api.id
          const latency = record?.success && record.latencyMs != null
            ? `${record.latencyMs} ms`
            : record == null
              ? '—'
              : t('setting_source_speedtest_failed')
          const errorDetail = record && !record.success && record.error
            ? record.error.length > 60 ? `${record.error.substring(0, 60)}…` : record.error
            : null
          return (
            <CheckBox
              key={api.id}
              marginBottom={5}
              check={isManualSelected}
              onChange={() => { setPolicyItem(source, { mode: 'manual', apiId: api.id }) }}
            >
              <View>
                <Text size={14}>
                  {api.name}
                  <Text size={13} color={theme['c-500']}>  {latency}</Text>
                  {isBest ? <Text size={13} color={theme['c-primary-font']}>  ●</Text> : null}
                </Text>
                {errorDetail ? <Text size={12} color={theme['c-500']}>  {errorDetail}</Text> : null}
              </View>
            </CheckBox>
          )
        })
      }
    </View>
  )
}

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const status = useSpeedtestStatus()

  const statusText = useMemo(() => {
    if (status.running) return t('setting_source_speedtest_running')
    return `${t('setting_source_speedtest_last')}${formatTime(status.lastTestedAt)}`
  }, [status, t])

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps={'always'}>
      <SubTitle title={t('setting_source_speedtest')}>
        <CheckBox
          marginBottom={10}
          check={status.autoTestOnStartup}
          onChange={() => { setAutoTestOnStartup(!status.autoTestOnStartup) }}
        >
          <Text size={14}>{t('setting_source_speedtest_auto_startup')}</Text>
        </CheckBox>
        <View style={styles.btnRow}>
          <Button onPress={() => { void runSpeedtest() }} disabled={status.running}>
            {t('setting_source_speedtest_retest')}
          </Button>
          <Text size={13} color={theme['c-500']}>{statusText}</Text>
        </View>
      </SubTitle>

      <SubTitle title={t('setting_source_speedtest_matrix')}>
        {SPEEDTEST_SOURCES.map(source => <SourceBlock key={source} source={source} />)}
      </SubTitle>
    </ScrollView>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
    paddingLeft: 25,
    paddingRight: 25,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
  },
  sourceBlock: {
    marginBottom: 15,
  },
  sourceTitle: {
    marginBottom: 8,
  },
})
