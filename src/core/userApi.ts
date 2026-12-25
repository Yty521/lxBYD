import { action, state } from '@/store/userApi'
import { addUserApi, getUserApiScript, removeUserApi as removeUserApiFromStore, setUserApiAllowShowUpdateAlert as setUserApiAllowShowUpdateAlertFromStore } from '@/utils/data'
import { destroyAll, destroyApi, loadScriptTo } from '@/utils/nativeModules/userApi'
import { waitApiInit } from '@/core/initWaiters'
import { log as writeLog } from '@/utils/log'
import settingState from '@/store/setting/state'
import { clearApiMatrix } from '@/core/sourceSpeedtest'


export const setUserApi = async(apiId: string) => {
  global.lx.qualityList = {}
  setUserApiStatus(false, 'initing')

  const target = state.list.find(api => api.id === apiId)
  if (!target) throw new Error('api not found')
  const script = await getUserApiScript(target.id)
  // 激活源也装入以其真实 id 标识的独立上下文，保证按乐源分流时能定位到对应线程
  loadScriptTo(target.id, { ...target, script })
}

const prefetchedIds = new Set<string>()

/** 后台把其余已装自定义源分别载入独立上下文，供按乐源测速与选源；等待各上下文初始化完成 */
export const prefetchAllUserApis = async() => {
  const activeId = settingState.setting['common.apiSource']
  const pending: Array<Promise<unknown>> = []
  for (const target of state.list) {
    if (target.id === activeId || prefetchedIds.has(target.id)) continue
    prefetchedIds.add(target.id)
    try {
      const script = await getUserApiScript(target.id)
      if (!script) continue
      loadScriptTo(target.id, { ...target, script })
      pending.push(waitApiInit(target.id))
    } catch (err) {
      console.log('prefetch user api failed', target.id, err)
    }
  }
  await Promise.allSettled(pending)
}

export const destroyUserApi = () => {
  destroyAll()
}


export const setUserApiStatus: typeof action['setStatus'] = (status, message) => {
  action.setStatus(status, message)
}

export const setUserApiList: typeof action['setUserApiList'] = (list) => {
  action.setUserApiList(list)
}

export const importUserApi = async(script: string) => {
  const info = await addUserApi(script)
  action.addUserApi(info)
  // 新导入的源立即装入独立上下文，无需重启即可参与测速与分流
  loadScriptTo(info.id, { ...info, script })
}

export const removeUserApi = async(ids: string[]) => {
  for (const id of ids) {
    destroyApi(id)
    clearApiMatrix(id)
  }
  const list = await removeUserApiFromStore(ids)
  action.setUserApiList(list)
}

export const setUserApiAllowShowUpdateAlert = async(id: string, enable: boolean) => {
  await setUserApiAllowShowUpdateAlertFromStore(id, enable)
  action.setUserApiAllowShowUpdateAlert(id, enable)
}

export const log = {
  r_info(...params: any[]) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    writeLog.info(...params)
  },
  r_warn(...params: any[]) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    writeLog.warn(...params)
  },
  r_error(...params: any[]) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    writeLog.error(...params)
  },
  log(...params: any[]) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    if (global.lx.isEnableUserApiLog) writeLog.info(...params)
  },
  info(...params: any[]) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    if (global.lx.isEnableUserApiLog) writeLog.info(...params)
  },
  warn(...params: any[]) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    if (global.lx.isEnableUserApiLog) writeLog.warn(...params)
  },
  error(...params: any[]) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    if (global.lx.isEnableUserApiLog) writeLog.error(...params)
  },
}
