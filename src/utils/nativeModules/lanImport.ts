import { NativeEventEmitter, NativeModules } from 'react-native'

const { LanImportModule } = NativeModules

export interface LanImportScript {
  name: string
  script: string
}

/** 启动局域网导入服务，返回手机需访问的地址 */
export const startLanServer = (): Promise<string> => LanImportModule.startServer()

/** 停止局域网导入服务 */
export const stopLanServer = (): void => {
  LanImportModule.stopServer()
}

/** 监听手机端上传的自定义源脚本；返回取消订阅函数 */
export const onLanImport = (handler: (data: LanImportScript) => void): (() => void) => {
  const emitter = new NativeEventEmitter(LanImportModule)
  const subscription = emitter.addListener('lan-import', (data: LanImportScript) => { handler(data) })
  return () => { subscription.remove() }
}
