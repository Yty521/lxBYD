import BackgroundTimer from 'react-native-background-timer'
import { NativeModules } from 'react-native'
import { action, state, defaultPolicy, type SpeedtestSourceId } from '@/store/sourceSpeedtest'
import { state as userApiState } from '@/store/userApi'
import { getData, saveData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'
import musicSdk from '@/utils/musicSdk'
import playerState from '@/store/player/state'
import { toOldMusicInfo } from '@/utils'

export const SPEEDTEST_SOURCES: SpeedtestSourceId[] = ['kw', 'kg', 'tx', 'wy', 'mg']

const STORAGE_KEY = storageDataPrefix.sourceSpeedtest
const PROBE_TIMEOUT = 8000
const PROBE_KEYWORD = '稻香 周杰伦'

interface ProbeEntry {
  getMusicUrl: (songInfo: any, type: LX.Quality) => { canceleFn: () => void, promise: Promise<{ url: string, type: LX.Quality }> }
}

/** 合成的兜底样本：id 为空，仅在官方搜索与当前播放曲目都不可用时使用（多数源仍会判失败） */
const buildFallbackOldInfo = (source: SpeedtestSourceId) => ({
  name: '稻香',
  singer: '周杰伦',
  source,
  songmid: '',
  songId: '',
  hash: '',
  rid: '',
  strMediaMid: '',
  albumMid: '',
  albumId: '',
  interval: '03:43',
  albumName: '',
  img: '',
  typeUrl: {},
  types: ['128k'],
  _types: { '128k': true },
  copyrightId: '',
  lrcUrl: '',
  mrcUrl: '',
  trcUrl: '',
})

/** 按乐源官方搜索结果缓存一条带真实曲目标识（songmid/hash/rid）的探针样本 */
const sampleInfoCache: Partial<Record<SpeedtestSourceId, any>> = {}

const hasIdentifier = (info: any): boolean => !!(
  info?.songmid || info?.hash || info?.songId || info?.id || info?.rid || info?.strMediaMid
)

/** 不同自定义源读取的标识字段名不一，按乐源把主 id 回填到常见别名字段，避免校验阶段被拒 */
const normalizeSampleInfo = (info: any, source: SpeedtestSourceId): any => {
  const fill = (key: string, value: any) => { if (value != null && value !== '' && !info[key]) info[key] = value }
  switch (source) {
    case 'kg': {
      const hash = info.hash || info.FileHash || info.SQFileHash || info.HQFileHash || info.songmid
      fill('hash', hash); fill('FileHash', hash); fill('HQFileHash', hash)
      fill('SQFileHash', hash); fill('songmid', hash)
      break
    }
    case 'kw': {
      const id = info.songmid || info.rid || info.hash || info.songId || info.id
      fill('songmid', id); fill('rid', id); fill('hash', id); fill('songId', id); fill('id', id)
      break
    }
    case 'tx': {
      const mid = info.songmid || info.songId
      fill('songmid', mid); fill('songId', mid)
      break
    }
    case 'wy': {
      const id = info.songmid || info.id || info.hash
      fill('songmid', id); fill('id', id); fill('hash', id)
      break
    }
    case 'mg': {
      const id = info.songmid || info.songId || info.id
      fill('songmid', id); fill('songId', id); fill('id', id)
      break
    }
  }
  return info
}

const getSampleInfo = async (source: SpeedtestSourceId): Promise<any> => {
  const cached = sampleInfoCache[source]
  if (cached) return cached

  // 1. 走内置官方搜索，拿到该乐源下真实曲目的标识字段
  try {
    const sdk: any = (musicSdk as any)[source]
    const result = await sdk?.musicSearch?.search(PROBE_KEYWORD, 1, 1)
    const item = result?.list?.[0]
    if (item && hasIdentifier(item)) {
      const sample = normalizeSampleInfo({
        ...buildFallbackOldInfo(source),
        ...item,
        source,
        typeUrl: item.typeUrl ?? {},
        types: Array.isArray(item.types) && item.types.length ? item.types : ['128k'],
        _types: item._types ?? { '128k': true },
      }, source)
      sampleInfoCache[source] = sample
      return sample
    }
  } catch (err) {
    console.log('speedtest sample search failed', source, err)
  }

  // 2. 回退到已播放历史中同属该乐源的曲目（官方搜索不可达时仍能拿到真实标识）
  for (const item of (playerState.playedList ?? [])) {
    const info = item?.musicInfo as any
    if (info && info.source === source) {
      const oldInfo = normalizeSampleInfo(toOldMusicInfo(info), source)
      if (hasIdentifier(oldInfo)) return oldInfo
    }
  }

  // 3. 当前播放曲目（仅当它同属该乐源时标识字段才可用）
  const current = playerState.playMusicInfo.musicInfo as any
  if (current && current.source === source) {
    const oldInfo = normalizeSampleInfo(toOldMusicInfo(current), source)
    if (hasIdentifier(oldInfo)) return oldInfo
  }

  // 4. 最后兜底：合成样本
  return buildFallbackOldInfo(source)
}

const getBestApiId = (source: SpeedtestSourceId): string | undefined => {
  let bestApiId: string | undefined
  let bestLatency = Number.POSITIVE_INFINITY
  for (const [apiId, sources] of Object.entries(state.matrix)) {
    const record = sources?.[source]
    if (!record?.success || record.latencyMs == null) continue
    if (record.latencyMs < bestLatency) {
      bestLatency = record.latencyMs
      bestApiId = apiId
    }
  }
  return bestApiId
}

/** 已安装的自定义源 id 集合，用于校验手动选源是否仍然有效 */
const isInstalledApi = (apiId: string): boolean => userApiState.list.some(api => api.id === apiId)

/**
 * 解析某乐源当前应使用的自定义源 id。
 * manual：固定选用户指定的源（若该源已被删除则回退到自动测速结果）；auto：取测速矩阵中延迟最低且成功的源。
 */
export const resolveApiIdForSource = (source: SpeedtestSourceId): string | undefined => {
  const policy = state.policy[source]
  if (policy.mode === 'manual' && policy.apiId && isInstalledApi(policy.apiId)) {
    const record = state.matrix[policy.apiId]?.[source]
    // 手动指定的源只有在测速成功时才锁定；未测或测速失败则回退自动最佳源，避免取流失败播不出
    if (record == null || record.success) return policy.apiId
  }
  return getBestApiId(source)
}

const probe = async (apiId: string, source: SpeedtestSourceId, entry: ProbeEntry) => {
  let timer: number | null = null
  try {
    const sampleInfo = await getSampleInfo(source)
    if (!hasIdentifier(sampleInfo)) throw new Error('no song identifier (sample search unavailable)')
    const started = Date.now()
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = BackgroundTimer.setTimeout(() => reject(new Error('probe timeout')), PROBE_TIMEOUT)
    })
    const result = await Promise.race([
      entry.getMusicUrl(sampleInfo, '128k').promise,
      timeoutPromise,
    ])
    if (!result?.url) throw new Error('empty url')
    action.setRecord(apiId, source, {
      latencyMs: Date.now() - started,
      success: true,
      lastTestedAt: Date.now(),
    })
  } catch (err: any) {
    action.setRecord(apiId, source, {
      latencyMs: null,
      success: false,
      error: err?.message ?? 'failed',
      lastTestedAt: Date.now(),
    })
  } finally {
    if (timer != null) BackgroundTimer.clearTimeout(timer)
  }
}

