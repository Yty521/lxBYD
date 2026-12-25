import { type InitParams, onScriptAction, sendActionTo, type ResponseParams, type UpdateInfoParams, type RequestParams } from '@/utils/nativeModules/userApi'
import { log, setUserApiList, setUserApiStatus } from '@/core/userApi'
import settingState from '@/store/setting/state'
import BackgroundTimer from 'react-native-background-timer'
import { fetchData } from './request'
import { notifyApiInit } from '@/core/initWaiters'
import { getUserApiList } from '@/utils/data'
import { confirmDialog, openUrl, tipDialog } from '@/utils/tools'

interface ContextRuntime {
  userApiRequestMap: Map<string, { resolve: (value: ResponseParams['result']) => void, reject: (error: Error) => void, timeout: number }>
  scriptRequestMap: Map<string, { request: Promise<any>, abort: () => void }>
}

const contexts = new Map<string, ContextRuntime>()

const getContext = (apiId: string): ContextRuntime => {
  let ctx = contexts.get(apiId)
  if (!ctx) {
    ctx = {
      userApiRequestMap: new Map(),
      scriptRequestMap: new Map(),
    }
    contexts.set(apiId, ctx)
  }
  return ctx
}

const cancelRequest = (ctx: ContextRuntime, requestKey: string) => {
  const target = ctx.scriptRequestMap.get(requestKey)
  if (!target) return
  ctx.scriptRequestMap.delete(requestKey)
  target.abort()
}

const sendScriptRequest = (apiId: string, requestKey: string, url: string, options: RequestParams['options']) => {
  const ctx = getContext(apiId)
  let req = fetchData(url, options)
  req.request.then(response => {
    sendActionTo(apiId, 'response', {
      error: null,
      requestKey,
      response,
    })
  }).catch(err => {
    sendActionTo(apiId, 'response', {
      error: err.message,
      requestKey,
      response: null,
    })
  }).finally(() => {
    ctx.scriptRequestMap.delete(requestKey)
  })
  ctx.scriptRequestMap.set(requestKey, req)
}

const sendUserApiRequest = (apiId: string, data: LX.UserApi.UserApiRequestParams) => {
  const ctx = getContext(apiId)
  const requestPromise = new Promise<ResponseParams['result']>((resolve, reject) => {
    ctx.userApiRequestMap.set(data.requestKey, {
      resolve,
      reject,
      timeout: BackgroundTimer.setTimeout(() => {
        const target = ctx.userApiRequestMap.get(data.requestKey)
        if (!target) return
        ctx.userApiRequestMap.delete(data.requestKey)
        target.reject(new Error('request timeout'))
      }, 20_000),
    })
    sendActionTo(apiId, 'request', data)
  })
  return requestPromise
}

const handleUserApiResponse = (apiId: string, { status, result, requestKey, errorMessage }: ResponseParams) => {
  const ctx = getContext(apiId)
  const target = ctx.userApiRequestMap.get(requestKey)
  if (!target) return
  ctx.userApiRequestMap.delete(requestKey)
  BackgroundTimer.clearTimeout(target.timeout)
  if (status) target.resolve(result)
  else target.reject(new Error(errorMessage ?? 'failed'))
}

