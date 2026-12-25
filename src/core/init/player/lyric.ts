import { init as initLyricPlayer, toggleTranslation, toggleRoma, play, pause, stop, setLyric, setPlaybackRate } from '@/core/lyric'
import { getAdjacentLyricLines, addPlayHook } from '@/plugins/lyric'
import { updateSetting } from '@/core/common'
import { onDesktopLyricPositionChange, showDesktopLyric, onLyricLinePlay, showRemoteLyric } from '@/core/desktopLyric'
import playerState from '@/store/player/state'
import { updateNowPlayingTitles } from '@/plugins/player/utils'
import { setLastLyric, setLastLyricNext } from '@/core/player/playInfo'

// 仪表单行可容纳约 12 个汉字；超出会被仪表强制横向滚动一圈，按需求直接截断，显示不全即截断
const MAX_LINE_LEN = 12
const clipLine = (s?: string) => {
  const line = (s ?? '').trim()
  return line.length > MAX_LINE_LEN ? line.slice(0, MAX_LINE_LEN) : line
}

const updateRemoteLyric = async(lrc?: string, prevLyric?: string, nextLyric?: string) => {
  const name = playerState.musicInfo.name
  const singer = playerState.musicInfo.singer ?? ''
  const album = playerState.musicInfo.album ?? ''
  if (lrc == null) {
    // 暂停 / 无歌词：恢复标准元数据，并清掉缓存的两句歌词，避免被后续元数据刷新带回
    setLastLyric(undefined)
    setLastLyricNext(undefined)
    void updateNowPlayingTitles({ title: name, artist: singer, album, lyric: '' })
    return
  }
  // BYD 仪表卡片有标题行、艺术家行两个槽位：标题行放当前句，艺术家行放下一句，
  // 两行歌词展示（部分车机会以「标题 - 艺术家」拼接，横线可接受）。
  // 激活歌词时清空专辑槽位，避免仪表把专辑名拼到下一句后面（横线+专辑名）。
  const fallback = getAdjacentLyricLines()
  const prev = prevLyric ?? fallback.prev
  const next = nextLyric ?? fallback.next
  setLastLyric(lrc)
  setLastLyricNext(next)
  const lyricBlock = [prev, lrc, next].join('\n')
  void updateNowPlayingTitles({
    title: clipLine(lrc),
    artist: clipLine(next ?? ''),
    album: '',
    lyric: lyricBlock,
  })
}

export default async(setting: LX.AppSetting) => {
  await initLyricPlayer()
  await Promise.all([
    setPlaybackRate(setting['player.playbackRate']),
    toggleTranslation(setting['player.isShowLyricTranslation']),
    toggleRoma(setting['player.isShowLyricRoma']),
  ])

  if (setting['desktopLyric.enable']) {
    showDesktopLyric().catch(() => {
      updateSetting({ 'desktopLyric.enable': false })
    })
  }
  if (setting['player.isShowBluetoothLyric']) {
    showRemoteLyric(true).catch(() => {
      updateSetting({ 'player.isShowBluetoothLyric': false })
    })
  }
  onDesktopLyricPositionChange(position => {
    updateSetting({
      'desktopLyric.position.x': position.x,
      'desktopLyric.position.y': position.y,
    })
  })
  onLyricLinePlay(({ text, prevLyric, nextLyric }) => {
    if (!text && !playerState.isPlay) {
      void updateRemoteLyric()
    } else {
      void updateRemoteLyric(text, prevLyric, nextLyric)
    }
  })

  // JS 歌词解析兜底：原生播放器未跑起来时，仍由 JS 行回调刷新仪表/蓝牙元数据
  const handleJsPlay = (_line: number, text: string) => {
    if (!text && !playerState.isPlay) {
      void updateRemoteLyric()
    } else {
      void updateRemoteLyric(text || undefined)
    }
  }
  addPlayHook(handleJsPlay)


  global.app_event.on('play', play)
  global.app_event.on('pause', pause)
  global.app_event.on('stop', stop)
  global.app_event.on('error', pause)
  global.app_event.on('musicToggled', stop)
  global.app_event.on('lyricUpdated', setLyric)
}
