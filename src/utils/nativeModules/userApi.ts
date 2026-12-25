import { NativeEventEmitter, NativeModules } from 'react-native'

const { UserApiModule } = NativeModules

const DEFAULT_API_ID = 'default'
const scriptInfoMap: Record<string, LX.UserApi.UserApiInfo> = {}

const packScriptInfo = (info: LX.UserApi.UserApiInfo & { script: string }) => ({
  id: info.id,
  name: info.name,
  description: info.description,
  version: info.version ?? '',
  author: info.author ?? '',
  homepage: info.homepage ?? '',
  script: info.script,
})

export const loadScript = (info: LX.UserApi.UserApiInfo & { script: string }) => {
  scriptInfoMap[DEFAULT_API_ID] = info
  UserApiModule.loadScript(packScriptInfo(info))
}

/** 以独立上下文载入指定自定义源（多上下文） */
export const loadScriptTo = (apiId: string, info: LX.UserApi.UserApiInfo & { script: string }) => {
  scriptInfoMap[apiId] = info
  UserApiModule.loadScriptTo(apiId, packScriptInfo(info))
}

/** 向指定上下文发送动作 */
export const sendActionTo = (apiId: string, action: string, data: SendActions[keyof SendActions]) => {
  UserApiModule.sendActionTo(apiId, action, JSON.stringify(data))
}

/** 销毁指定上下文 */
export const destroyApi = (apiId: string) => {
  UserApiModule.destroyApi(apiId)
}

export interface SendResponseParams {
  requestKey: string
  error: string | null
  response: {
    statusCode: number
    statusMessage: string
    headers: Record<string, string>
    body: any
  } | null
}
export interface SendActions {
  request: LX.UserApi.UserApiRequestParams
  response: SendResponseParams
}
export const sendAction = <T extends keyof SendActions>(action: T, data: SendActions[T]) => {
  UserApiModule.sendAction(action, JSON.stringify(data))
}

// export const clearAppCache = CacheModule.clearAppCache as () => Promise<void>

export interface InitParams {
  status: boolean
  errorMessage: string
  info: LX.UserApi.UserApiInfo
}

export interface ResponseParams {
  status: boolean
  errorMessage?: string
  requestKey: string
  result: any
}
export interface UpdateInfoParams {
  name: string
  log: string
  updateUrl: string
}
export interface RequestParams {
  requestKey: string
  url: string
  options: {
    method: string
    data: any
    timeout: number
    headers: any
    binary: boolean
  }
}
export type CancelRequestParams = string

export interface Actions {
  init: InitParams
  request: RequestParams
  cancelRequest: CancelRequestParams
  response: ResponseParams
  showUpdateAlert: UpdateInfoParams
  log: string
}
export type ActionsEvent = { [K in keyof Actions]: { action: K, apiId?: string, data: Actions[K] } }[keyof Actions]

export const onScriptAction = (handler: (event: ActionsEvent) => void): () => void => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const eventEmitter = new NativeEventEmitter(UserApiModule)
  const eventListener = eventEmitter.addListener('api-action', event => {
    if (event.data) event.data = JSON.parse(event.data as string)
    const apiId: string = event.apiId ?? DEFAULT_API_ID
    event.apiId = apiId
    if (event.action == 'init') {
      const info = scriptInfoMap[apiId]
      if (event.data.info) event.data.info = { ...info, ...event.data.info }
      else event.data.info = { ...info }
    } else if (event.action == 'showUpdateAlert') {
      if (!scriptInfoMap[apiId]?.allowShowUpdateAlert) return
    }
    handler(event as ActionsEvent)
  })

  return () => {
    eventListener.remove()
  }
}

export const destroy = () => {
  UserApiModule.destroy()
}

/** 销毁全部自定义源上下文（切换到内置源时释放驻留内存） */
export const destroyAll = () => {
  UserApiModule.destroyAll()
}