const buildApis = (info: LX.UserApi.UserApiInfo) => {
  let apis: any = {}
  let qualitys: LX.QualityList = {}
  for (const [source, sourceInfo] of Object.entries(info.sources ?? {})) {
    if (!sourceInfo || sourceInfo.type != 'music' || !Array.isArray(sourceInfo.actions)) continue
    const { actions, type: sourceType, qualitys: sourceQualitys } = sourceInfo
    apis[source as LX.Source] = {}
    for (const action of actions) {
      switch (action) {
        case 'musicUrl':
          apis[source].getMusicUrl = (songInfo: LX.Music.MusicInfo, type: LX.Quality) => {
            const requestKey = `request__${Math.random().toString().substring(2)}`
            return {
              canceleFn() {
                // userApiRequestCancel(requestKey)
              },
              promise: sendUserApiRequest(info.id, {
                requestKey,
                data: {
                  source,
                  action: 'musicUrl',
                  info: {
                    type,
                    musicInfo: songInfo,
                  },
                },
              }).then(res => {
                return { type, url: res.data.url }
              }).catch(err => {
                console.log(err.message)
                throw err
              }),
            }
          }
          break
        case 'lyric':
          apis[source].getLyric = (songInfo: LX.Music.MusicInfo) => {
            const requestKey = `request__${Math.random().toString().substring(2)}`
            return {
              canceleFn() {
                // userApiRequestCancel(requestKey)
              },
              promise: sendUserApiRequest(info.id, {
                requestKey,
                data: {
                  source,
                  action: 'lyric',
                  info: {
                    type: sourceType,
                    musicInfo: songInfo,
                  },
                },
              }).then(res => res.data).catch(async err => {
                console.log(err.message)
                return Promise.reject(err)
              }),
            }
          }
          break
        case 'pic':
          apis[source].getPic = (songInfo: LX.Music.MusicInfo) => {
            const requestKey = `request__${Math.random().toString().substring(2)}`
            return {
              canceleFn() {
                // userApiRequestCancel(requestKey)
              },
              promise: sendUserApiRequest(info.id, {
                requestKey,
                data: {
                  source,
                  action: 'pic',
                  info: {
                    type: sourceType,
                    musicInfo: songInfo,
                  },
                },
              }).then(res => res.data).catch(async err => {
                console.log(err.message)
                return Promise.reject(err)
              }),
            }
          }
          break
        default:
          break
      }
    }
    qualitys[source as LX.Source] = sourceQualitys
  }
  return { apis, qualitys }
}

const handleStateChange = (apiId: string, { status, errorMessage, info }: InitParams) => {
  notifyApiInit(apiId, !!status)
  if (!info) return
  const isActive = info.id === settingState.setting['common.apiSource']
  if (isActive) setUserApiStatus(status, errorMessage)

  if (status) {
    if (info.sources) {
      const { apis, qualitys } = buildApis(info)
      global.lx.apisPerSource[info.id] = apis
      if (isActive) {
        global.lx.qualityList = qualitys
        global.lx.apis = apis
        global.state_event.apiSourceUpdated(settingState.setting['common.apiSource'])
      }
    }
  } else if (errorMessage && isActive) {
    void tipDialog({
      message: `${global.i18n.t('user_api__init_failed_alert', { name: info.name })}\n${errorMessage}`,
      btnText: global.i18n.t('ok'),
    })
  }

  if (isActive && !global.lx.apiInitPromise[1]) global.lx.apiInitPromise[2](status)
}

const showUpdateAlert = ({ name, log, updateUrl }: UpdateInfoParams) => {
  if (updateUrl) {
    void confirmDialog({
      message: `${global.i18n.t('user_api_update_alert', { name })}\n${log}`,
      confirmButtonText: global.i18n.t('user_api_update_alert_open_url'),
      cancelButtonText: global.i18n.t('close'),
    }).then(confirm => {
      if (!confirm) return
      void openUrl(updateUrl)
    })
  } else {
    void tipDialog({
      message: `${global.i18n.t('user_api_update_alert', { name })}\n${log}`,
      btnText: global.i18n.t('ok'),
    })
  }
}

export default async(setting: LX.AppSetting) => {
  onScriptAction((event) => {
    const apiId: string = event.apiId ?? 'default'
    switch (event.action) {
      case 'init': {
        const data = event.data as InitParams | undefined
        if (!data) break
        handleStateChange(apiId, data)
        break
      }
      case 'response': {
        const res = event.data as ResponseParams | undefined
        if (!res) break
        handleUserApiResponse(apiId, res)
        break
      }
      case 'request': {
        const req = event.data as RequestParams | undefined
        if (!req) break
        sendScriptRequest(apiId, req.requestKey, req.url, req.options)
        break
      }
      case 'cancelRequest': {
        const requestKey = event.data as string | undefined
        if (requestKey) cancelRequest(getContext(apiId), requestKey)
        break
      }
      case 'showUpdateAlert': {
        const updateInfo = event.data as UpdateInfoParams | undefined
        if (!updateInfo) break
        showUpdateAlert(updateInfo)
        break
      }
      case 'log': {
        // 日志事件的 type/log 由原生层放在事件顶层，不在 data 内
        const logEvent = event as unknown as { type?: keyof typeof log, log?: string } | undefined
        if (!logEvent || !logEvent.type) break
        switch (logEvent.type) {
          case 'log':
          case 'info':
            log.info(logEvent.log)
            break
          case 'error':
            log.error(logEvent.log)
            break
          case 'warn':
            log.warn(logEvent.log)
            break
          default:
            break
        }
        break
      }
      default:
        break
    }
  })

  setUserApiList(await getUserApiList())
}
