# BYD 氛围灯读取结论（v1.0.44 上车回传后定案）

## 结论：实体氛围灯颜色在普通签名应用内读不到（签名级权限墙）

### 证据（2026-12-06）
1. 探针展开异常链后，`getIALColor / getIALBrightness / getIALArea / getILDuration` 全部抛
   `InvocationTargetException <- SecurityException: [getInt] permission deny!`。
2. 参考 APK 签名对比（apksigner）：
   - 攻城狮助手 V1.6.3、智屏车联 2.36：同一 BYD 测试平台证书
     DN `EMAILADDRESS=987654326@byd.com, O=比亚迪汽车工业有限公司测试, OU=ITCENTER_H_TEST, CN=987654326`
     SHA-256 `0c9b09179f1fc8944b3c9fc6af5d41ffd2400e78d1bea566fd806f189f60ce6f`
   - 本工程：Android Debug 证书（`CN=Android Debug`），与 BYD 证书不同。
3. `BYDAUTO_SETTING_GET / BYDAUTO_LIGHT_GET` 为签名级权限；`requestPermissions` 不弹框、静默忽略
   （用户实测：点申请无系统弹窗，权限位保持 denied）。
4. 反查参考 APK 回调通道，均不下发氛围灯颜色：
   - `AbsBYDAutoLightListener`：仅 `onLightOn / onLightOff`（开关量）。
   - `AbsBYDAutoMultimediaListener`：仅 `onPlayMediaInfoChanged / onPlayStateChanged`（MediaInfo 含自报 iconColor，非实体灯色）。
   - 参考应用炫彩画面为自绘悬浮层，不是读实体灯。

### 已验证可用、不受此墙影响的通道
- 悬浮窗 TYPE_APPLICATION_OVERLAY(2038)：真实挂载成功（`尝试=是 成功=是`），尽管 `SYSTEM_ALERT_WINDOW` 显示 denied。
- DSP 播放电平：RMS/峰值 7ms 内刷新，无需权限，是泛光宽度的数据源。

### 已排除/不可行
- 直接 getter 读 IAL 颜色：签名权限阻断。
- 运行时申请 BYD GET 权限：签名级，不弹框。
- 动态代理/Unsafe 分配抽象监听类：抽象类构造仍被 JVM 拦（`Can't instantiate abstract class`）；
  且即便造出子类，注册环节同样要签名授权。
- Shizuku：未安装；shell 是否被 BYD 授权未知，成功率不确定。
- 拿 BYD 测试私钥：私钥不随 APK 分发，普通渠道不可得。

## 后续方向（待用户拍板）
- A（推荐）App 内取色 + 电平泛光：颜色取专辑封面主色或可选固定色；电平只控制两侧泛光横向扩散宽度；
  2038 悬浮窗实现，不依赖 BYD 权限。
- B 缓存字段反射探针：反射 dump SettingDevice/LightDevice 实例字段，赌本地缓存颜色（命中率低，仅兜底排查）。
- C Shizuku 提权：需车机装 Shizuku + ADB 激活，成功率未知。

## 工程现状
- v1.0.44 已交付：code 144003，md5 `52f183167efc1ac7faf2fe7fe1e4f0a9`，14,578,890B。
- 原生探针（UtilsModule.java）：`probeAmbient / probeIalColor / requestBydRead / probeOverlayAttach` 等；
  `requestBydRead` 已证明无效，后续可移除或标注“签名级、不会弹框”。
- JS：`src/utils/nativeModules/utils.ts`、`src/screens/Home/Views/Setting/settings/Diagnose.tsx`。
- 打包链路见 CHANGELOG/历史备忘：metro 短参数 → hermesc（注意不要用管道接 head，SIGPIPE 会截断输出文件）→ gradle assembleRelease。
