export interface WyProfile {
  userId: number | string
  nickname: string
  avatar: string
}

export interface WyCloudPlaylist {
  id: string
  name: string
  author: string
  img: string
  total: number
  play_count: number | string
  desc: string
  source: 'wy'
  isLove: boolean
}

export interface InitState {
  isLogin: boolean
  profile: WyProfile | null
  playlists: WyCloudPlaylist[]
  fetching: boolean
}

const state: InitState = {
  isLogin: false,
  profile: null,
  playlists: [],
  fetching: false,
}

export default state
