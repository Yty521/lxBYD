import { forwardRef, memo, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import Popup, { type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import Button from '../components/Button'
import { useTheme } from '@/store/theme/hook'
import { createStyle, clipboardWriteText } from '@/utils/tools'
import { getDiagnosticInfo, probeAudioLevel, requestBydRead, probeIalColor, type DiagnosticInfo, type DiagnosticEffect, type DiagnosticDsp, type DiagnosticAudioLevel, type DiagnosticIalColor } from '@/utils/nativeModules/utils'
import { tryoutReport } from '@/core/player/tryoutGuard'

export interface DiagnosePopupType {
  show: () => void
}

type DiagnoseProps = object

const boolText = (v: boolean) => v ? '是' : '否'

const formatEffect = (label: string, fx: DiagnosticEffect) => {
  const err = fx.error ? ` 错误=${fx.error}` : ''
  const bands = fx.bandCount ? ` 频段=${fx.bandCount}` : ''
  return `${label}: 构造=${boolText(fx.constructed)} 可控=${boolText(fx.hasControl)} 启用=${boolText(fx.enabled)}${bands}${err}`
}

const formatEqualizerBands = (fx: DiagnosticEffect) => {
  if (!fx.bands?.length) return []
  return fx.bands.map((b, i) => `  · band${i} ${b.hz}Hz: ${(b.levelMb / 100).toFixed(1)}dB`)
}

const formatDsp = (dsp: DiagnosticDsp) => {
  const lines: string[] = []
  if (dsp.error) {
    lines.push(`软件DSP: 错误=${dsp.error}`)
    return lines
  }
  lines.push(`软件DSP: 已配置=${boolText(dsp.configured)} 编码受支持=${boolText(dsp.encodingSupported)} 启用=${boolText(dsp.enabled)}`)
  lines.push(`  编码=${dsp.encoding} 声道=${dsp.channels} 采样率=${dsp.sampleRate}`)
  lines.push(`  configure=${dsp.configureCount} queueInput=${dsp.queueInputCount} 滤波=${dsp.filteredCount} 直通=${dsp.bypassCount} 异常=${dsp.errorStreak}`)
  if (dsp.lastError) lines.push(`  最近异常=${dsp.lastError}`)
  lines.push(`  增益(dB): ${dsp.gains.map(g => g.toFixed(1)).join(' / ')}`)
  if (typeof dsp.preampDb === 'number') lines.push(`  前置余量: ${dsp.preampDb.toFixed(1)}dB`)
  return lines
}

const phaseText: Record<typeof tryoutReport.phase, string> = {
  idle: '未检测到试听',
  detected: '判定为试听·待换源',
  searching: '正在跨源找候选',
  switched: '已切换到其他源',
  failed: '换源失败',
}

const formatTryout = (r: typeof tryoutReport): string[] => {
  const meta = Number.isFinite(r.metaSec) ? `${r.metaSec.toFixed(0)}s` : '无元数据'
  const lines = [`试听兜底: ${phaseText[r.phase]}`]
  if (r.name) lines.push(`  曲目: ${r.name} - ${r.singer}`)
  if (r.phase !== 'idle') lines.push(`  真实时长=${r.realSec.toFixed(0)}s 元数据=${meta} 候选=${r.candidateCount} 已试=${r.triedSources || '-'}`)
  if (r.error) lines.push(`  错误: ${r.error}`)
  return lines
}

const formatDiagnostic = (d: DiagnosticInfo, r: typeof tryoutReport, level: DiagnosticAudioLevel | null, ial: DiagnosticIalColor | null): string => {
  const lines: string[] = []
  lines.push('=== 洛雪 BYD 车机诊断信息 ===')
  lines.push(`测试开关: 播放电平律动=${d.switches.levelReactive ? '开' : '关'}  氛围灯联动=${d.switches.ambientLinkage ? '开' : '关'}`)

  lines.push('[环境]')
  lines.push(`品牌: ${d.env.brand}`)
  lines.push(`厂商: ${d.env.manufacturer}`)
  lines.push(`型号: ${d.env.model}`)
  lines.push(`设备: ${d.env.device}`)
  lines.push(`产品: ${d.env.product}`)
  lines.push(`Android: ${d.env.androidRelease} (SDK ${d.env.sdkInt})`)
  lines.push(`包名: ${d.env.packageName}`)
  lines.push(`版本: ${d.env.versionName} (code ${d.env.versionCode})`)

  lines.push('[主题/昼夜]')
  lines.push(`系统方案: ${d.theme.systemScheme} (mask ${d.theme.systemMask})`)
  lines.push(`应用方案: ${d.theme.appScheme} (mask ${d.theme.appMask})`)
  lines.push(`活动方案: ${d.theme.activityScheme} (mask ${d.theme.activityMask})`)
  lines.push(`UiModeManager.nightMode: ${d.theme.nightMode} (0 auto / 1 no / 2 yes)`)
  lines.push(`亮度: ${d.theme.brightness}  亮度模式: ${d.theme.brightnessMode} (0 手动 / 1 自动)`)
  lines.push(`光线传感器存在: ${boolText(d.theme.sensors.lightSensorPresent)}  传感器数量: ${d.theme.sensors.count}`)
  lines.push(`当前光照度: ${d.theme.sensors.lightLux < 0 ? '无读数' : `${d.theme.sensors.lightLux} lux`}`)
  for (const s of d.theme.sensors.list) {
    lines.push(`  · [type ${s.type}] ${s.name} / ${s.vendor} 分辨率=${s.resolution} 量程=${s.maxRange}`)
  }

  lines.push('[近光灯反射]')
  lines.push(`类加载: ${boolText(d.beam.classFound)}  实例: ${boolText(d.beam.instanceFound)}`)
  lines.push(`可读: ${boolText(d.beam.available)}  状态: ${d.beam.state}  raw=${d.beam.raw}`)
  if (d.beam.error) lines.push(`错误: ${d.beam.error}`)

  lines.push('[氛围灯通道]')
  lines.push(`请求监听: ${d.ambient.listenRequested ? '是' : '否'}`)
  lines.push(`SettingDevice: 类=${boolText(d.ambient.classFound)} 实例=${boolText(d.ambient.instanceFound)} 监听方法=${boolText(d.ambient.registerListenerExists)}`)
  if (d.ambient.listenerParam) lines.push(`  监听参数: ${d.ambient.listenerParam}`)
  lines.push(`  监听实例: 分配=${boolText(d.ambient.listenerInstantiated)} 注册成功=${boolText(d.ambient.registered)}`)
  if (d.ambient.instantiateError) lines.push(`  分配错误: ${d.ambient.instantiateError}`)
  if (d.ambient.registerError) lines.push(`  注册错误: ${d.ambient.registerError}`)
  if (d.ambient.unregisterError) lines.push(`  注销错误: ${d.ambient.unregisterError}`)
  lines.push(`  无参 getter(${d.ambient.getters.length}): ${d.ambient.getters.join(', ') || '无'}`)
  for (const gv of d.ambient.getterValues.slice(0, 24)) {
    lines.push(`  · ${gv.name}=${gv.error ? `错误 ${gv.error}` : String(gv.value)}`)
  }
  if (d.ambient.error) lines.push(`错误: ${d.ambient.error}`)

  lines.push('[氛围灯采样]')
  if (ial) {
    lines.push(`轮询: 成功=${boolText(ial.ok)} 读数=${ial.successReads}/${ial.reads} 跳变=${ial.transitions} 耗时=${ial.elapsedMs.toFixed(0)}ms`)
    if (ial.ok) lines.push(`  最新: 颜色=${ial.lastColorHex} 亮度=${ial.lastBrightness} 区域=${ial.lastArea}`)
    if (ial.colors.length) lines.push(`  颜色集合: ${ial.colors.map(c => `${c.hex}×${c.count}`).join(' ')}`)
    if (ial.brightness.length) lines.push(`  亮度集合: ${ial.brightness.map(b => `${b.value}×${b.count}`).join(' ')}`)
    if (ial.areas.length) lines.push(`  区域集合: ${ial.areas.map(a => `${a.value}×${a.count}`).join(' ')}`)
    if (ial.error) lines.push(`  错误: ${ial.error}`)
  } else {
    lines.push(`未采样`)
  }

  lines.push('[音频/音效]')
  lines.push(`采样率: ${d.audio.sampleRate}  每帧缓冲: ${d.audio.framesPerBuffer}`)
  lines.push(`音乐音量: ${d.audio.musicVolume}  响铃模式: ${d.audio.ringerMode}`)
  lines.push(formatEffect('Equalizer', d.audio.effects.equalizer))
  lines.push(...formatEqualizerBands(d.audio.effects.equalizer))
  lines.push(formatEffect('BassBoost', d.audio.effects.bassBoost))
  lines.push(formatEffect('Virtualizer', d.audio.effects.virtualizer))
  lines.push(formatEffect('PresetReverb', d.audio.effects.presetReverb))
  lines.push(formatEffect('EnvironmentalReverb', d.audio.effects.environmentalReverb))
  lines.push(...formatDsp(d.audio.dsp))

  lines.push('[试听兜底]')
  lines.push(...formatTryout(r))

  lines.push('[BYD 设备类]')
  lines.push(`灯光: 类=${boolText(d.byd.light.classFound)} 实例=${boolText(d.byd.light.instanceFound)}${d.byd.light.error ? ' 错误=' + d.byd.light.error : ''}`)
  lines.push(`音频: 类=${boolText(d.byd.audio.classFound)} 实例=${boolText(d.byd.audio.instanceFound)}${d.byd.audio.error ? ' 错误=' + d.byd.audio.error : ''}`)
  lines.push(`多媒体: 类=${boolText(d.byd.multimedia.classFound)} 实例=${boolText(d.byd.multimedia.instanceFound)}${d.byd.multimedia.error ? ' 错误=' + d.byd.multimedia.error : ''}`)

  lines.push('[播放电平]')
  if (level) {
    lines.push(`探针开关: ${boolText(level.enabled)}  有数据: ${boolText(level.hasData)}  距更新: ${level.ageMs < 0 ? '无' : level.ageMs + 'ms'}`)
    if (level.hasData) lines.push(`  RMS 当前=${level.rmsNow.toFixed(4)} 区间=${level.rmsMin.toFixed(4)}~${level.rmsMax.toFixed(4)} 均值=${level.rmsAvg.toFixed(4)}`)
    if (level.hasData) lines.push(`  峰值=${level.peak.toFixed(4)} (${level.dbfsMax.toFixed(1)}dBFS) 累计帧=${level.frameCount} 采样率=${level.sampleRate} 声道=${level.channels}`)
    if (level.error) lines.push(`  错误: ${level.error}`)
  } else {
    lines.push(`未采集`)
  }

  lines.push('[悬浮窗]')
  lines.push(`可绘制权限: ${boolText(d.overlay.canDrawOverlays)}  真实挂载: 尝试=${boolText(d.overlayAttach.attempted)} 成功=${boolText(d.overlayAttach.attached)}`)
  if (d.overlay.error) lines.push(`权限检查错误: ${d.overlay.error}`)
  if (d.overlayAttach.error) lines.push(`挂载错误: ${d.overlayAttach.error}`)

  lines.push('[权限]')
  for (const [k, v] of Object.entries(d.permissions)) lines.push(`  ${k}: ${v}`)

  lines.push('[Shizuku]')
  lines.push(`已安装: ${boolText(d.shizuku.installed)}  运行中: ${boolText(d.shizuku.running)}  已授权: ${boolText(d.shizuku.authorized)}`)
  if (d.shizuku.error) lines.push(`错误: ${d.shizuku.error}`)

  return lines.join('\n')
}

const Row = ({ label, value }: { label: string, value: string }) => (
  <View style={styles.row}>
    <Text size={12} style={styles.label}>{label}</Text>
    <Text size={12} style={styles.value}>{value}</Text>
  </View>
)

const ToggleRow = ({ checked, label, onPress }: { checked: boolean, label: string, onPress: () => void }) => {
  const theme = useTheme()
  return (
    <TouchableOpacity style={styles.row} onPress={onPress}>
      <Icon
        name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={18}
        color={checked ? theme['c-primary-font'] : theme['c-font-label']}
      />
      <Text size={12} style={styles.toggleLabel}>{label}</Text>
    </TouchableOpacity>
  )
}

const Diagnose = forwardRef<DiagnosePopupType, DiagnoseProps>((_, ref) => {
  const theme = useTheme()
  const popupRef = useRef<PopupType>(null)
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<DiagnosticInfo | null>(null)
  const [report, setReport] = useState({ ...tryoutReport })
  const [level, setLevel] = useState<DiagnosticAudioLevel | null>(null)
  const [ial, setIal] = useState<DiagnosticIalColor | null>(null)
  const [permMsg, setPermMsg] = useState('')
  const [levelReactive, setLevelReactive] = useState(false)
  const [ambientLinkage, setAmbientLinkage] = useState(false)
  const [copied, setCopied] = useState(false)

  const collect = (levelOn: boolean, ambientOn: boolean) => {
    setLoading(true)
    setCopied(false)
    setReport({ ...tryoutReport })
    void Promise.all([getDiagnosticInfo(levelOn, ambientOn), probeAudioLevel(levelOn)]).then(([info, levelInfo]) => {
      setData(info)
      setLevel(levelInfo)
      setReport({ ...tryoutReport })
      setLoading(false)
    }).catch(() => { setLoading(false) })
  }

  const handleShow = () => {
    popupRef.current?.setVisible(true)
    collect(levelReactive, ambientLinkage)
  }

  const toggleLevel = () => {
    const next = !levelReactive
    setLevelReactive(next)
    collect(next, ambientLinkage)
  }

  const toggleAmbient = () => {
    const next = !ambientLinkage
    setAmbientLinkage(next)
    collect(levelReactive, next)
  }

  const handleRequestPerm = () => {
    void requestBydRead().then((r) => {
      setPermMsg(r.requested ? '已发起申请，请在弹窗中允许后点刷新' : `申请失败: ${r.error || '未知'}`)
      collect(levelReactive, true)
    }).catch(() => setPermMsg('申请异常'))
  }

  const handleSampleIal = () => {
    setPermMsg('正在采样氛围灯颜色…')
    void probeIalColor(80, 40).then((r) => {
      setIal(r)
      setPermMsg(r.ok ? `采样完成：跳变 ${r.transitions} 次` : `采样失败: ${r.error || '无读数'}`)
    }).catch(() => setPermMsg('采样异常'))
  }

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) handleShow()
      else {
        setVisible(true)
        requestAnimationFrame(handleShow)
      }
    },
  }))

  const handleCopy = () => {
    if (!data) return
    clipboardWriteText(formatDiagnostic(data, report, level, ial))
    setCopied(true)
  }

  return visible
    ? (
        <Popup ref={popupRef} title="车机诊断信息">
          <ScrollView style={styles.scroll}>
            {loading
              ? <Text size={13} color={theme['c-font-label']}>正在采集车机参数…</Text>
              : data
                ? (
                    <View>
                      <Row label="型号" value={`${data.env.manufacturer} ${data.env.model}`} />
                      <Row label="Android" value={`${data.env.androidRelease} (SDK ${data.env.sdkInt})`} />
                      <Row label="版本" value={`${data.env.versionName} (code ${data.env.versionCode})`} />

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>测试开关</Text>
                      <ToggleRow checked={levelReactive} label="播放电平律动（DSP 帧电平，无需麦克风）" onPress={toggleLevel} />
                      <ToggleRow checked={ambientLinkage} label="氛围灯联动（IAL 颜色通道）" onPress={toggleAmbient} />

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>主题 / 昼夜</Text>
                      <Row label="系统" value={`${data.theme.systemScheme} (${data.theme.systemMask})`} />
                      <Row label="应用" value={`${data.theme.appScheme} (${data.theme.appMask})`} />
                      <Row label="活动" value={`${data.theme.activityScheme} (${data.theme.activityMask})`} />
                      <Row label="nightMode" value={`${data.theme.nightMode} (0 auto/1 no/2 yes)`} />
                      <Row label="亮度" value={`${data.theme.brightness} 模式 ${data.theme.brightnessMode}`} />
                      <Row label="光线传感器" value={`${boolText(data.theme.sensors.lightSensorPresent)} (共 ${data.theme.sensors.count} 个)`} />
                      <Row label="当前光照度" value={data.theme.sensors.lightLux < 0 ? '无读数' : `${data.theme.sensors.lightLux} lux`} />

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>近光灯反射</Text>
                      <Row label="类/实例" value={`${boolText(data.beam.classFound)} / ${boolText(data.beam.instanceFound)}`} />
                      <Row label="状态" value={`${data.beam.state} raw=${data.beam.raw}`} />

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>氛围灯通道</Text>
                      <Row label="SettingDevice" value={`类${boolText(data.ambient.classFound)} 实例${boolText(data.ambient.instanceFound)} 监听${boolText(data.ambient.registerListenerExists)}`} />
                      <Row label="getter 数" value={`${data.ambient.getters.length} 个${data.ambient.error ? ' 错误=' + data.ambient.error : ''}`} />
                      <Row label="监听实例" value={`分配${boolText(data.ambient.listenerInstantiated)} 注册${boolText(data.ambient.registered)}`} />
                      {data.ambient.instantiateError ? <Row label="分配错误" value={data.ambient.instantiateError} /> : null}
                      {data.ambient.registerError ? <Row label="注册错误" value={data.ambient.registerError} /> : null}
                      {data.ambient.getterValues.map(g => (
                        <Row key={g.name} label={g.name} value={g.error ? g.error : String(g.value)} />
                      ))}

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>氛围灯采样（直接读 getIALColor）</Text>
                      {permMsg ? <Row label="状态" value={permMsg} /> : null}
                      {ial
                        ? (
                            <>
                              <Row label="读数" value={`${ial.successReads}/${ial.reads} 次，跳变 ${ial.transitions}`} />
                              {ial.ok ? <Row label="最新" value={`${ial.lastColorHex} 亮度 ${ial.lastBrightness} 区域 ${ial.lastArea}`} /> : null}
                              {ial.colors.length ? <Row label="颜色集合" value={ial.colors.map(c => `${c.hex}×${c.count}`).join(' ')} /> : null}
                              {ial.error ? <Row label="错误" value={ial.error} /> : null}
                            </>
                          )
                        : <Row label="采样" value="未采样" />}
                      <View style={styles.probeBtns}>
                        <Button onPress={handleRequestPerm}>申请 BYD 读取权限</Button>
                        <Button onPress={handleSampleIal}>采样氛围灯颜色</Button>
                      </View>

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>音频 / 音效</Text>
                      <Row label="采样率" value={`${data.audio.sampleRate} / ${data.audio.framesPerBuffer}`} />
                      <Row label="软件DSP" value={`配置${boolText(data.audio.dsp.configured)} 队列${data.audio.dsp.queueInputCount} 滤波${data.audio.dsp.filteredCount} 直通${data.audio.dsp.bypassCount} 编码${data.audio.dsp.encoding}`} />
                      <Row label="Equalizer" value={`构造${boolText(data.audio.effects.equalizer.constructed)} 可控${boolText(data.audio.effects.equalizer.hasControl)} 频段${data.audio.effects.equalizer.bandCount ?? 0}`} />
                      <Row label="BassBoost" value={`构造${boolText(data.audio.effects.bassBoost.constructed)} 可控${boolText(data.audio.effects.bassBoost.hasControl)}`} />
                      <Row label="Virtualizer" value={`构造${boolText(data.audio.effects.virtualizer.constructed)} 可控${boolText(data.audio.effects.virtualizer.hasControl)}`} />

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>试听兜底</Text>
                      <Row label="状态" value={phaseText[report.phase]} />
                      {report.name ? <Row label="曲目" value={`${report.name} - ${report.singer}`} /> : null}
                      {report.phase !== 'idle'
                        ? <Row label="时长/候选" value={`真实${report.realSec.toFixed(0)}s 元数据${Number.isFinite(report.metaSec) ? `${report.metaSec.toFixed(0)}s` : '无'} 候选${report.candidateCount} 已试${report.triedSources || '-'}`} />
                        : null}
                      {report.error ? <Row label="错误" value={report.error} /> : null}

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>BYD 设备类</Text>
                      <Row label="灯光" value={`类${boolText(data.byd.light.classFound)} 实例${boolText(data.byd.light.instanceFound)}`} />
                      <Row label="音频" value={`类${boolText(data.byd.audio.classFound)} 实例${boolText(data.byd.audio.instanceFound)}`} />
                      <Row label="多媒体" value={`类${boolText(data.byd.multimedia.classFound)} 实例${boolText(data.byd.multimedia.instanceFound)}`} />

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>播放电平</Text>
                      {level
                        ? (
                            <>
                              <Row label="有数据/新鲜度" value={`${boolText(level.hasData)} / ${level.ageMs < 0 ? '无' : `${level.ageMs}ms`}`} />
                              {level.hasData
                                ? <Row label="RMS 区间" value={`${level.rmsMin.toFixed(4)}~${level.rmsMax.toFixed(4)} 均${level.rmsAvg.toFixed(4)}`} />
                                : null}
                              {level.hasData
                                ? <Row label="峰值" value={`${level.peak.toFixed(4)} (${level.dbfsMax.toFixed(1)}dBFS) 帧${level.frameCount}`} />
                                : null}
                              {level.error ? <Row label="错误" value={level.error} /> : null}
                            </>
                          )
                        : <Row label="状态" value="未采集" />}

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>悬浮窗</Text>
                      <Row label="可绘制权限" value={boolText(data.overlay.canDrawOverlays) ? '是' : '否'} />
                      <Row label="真实挂载" value={`尝试${boolText(data.overlayAttach.attempted)} 成功${boolText(data.overlayAttach.attached)}${data.overlayAttach.error ? ' ' + data.overlayAttach.error : ''}`} />

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>权限</Text>
                      {Object.entries(data.permissions).map(([k, v]) => <Row key={k} label={k} value={v} />)}

                      <Text size={13} style={styles.groupTitle} color={theme['c-primary-font']}>Shizuku</Text>
                      <Row label="安装/运行/授权" value={`${boolText(data.shizuku.installed)} / ${boolText(data.shizuku.running)} / ${boolText(data.shizuku.authorized)}`} />
                    </View>
                  )
                : <Text size={13} color={theme['c-font-label']}>采集失败</Text>}
          </ScrollView>
          <View style={styles.footer}>
            <Button onPress={handleCopy}>{copied ? '已复制' : '复制全部诊断信息'}</Button>
          </View>
        </Popup>
      )
    : null
})

export default memo(Diagnose)

const styles = createStyle({
  scroll: {
    paddingLeft: 15,
    paddingRight: 15,
    paddingTop: 5,
    paddingBottom: 10,
    maxHeight: 420,
  },
  groupTitle: {
    marginTop: 12,
    marginBottom: 6,
    fontWeight: 'bold',
  },
  row: {
    flexDirection: 'row',
    paddingVertical: 3,
  },
  label: {
    width: 110,
    flexShrink: 0,
  },
  toggleLabel: {
    marginLeft: 8,
    flex: 1,
  },
  value: {
    flex: 1,
  },
  probeBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
    marginBottom: 4,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingLeft: 15,
    paddingRight: 15,
    paddingBottom: 12,
    paddingTop: 4,
  },
})