const persist = async () => {
  try {
    await saveData(STORAGE_KEY, {
      matrix: state.matrix,
      policy: state.policy,
      autoTestOnStartup: state.autoTestOnStartup,
    })
  } catch (err) {
    console.log('save source speedtest data failed', err)
  }
}

export const initSourceSpeedtest = async () => {
  try {
    const saved = await getData<{
      matrix: typeof state.matrix
      policy: typeof state.policy
      autoTestOnStartup: boolean
    }>(STORAGE_KEY)
    if (saved?.matrix) action.setMatrix(saved.matrix)
    if (saved?.policy) action.setPolicy({ ...defaultPolicy(), ...saved.policy })
    if (saved?.autoTestOnStartup != null) action.setAutoTestOnStartup(saved.autoTestOnStartup)
  } catch (err) {
    console.log('load source speedtest data failed', err)
  }
}

/** 按设备总内存估算并发探针槽位：2~5，避免低端车机被并发请求打满 */
const getConcurrency = (): number => {
  const totalMemoryBytes: number | undefined = (NativeModules as any)?.PlatformConstants?.totalMemory
  if (!totalMemoryBytes) return 3
  const gb = totalMemoryBytes / 1024 / 1024 / 1024
  if (gb >= 4) return 5
  if (gb >= 2.5) return 4
  if (gb >= 1.5) return 3
  return 2
}

