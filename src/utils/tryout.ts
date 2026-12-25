// 30s 试听片段识别
//
// 自定义源 JS 只回传 url / 音质，不带时长、试听或会员标记（已核对安妮、aya、玉宁溪三源），
// 因此是否为试听片段只能在 App 侧按时长判断。时长有两个来源：
//   1. 列表元数据 interval（mm:ss 字符串）——选源预检用；
//   2. 音频真实时长（播放后 getDuration）——播放兜底用。
// 判定采用「绝对上限 + 相对基准比例」双条件，避免误杀本身就很短的正常曲目。

/** 试听片段绝对时长上限（秒）。常见试听为 30s，留余量到 35s。 */
export const TRYOUT_MAX_SEC = 35
/** 试听时长占基准时长的比例上限：真实/元数据时长短于基准的该比例即视为异常偏短。 */
export const TRYOUT_RATIO = 0.6
/** 元数据时长超过该秒数才视为「长歌」；本身就是短曲（≤60s）不按试听处理，避免误杀。 */
const MIN_FULL_SEC = 60
/** 低于该秒数视为时长无效（缓冲未完成、NaN、0 等），不参与判定。 */
const MIN_VALID_SEC = 5

/**
 * 解析 mm:ss / m:ss 时长字符串为秒数。
 * 非法或为空返回 NaN。
 */
export const parseIntervalSec = (interval?: string | null): number => {
  if (!interval) return NaN
  const str = String(interval).trim()
  if (!str || str == '--/--' || str == '--:--') return NaN
  const parts = str.split(':')
  if (parts.length === 1) {
    const sec = Number(parts[0])
    return Number.isFinite(sec) ? sec : NaN
  }
  if (parts.length > 2) return NaN
  const m = Number(parts[0])
  const s = Number(parts[1])
  if (!Number.isFinite(m) || !Number.isFinite(s)) return NaN
  return m * 60 + s
}

const isValidSec = (sec: number): sec is number => Number.isFinite(sec) && sec >= MIN_VALID_SEC

/**
 * 播放兜底：根据音频真实时长与元数据时长判断是否为试听片段。
 * 已真机验证：试听流 getDuration 直接返回 30s（非完整容器截前半段），可按真实时长判定。
 * @param realSec 音频真实时长（秒，getDuration）
 * @param metaSec 元数据时长（秒，由 interval 解析；缺失传 NaN）
 */
export const isTryoutByRealDuration = (realSec: number, metaSec: number): boolean => {
  if (!isValidSec(realSec)) return false
  if (realSec > TRYOUT_MAX_SEC) return false
  if (Number.isFinite(metaSec) && metaSec > 0) {
    // 元数据本身落在试听档（≤35s）说明源标的就是片段，不按正常短曲豁免；
    // 只有元数据处于 35~60s 的正常短曲区间、且真实时长与元数据接近时，才视为正常短曲。
    if (metaSec > TRYOUT_MAX_SEC && metaSec <= MIN_FULL_SEC && realSec >= metaSec * 0.8) return false
  }
  // 长歌被截成 30s 级，或元数据缺失：判为试听。
  return true
}

/**
 * 选源预检：根据候选元数据时长与基准时长判断是否为试听片段。
 * @param intervalSec 候选元数据时长（秒）
 * @param baseSec 基准时长（秒，通常取主曲或候选集合最长时长；缺失传 NaN）
 */
export const isTryoutByInterval = (intervalSec: number, baseSec: number): boolean => {
  if (!isValidSec(intervalSec)) return false
  if (intervalSec > TRYOUT_MAX_SEC) return false
  if (Number.isFinite(baseSec) && baseSec > 0) return intervalSec < baseSec * TRYOUT_RATIO
  return true
}
