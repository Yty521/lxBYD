import { AppState, NativeEventEmitter, NativeModules } from 'react-native'

const { UtilsModule } = NativeModules

export const exitApp = UtilsModule.exitApp

export const getSupportedAbis = UtilsModule.getSupportedAbis

export const installApk = (filePath: string, fileProviderAuthority: string) => UtilsModule.installApk(filePath, fileProviderAuthority)


export const screenkeepAwake = () => {
  if (global.lx.isScreenKeepAwake) return
  global.lx.isScreenKeepAwake = true
  UtilsModule.screenkeepAwake()
}
export const screenUnkeepAwake = () => {
  // console.log('screenUnkeepAwake')
  if (!global.lx.isScreenKeepAwake) return
  global.lx.isScreenKeepAwake = false
  UtilsModule.screenUnkeepAwake()
}

export const getWIFIIPV4Address = UtilsModule.getWIFIIPV4Address as () => Promise<string>

export const getDeviceName = async(): Promise<string> => {
  return UtilsModule.getDeviceName().then((deviceName: string) => deviceName || 'Unknown')
}

export const isNotificationsEnabled = UtilsModule.isNotificationsEnabled as () => Promise<boolean>

export const requestNotificationPermission = async() => new Promise<boolean>((resolve) => {
  let subscription = AppState.addEventListener('change', (state) => {
    if (state != 'active') return
    subscription.remove()
    setTimeout(() => {
      void isNotificationsEnabled().then(resolve)
    }, 1000)
  })
  UtilsModule.openNotificationPermissionActivity().then((result: boolean) => {
    if (result) return
    subscription.remove()
    resolve(false)
  })
})

export const shareText = async(shareTitle: string, title: string, text: string): Promise<void> => {
  UtilsModule.shareText(shareTitle, title, text)
}

export const getSystemLocales = async(): Promise<string> => {
  return UtilsModule.getSystemLocales()
}

export interface SystemColorScheme {
  system: 'light' | 'dark' | 'unknown'
  app: 'light' | 'dark' | 'unknown'
  activity: 'light' | 'dark' | 'unknown'
  systemMask: number
  appMask: number
  activityMask: number
  /** UiModeManager 夜间模式：0 auto / 1 no / 2 yes，-1 不可用 */
  nightMode: number
}

/** 读取全局系统 / Application Context / 当前 Activity 的夜间模式（用于定位跟随系统主题误判） */
export const getSystemColorScheme = (): Promise<SystemColorScheme> => UtilsModule.getSystemColorScheme()

export interface LowBeamState {
  /** on=近光亮 / off=近光灭 / unknown=读不到（非车机或未授权） */
  state: 'on' | 'off' | 'unknown'
  /** 原始灯状态值，读不到为 Integer.MIN_VALUE */
  raw: number
  /** SDK 是否可连接并返回了状态值 */
  available: boolean
}

/** 反射读取 BYD 近光灯状态；读不到返回 unknown，不抛异常 */
export const getLowBeamState = (): Promise<LowBeamState> => UtilsModule.getLowBeamState()

/** 读取常驻缓存的环境光照度（lux）；无传感器/尚无回调返回 -1 */
export const getAmbientLightLux = async(): Promise<number> => UtilsModule.getAmbientLightLux()

export const onScreenStateChange = (handler: (state: 'ON' | 'OFF') => void): () => void => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const eventEmitter = new NativeEventEmitter(UtilsModule)
  const eventListener = eventEmitter.addListener('screen-state', event => {
    handler(event.state as 'ON' | 'OFF')
  })

  return () => {
    eventListener.remove()
  }
}

export const getWindowSize = async(): Promise<{ width: number, height: number }> => {
  return UtilsModule.getWindowSize()
}

export const onWindowSizeChange = (handler: (size: { width: number, height: number }) => void): () => void => {
  UtilsModule.listenWindowSizeChanged()
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const eventEmitter = new NativeEventEmitter(UtilsModule)
  const eventListener = eventEmitter.addListener('screen-size-changed', event => {
    handler(event as { width: number, height: number })
  })

  return () => {
    eventListener.remove()
  }
}

export const isIgnoringBatteryOptimization = async(): Promise<boolean> => {
  return UtilsModule.isIgnoringBatteryOptimization()
}

export const requestIgnoreBatteryOptimization = async() => new Promise<boolean>((resolve) => {
  let subscription = AppState.addEventListener('change', (state) => {
    if (state != 'active') return
    subscription.remove()
    setTimeout(() => {
      void isIgnoringBatteryOptimization().then(resolve)
    }, 1000)
  })
  UtilsModule.requestIgnoreBatteryOptimization().then((result: boolean) => {
    if (result) return
    subscription.remove()
    resolve(false)
  })
})

// ===================== 诊断探针（只读） =====================

export interface DiagnosticEffectBand {
  hz: number
  levelMb: number
}

export interface DiagnosticEffect {
  constructed: boolean
  hasControl: boolean
  enabled: boolean
  error: string
  bandCount?: number
  levelRangeMinMb?: number
  levelRangeMaxMb?: number
  bands?: DiagnosticEffectBand[]
}

export interface DiagnosticDsp {
  configured: boolean
  encodingSupported: boolean
  enabled: boolean
  encoding: string
  channels: number
  sampleRate: number
  configureCount: number
  queueInputCount: number
  filteredCount: number
  bypassCount: number
  errorStreak: number
  lastError: string
  gains: number[]
  preampDb?: number
  error?: string
}