const runPool = async <T,>(tasks: T[], concurrency: number, worker: (task: T) => Promise<void>) => {
  if (!tasks.length) return
  let cursor = 0
  const slotCount = Math.max(1, Math.min(concurrency, tasks.length))
  const slots = Array.from({ length: slotCount }, async () => {
    while (true) {
      const index = cursor++
      if (index >= tasks.length) return
      await worker(tasks[index])
    }
  })
  await Promise.all(slots)
}

export const runSpeedtest = async () => {
  if (state.running) return
  const apisPerSource = global.lx.apisPerSource ?? {}
  action.setRunning(true)

  const probeTasks: Array<{ apiId: string, source: SpeedtestSourceId, entry: ProbeEntry }> = []
  for (const api of userApiState.list) {
    const apiApis = apisPerSource[api.id] as Partial<Record<SpeedtestSourceId, ProbeEntry>> | undefined
    for (const source of SPEEDTEST_SOURCES) {
      const entry = apiApis?.[source]
      if (!entry?.getMusicUrl) {
        // 上下文尚未就绪：记录未就绪失败，避免展示旧矩阵残留的“失败”
        if (!apiApis) {
          action.setRecord(api.id, source, {
            latencyMs: null,
            success: false,
            error: 'API context not ready',
            lastTestedAt: Date.now(),
          })
        } else {
          // 脚本本身不支持该乐源：清掉历史记录，显示 “—”
          if (state.matrix[api.id]?.[source]) delete state.matrix[api.id][source]
        }
        continue
      }
      probeTasks.push({ apiId: api.id, source, entry })
    }
  }

  await runPool(probeTasks, getConcurrency(), async ({ apiId, source, entry }) => {
    await probe(apiId, source, entry)
  })

  action.setLastTestedAt(Date.now())
  action.setRunning(false)
  await persist()
}

export const setPolicyItem = (source: SpeedtestSourceId, policy: { mode: 'auto' } | { mode: 'manual', apiId: string }) => {
  action.setPolicyItem(source, policy)
  void persist()
}

/** 删除自定义源时清理其测速矩阵记录，并把指向该源的手动策略回退为自动 */
export const clearApiMatrix = (apiId: string) => {
  if (state.matrix[apiId]) {
    delete state.matrix[apiId]
    action.setMatrix({ ...state.matrix })
  }
  let policyChanged = false
  for (const source of SPEEDTEST_SOURCES) {
    const policy = state.policy[source]
    if (policy.mode === 'manual' && policy.apiId === apiId) {
      action.setPolicyItem(source, { mode: 'auto' })
      policyChanged = true
    }
  }
  if (policyChanged) void persist()
}

export const setAutoTestOnStartup = (enable: boolean) => {
  action.setAutoTestOnStartup(enable)
  void persist()
}

export const scheduleStartupSpeedtest = (delay = 3000) => {
  if (!state.autoTestOnStartup) return
  BackgroundTimer.setTimeout(() => { void runSpeedtest() }, delay)
}
