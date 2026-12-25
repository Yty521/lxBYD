const waiters = new Map<string, Array<(ok: boolean) => void>>()
const settled = new Map<string, boolean>()

/** 等待指定自定义源上下文完成初始化；超时后按未就绪处理 */
export const waitApiInit = (apiId: string, timeoutMs = 10_000): Promise<boolean> => {
  if (settled.has(apiId)) return Promise.resolve(settled.get(apiId)!)
  return new Promise(resolve => {
    let settledFlag = false
    const finish = (ok: boolean) => {
      if (settledFlag) return
      settledFlag = true
      clearTimeout(timer)
      resolve(ok)
    }
    const list = waiters.get(apiId) ?? []
    list.push(finish)
    waiters.set(apiId, list)
    const timer = setTimeout(() => finish(false), timeoutMs)
  })
}

/** 上下文初始化事件到达时唤醒等待方；结果同时缓存，供稍后注册的等待方直接取值 */
export const notifyApiInit = (apiId: string, ok: boolean) => {
  settled.set(apiId, ok)
  const list = waiters.get(apiId)
  if (!list) return
  waiters.delete(apiId)
  list.forEach(r => r(ok))
}
