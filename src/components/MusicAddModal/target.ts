import type { WyCloudPlaylist } from '@/store/wyAccount/state'

/** 可选目标：本地用户歌单，或已登录的网易云歌单 */
export type SelectableTarget =
  | { type: 'local'; listInfo: LX.List.MyListInfo }
  | { type: 'wy'; playlist: WyCloudPlaylist }

export const getTargetKey = (target: SelectableTarget): string => (
  target.type === 'local' ? `local_${target.listInfo.id}` : `wy_${target.playlist.id}`
)

export const getTargetName = (target: SelectableTarget): string => (
  target.type === 'local' ? target.listInfo.name : target.playlist.name
)