export interface DiagnosticBydDevice {
  classFound: boolean
  instanceFound: boolean
  error: string
}

export interface DiagnosticAmbientGetterValue {
  name: string
  value?: number | string
  error?: string
}

export interface DiagnosticAmbient {
  listenRequested: boolean
  classFound: boolean
  instanceFound: boolean
  registerListenerExists: boolean
  listenerParam: string
  /** 是否成功分配了监听实例（Unsafe 绕过构造器） */
  listenerInstantiated: boolean
  /** registerListener 是否调用成功 */
  registered: boolean
  instantiateError: string
  registerError: string
  unregisterError: string
  getters: string[]
  getterValues: DiagnosticAmbientGetterValue[]
  error: string
}

export interface DiagnosticOverlay {
  canDrawOverlays: boolean
  error: string
}

export interface DiagnosticOverlayAttach {
  attempted: boolean
  attached: boolean
  error: string
}

/** 播放电平探针：来自 DSP 逐帧统计，不依赖麦克风 */
export interface DiagnosticAudioLevel {
  enabled: boolean
  hasData: boolean
  /** 当前平滑 RMS（0..1） */
  rmsNow: number
  rmsMin: number
  rmsMax: number
  rmsAvg: number
  /** 峰值保持（0..1） */
  peak: number
  dbfsMax: number
  frameCount: number
  /** 距最近一次电平更新的毫秒数，-1 表示从未更新 */
  ageMs: number
  sampleRate: number
  channels: number
  error: string
}

export interface DiagnosticSensor {
  name: string
  vendor: string
  type: number
  resolution: number
  maxRange: number
}

export interface DiagnosticInfo {
  env: {
    brand: string
    manufacturer: string
    model: string
    device: string
    product: string
    androidRelease: string
    sdkInt: number
    packageName: string
    versionName: string
    versionCode: number
    time: number
  }
  theme: {
    systemScheme: 'light' | 'dark' | 'unknown'
    appScheme: 'light' | 'dark' | 'unknown'
    activityScheme: 'light' | 'dark' | 'unknown'
    systemMask: number
    appMask: number
    activityMask: number
    nightMode: number
    brightness: number
    brightnessMode: number
    sensors: {
      count: number
      lightSensorPresent: boolean
      /** 当前环境光照度 lux；无传感器或超时为 -1 */
      lightLux: number
      list: DiagnosticSensor[]
    }
  }
  beam: {
    classFound: boolean
    instanceFound: boolean
    available: boolean
    raw: number
    state: 'on' | 'off' | 'unknown'
    error: string
  }
  audio: {
    sampleRate: string
    framesPerBuffer: string
    musicVolume: number
    ringerMode: number
    dsp: DiagnosticDsp
    effects: {
      equalizer: DiagnosticEffect
      bassBoost: DiagnosticEffect
      virtualizer: DiagnosticEffect
      presetReverb: DiagnosticEffect
      environmentalReverb: DiagnosticEffect
    }
  }
  byd: {
    light: DiagnosticBydDevice
    audio: DiagnosticBydDevice
    multimedia: DiagnosticBydDevice
  }
  ambient: DiagnosticAmbient
  overlay: DiagnosticOverlay
  overlayAttach: DiagnosticOverlayAttach
  switches: {
    levelReactive: boolean
    ambientLinkage: boolean
  }
  permissions: Record<string, string>
  shizuku: {
    installed: boolean
    running: boolean
    authorized: boolean
    error: string
  }
}

/** 读取车机诊断信息（只读，不修改任何系统设置） */
export const getDiagnosticInfo = async (levelReactive: boolean, ambientLinkage: boolean): Promise<DiagnosticInfo> => UtilsModule.getDiagnosticInfo(levelReactive, ambientLinkage)

export interface DiagnosticIalColorSample {
  value: number
  hex: string
  count: number
}

export interface DiagnosticIalValueSample {
  value: number
  count: number
}

export interface DiagnosticIalColor {
  ok: boolean
  reads: number
  successReads: number
  /** 相邻两次读数颜色发生变化次数（验证是否可轮询跟随） */
  transitions: number
  lastColor: number
  lastColorHex: string
  lastBrightness: number
  lastArea: number
  elapsedMs: number
  colors: DiagnosticIalColorSample[]
  areas: DiagnosticIalValueSample[]
  brightness: DiagnosticIalValueSample[]
  error: string
}

export interface DiagnosticBydPermissionRequest {
  requested: boolean
  error: string
}

/** 播放电平探针：读取 DSP 逐帧 RMS/峰值波动区间，用于驱动泛光宽度；只读不落盘 */
export const probeAudioLevel = async (enabled: boolean): Promise<DiagnosticAudioLevel> => UtilsModule.probeAudioLevel(enabled)

/** 运行时申请 BYD 读取权限（SETTING_GET / LIGHT_GET） */
export const requestBydRead = async (): Promise<DiagnosticBydPermissionRequest> => UtilsModule.requestBydRead()

/** 氛围灯颜色采样：直接轮询 getIALColor/getIALBrightness/getIALArea */
export const probeIalColor = async (sampleCount: number, intervalMs: number): Promise<DiagnosticIalColor> => UtilsModule.probeIalColor(sampleCount, intervalMs)
