import state, { type WyProfile, type WyCloudPlaylist } from './state'

const notify = () => {
  global.state_event.wyAccountUpdated()
}

export default {
  setLogin(profile: WyProfile | null) {
    state.isLogin = !!profile
    state.profile = profile
    notify()
  },

  setPlaylists(playlists: WyCloudPlaylist[]) {
    state.playlists = playlists
    notify()
  },

  setFetching(fetching: boolean) {
    state.fetching = fetching
    notify()
  },

  clear() {
    state.isLogin = false
    state.profile = null
    state.playlists = []
    state.fetching = false
    notify()
  },
}
