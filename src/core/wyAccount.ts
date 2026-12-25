import TrackPlayer from 'react-native-track-player'
import * as wyAccountApi from '@/utils/musicSdk/wy/account'
import wyAccountState from '@/store/wyAccount/action'
import playerState from '@/store/player/state'
import playerActions from '@/store/player/action'
import { overwriteListMusics } from '@/core/list'
import { getOtherSource } from '@/core/music/utils'
import { LIST_IDS } from '@/config/constant'
import { log as writeLog } from '@/utils/log'

/** 网易云歌单播放时的 listId 前缀（`wy__<歌单id>`） */
const WY_LIST_ID_PREFIX = 'wy__'

/** 启动时恢复本地登录态 */
export const initWyAccount = async() => {
  try {
    const account = await wyAccountApi.initAccount()
    if (account?.profile) {
      wyAccountState.setLogin(account.profile)
      void refreshPlaylists()
    }
  } catch (err) {
    writeLog.error('wy account init failed', err)
  }
}

/** 拉取用户歌单 */
export const refreshPlaylists = async() => {
  wyAccountState.setFetching(true)
  try {
    const playlists = await wyAccountApi.getUserPlaylists()
    wyAccountState.setPlaylists(playlists)
    return playlists
  } catch (err) {
    writeLog.error('wy playlists failed', err)
    throw err
  } finally {
    wyAccountState.setFetching(false)
  }
}

/**
 * 退出前清理网易云相关的播放队列：
 * 若当前播放来自网易云歌单，清空播放列表但保留当前歌曲继续播放。
 */
const clearWyQueue = async() => {
  const { listId, musicInfo } = playerState.playMusicInfo
  if (!listId || !listId.startsWith(WY_LIST_ID_PREFIX)) return

  // 临时播放列表只保留当前歌曲
  try {
    await overwriteListMusics(LIST_IDS.TEMP, musicInfo ? [musicInfo as LX.Music.MusicInfo] : [])
  } catch (err) {
    writeLog.error('wy clear temp list failed', err)
  }

  // 倒序移除已播放 / 稍后播放中的网易云条目，避免索引错位
  for (let i = playerState.playedList.length - 1; i >= 0; i--) {
    if (playerState.playedList[i].listId?.startsWith(WY_LIST_ID_PREFIX)) playerActions.removePlayedList(i)
  }
  for (let i = playerState.tempPlayList.length - 1; i >= 0; i--) {
    if (playerState.tempPlayList[i].listId?.startsWith(WY_LIST_ID_PREFIX)) playerActions.removeTempPlayList(i)
  }

  // 原生播放队列只保留当前轨道
  try {
    const queue = await TrackPlayer.getQueue()
    const currentIdx = await TrackPlayer.getCurrentTrack()
    const removeIdx = queue.map((_, i) => i).filter(i => i !== currentIdx)
    if (removeIdx.length) await TrackPlayer.remove(removeIdx)
  } catch (err) {
    writeLog.error('wy clear player queue failed', err)
  }
}

/** 从网易云源歌曲上取出 trackId（meta.songId 优先，其次拆带前缀的 id） */
const extractWyTrackId = (musicInfo: LX.Music.MusicInfo): string | null => {
  const songId = musicInfo.meta?.songId
  if (songId != null && songId !== '') return String(songId)
  const id = String(musicInfo.id ?? '')
  return id.startsWith('wy_') ? id.slice(3) : (id || null)
}

/**
 * 解析一首歌曲对应的网易云 trackId。
 * 网易云源直接取用；其他源按歌名+歌手跨源搜索，匹配同名同歌手的网易云曲目。
 * 搜不到返回 null（网易云未收录或无版权）。
 */
const resolveWyTrackId = async(musicInfo: LX.Music.MusicInfo): Promise<string | null> => {
  if (musicInfo.source === 'wy') return extractWyTrackId(musicInfo)
  try {
    const others = await getOtherSource(musicInfo, true)
    const wy = others.find(item => item.source === 'wy')
    return wy ? extractWyTrackId(wy) : null
  } catch (err) {
    writeLog.error('resolve wy track failed', err)
    return null
  }
}

/**
 * 将歌曲加入指定网易云歌单。
 * 非网易云歌曲会先匹配同歌名同歌手的网易云曲目；匹配不到的计入 missing。
 * @returns 成功加入条数与未匹配条数
 * @throws 全部未匹配抛 Error('no_match')；接口失败抛错
 */
export const addMusicsToWyPlaylist = async(playlistId: string, musicInfos: LX.Music.MusicInfo[]) => {
  const trackIds: string[] = []
  let missing = 0
  for (const info of musicInfos) {
    const trackId = await resolveWyTrackId(info)
    if (trackId) trackIds.push(trackId)
    else missing++
  }
  if (!trackIds.length) throw new Error('no_match')
  await wyAccountApi.addTracksToPlaylist(playlistId, trackIds)
  await refreshPlaylists().catch(() => {})
  return { added: trackIds.length, missing }
}

/** 手动 Cookie 登录：校验通过后写入登录态并刷新歌单 */
export const loginWithCookie = async(cookie: string) => {
  const profile = await wyAccountApi.loginWithCookie(cookie)
  wyAccountState.setLogin(profile)
  await refreshPlaylists().catch(() => {})
  return profile
}

/** 退出登录：清理歌单与网易云播放队列，清除本地登录态 */
export const logoutWyAccount = async() => {
  try {
    await clearWyQueue()
    await wyAccountApi.logout()
  } catch (err) {
    writeLog.error('wy logout failed', err)
  }
  wyAccountState.clear()
}
