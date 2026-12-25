import { initSetting, showPactModal } from '@/core/common'
import registerPlaybackService from '@/plugins/player/service'
import initTheme from './theme'
import initI18n from './i18n'
import initUserApi from './userApi'
import initPlayer from './player'
import dataInit from './dataInit'
import initSync from './sync'
import initCommonState from './common'
import { initDeeplink } from './deeplink'
import { initVoiceCommand } from './voiceCommand'
import { setApiSource } from '@/core/apiSource'
import { prefetchAllUserApis } from '@/core/userApi'
import { initSourceSpeedtest, scheduleStartupSpeedtest } from '@/core/sourceSpeedtest'
import { initWyAccount } from '@/core/wyAccount'
import commonActions from '@/store/common/action'
import settingState from '@/store/setting/state'
import { bootLog } from '@/utils/bootLog'
import { cheatTip } from '@/utils/tools'

let isFirstPush = true
let isDeeplinkInited = false
const handlePushedHomeScreen = async() => {
  await cheatTip()
  if (isFirstPush) {
    isFirstPush = false
    void initVoiceCommand()
  }
  if (settingState.setting['common.isAgreePact']) {
    if (!isDeeplinkInited) {
      isDeeplinkInited = true
      void initDeeplink()
    }
  } else {
    showPactModal()
  }
}

let isInited = false
export default async() => {
  if (isInited) return handlePushedHomeScreen
  bootLog('Initing...')
  commonActions.setFontSize(global.lx.fontSize)
  bootLog('Font size changed.')
  const setting = await initSetting()
  bootLog('Setting inited.')
  // console.log(setting)

  await initTheme(setting)
  bootLog('Theme inited.')
  await initI18n(setting)
  bootLog('I18n inited.')

  await initUserApi(setting)
  bootLog('User Api inited.')

  setApiSource(setting['common.apiSource'])
  bootLog('Api inited.')

  registerPlaybackService()
  bootLog('Playback Service Registered.')
  await initPlayer(setting)
  bootLog('Player inited.')
  await dataInit(setting)
  bootLog('Data inited.')
  await initCommonState(setting)
  bootLog('Common State inited.')

  await initSourceSpeedtest()
  bootLog('Source speedtest inited.')
  // 先把其余自定义源预载到独立上下文，完成后再启动后台测速，避免首轮矩阵全空
  void prefetchAllUserApis().finally(() => scheduleStartupSpeedtest())

  void initSync(setting)
  bootLog('Sync inited.')

  void initWyAccount()
  bootLog('Wy account inited.')

  // syncSetting()

  isInited ||= true

  return handlePushedHomeScreen
}
