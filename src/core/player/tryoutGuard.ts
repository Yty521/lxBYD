// 30s 试听片段兜底换源
//
// 预检（src/core/music/utils.ts）在选候选时跳过元数据明显偏短的源；本模块在播放后
// 依据音频真实时长做二次判定，命中试听则顺延到下一个未试过的源。
//
// 真机已验证：试听流 getDuration 直接返回 30s（非完整容器截前半段），可按真实时长判定。
import playerState from '@/store/player/state'
import { getOtherSource, getOnlineOtherSourceMusicUrl } from '@/core/music/utils'
import { setResource, getDuration } from '@/plugins/player'
import { isTryoutByRealDuration, parseIntervalSec } from '@/utils/tryout'
import BackgroundTimer from 'react-native-background-timer'

/** 是否命中试听后自动顺延换流。 */
const ENABLE_AUTO_SWITCH = true
/** 时长无效（缓冲未完成）后的复测次数与间隔。 */
const MAX_RETRY_PROBE = 3
const PROBE_INTERVAL = 1500

/** 试听检测 / 换源过程记录，供诊断页只读展示定位卡在哪一步。 */
export const tryoutReport = {
  phase: 'idle' as 'idle' | 'detected' | 'searching' | 'switched' | 'failed',
  time: 0,
  name: '',
  singer: '',
  realSec: 0,
  metaSec: NaN,
  candidateCount: 0,
  triedSources: '',
  error: '',
}

const report = (patch: Partial<typeof tryoutReport>) => {
  Object.assign(tryoutReport, patch)
  tryoutReport.time = Date.now()
}

/** 按曲目记录本次播放已试过的来源，避免在试听源之间循环换流。 */
const triedMap = new Map<string, Set<LX.OnlineSource>>()
/** 正在换流中的曲目 key，避免并发重复触发。 */
let switchingKey = ''
let probeTimer: number | null = null
let probeSongKey = ''
let probeCount = 0

const songKey = (m: LX.Music.MusicInfo): string => `${m.source}_${m.id}`

const clearProbe = () => {
  if (probeTimer != null) {
    BackgroundTimer.clearTimeout(probeTimer)
    probeTimer = null
  }
}

const isSameSong = (musicInfo: LX.Music.MusicInfo): boolean => {
  const cur = playerState.playMusicInfo.musicInfo
  return !!cur && 'source' in cur && cur.id === musicInfo.id && cur.source === musicInfo.source
}

const switchToOtherSource = async(musicInfo: LX.Music.MusicInfo, key: string) => {
  if (switchingKey) return
  switchingKey = key
  report({ phase: 'searching', candidateCount: 0, error: '' })
  try {
    const candidates = await getOtherSource(musicInfo)
    const tried = triedMap.get(key) ?? new Set<LX.OnlineSource>()
    tried.add(musicInfo.source as LX.OnlineSource)
    report({ candidateCount: candidates.length, triedSources: [...tried].join(',') })
    const result = await getOnlineOtherSourceMusicUrl({
      musicInfos: [...candidates],
      onToggleSource: () => { /* 试听兜底无需切换提示 */ },
      isRefresh: true,
      retryedSource: [...tried],
    })
    tried.add(result.musicInfo.source)
    triedMap.set(key, tried)
    report({ triedSources: [...tried].join(','), phase: 'switched', error: '' })
    // 换流前确认仍是同一首歌，切歌后不再回切。
    if (!isSameSong(musicInfo)) return
    setResource(musicInfo, result.url, 0)
  } catch (err: any) {
    console.log('tryout switch failed:', err)
    report({ phase: 'failed', error: err?.message ?? String(err) })
  } finally {
    // eslint-disable-next-line require-atomic-updates
    switchingKey = ''
  }
}

const scheduleProbe = (musicInfo: LX.Music.MusicInfo, key: string) => {
  if (probeSongKey !== key) {
    probeSongKey = key
    probeCount = 0
  }
  if (probeCount >= MAX_RETRY_PROBE) return
  probeCount++
  clearProbe()
  probeTimer = BackgroundTimer.setTimeout(() => {
    probeTimer = null
    void getDuration().then((duration) => { detectTryout(musicInfo, duration) })
  }, PROBE_INTERVAL)
}

/**
 * 播放时长上报后调用：判定当前曲目是否为试听片段。
 * @param musicInfo 当前播放歌曲
 * @param realSec 音频真实时长（秒）
 */
export const detectTryout = (musicInfo: LX.Music.MusicInfo, realSec: number) => {
  if (!musicInfo || 'progress' in musicInfo) return
  if (musicInfo.source === 'local') return
  if (!isSameSong(musicInfo)) return

  const key = songKey(musicInfo)
  const metaSec = parseIntervalSec(musicInfo.interval)

  // 时长还没读出来，留待复测。
  if (!Number.isFinite(realSec) || realSec < 5) {
    scheduleProbe(musicInfo, key)
    return
  }
  if (!isTryoutByRealDuration(realSec, metaSec)) return

  console.log('[tryout] detected short audio:', musicInfo.name, musicInfo.singer, `real=${realSec}s`, `meta=${metaSec}s`)
  report({ phase: 'detected', name: musicInfo.name ?? '', singer: musicInfo.singer ?? '', realSec, metaSec })

  if (!ENABLE_AUTO_SWITCH) return
  void switchToOtherSource(musicInfo, key)
}
