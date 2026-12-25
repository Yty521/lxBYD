// 均衡器频段定义与曲风预设（参照 AlgerMusicPlayer 的 10 段表与曲线）
// 频段顺序：31 / 62 / 125 / 250 / 500 / 1000 / 2000 / 4000 / 8000 / 16000 Hz
export const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const

export const EQ_MIN_DB = -12
export const EQ_MAX_DB = 12
export const EQ_STEP = 0.1
export const EQ_BAND_COUNT = EQ_FREQUENCIES.length

/** 自定义预设 id：选中后才允许手动拖动频段滑杆 */
export const EQ_CUSTOM_ID = 'custom'

/**
 * 音效（EQ 均衡器）入口按钮是否显示。
 * v1.0.36 放开入口做 DSP 听感验证；若车机软件 DSP 最终不可闻，再按需隐藏。
 */
export const EQ_ENTRY_VISIBLE = true

export interface EqPreset {
  id: string
  /** i18n 文案后缀，完整 key 为 eq_preset_<id> */
  bands: number[]
}

const clampBands = (bands: number[]): number[] => {
  return bands.map(v => Math.max(EQ_MIN_DB, Math.min(EQ_MAX_DB, Math.round(v * 10) / 10)))
}

const makePreset = (id: string, bands: number[]): EqPreset => ({
  id,
  bands: clampBands(bands),
})

// 各曲风预设曲线（dB，顺序 31/62/125/250/500/1k/2k/4k/8k/16k）。
// 低频鼓点靠 31/62/125Hz，人声清晰度靠 500/1k/2k，泛音空气感靠 4k/8k/16k。
// 预设参考主流音乐播放器公认好听的经典 EQ 取向，摆幅温和（±5dB 内），不刻意拉大幅度；
// 整体电平仍由 DSP 前置余量自动下压防削波。
export const EQ_PRESETS: EqPreset[] = [
  // 平直：原生还原，所有频段 0 dB
  makePreset('flat', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  // 流行：低音与人声兼顾，高频略亮，万金油曲线
  makePreset('pop', [3, 4, 4, 3, 1, 0, 1, 3, 4, 3]),
  // 摇滚：低音与高音突出，中频略收，增强穿透力与乐器质感
  makePreset('rock', [4, 3, 3, 1, -1, -1, 0, 2, 3, 3]),
  // 古典：平直还原、层次干净，略提高频泛音
  makePreset('classical', [2, 2, 2, 1, 0, 0, 0, 1, 2, 3]),
  // 爵士：低中频温润，高频延展
  makePreset('jazz', [3, 2, 2, 2, 0, 0, 0, 1, 2, 3]),
  // 嘻哈：重低音、鼓点强劲，人声靠前
  makePreset('hiphop', [5, 4, 3, 2, 0, -1, 0, 1, 1, 1]),
  // 人声：突出中频，收一点低频与齿音
  makePreset('vocal', [0, -1, 0, 1, 2, 3, 3, 2, 1, 0]),
  // 舞曲：低频厚实、高频明亮增强氛围感
  makePreset('dance', [4, 3, 3, 1, 0, 0, 1, 2, 3, 3]),
  // 民谣/原声：各段均衡抬一点，乐器质感温暖
  makePreset('acoustic', [1, 1, 1, 2, 2, 2, 2, 2, 2, 1]),
  // 古风：弹拨/吹管民乐细节突出，中高频通透、人声线温润，低频不浑
  makePreset('gufeng', [1, 1, 2, 2, 2, 3, 3, 2, 2, 1]),
  // 电子：超低频与超高频拉开，中频收薄，适合电音/动次打次
  makePreset('electronic', [4, 3, 3, 1, -1, -1, 0, 2, 3, 3]),
  // 重低音：低频烘托鼓点与贝斯
  makePreset('bass', [5, 4, 3, 2, 1, 0, 0, 0, 0, 0]),
  // 清亮高音：抬高频延展空气感，压低低频，人声/乐器更透亮
  makePreset('treble', [-1, -1, 0, 0, 1, 1, 2, 3, 4, 4]),
  // 现场：中频开阔、高频带厅堂感，模拟演唱会声场
  makePreset('live', [2, 2, 2, 1, 1, 2, 2, 2, 2, 1]),
]

export const getPresetById = (id: string): EqPreset | null => {
  return EQ_PRESETS.find(p => p.id === id) ?? null
}

export const isBandsEqual = (a: number[], b: number[]): boolean => {
  if (a.length !== b.length) return false
  return a.every((v, i) => Math.abs(v - (b[i] ?? 0)) < 0.1)
}
