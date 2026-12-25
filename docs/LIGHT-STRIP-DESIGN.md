# 律动灯带实现方案（v1.0.45）

## 形态
- 播放器横屏页（PlayDetail Horizontal）左右屏幕边缘各一条全高灯带；跟随 Activity 生命周期挂载/移除，
  挂在 `android.R.id.content` 根视图下，**不使用系统悬浮窗、不依赖 BYD 权限**。
- 电平数据源：`DspEqualizerProcessor` 的平滑 RMS/峰值（与诊断探针同一通道，已实测 7ms 刷新）。

## 设置项（默认值）
- `lightStrip.enable`: false
- `lightStrip.mode`: 'rhythm' | 'fixed'（默认 rhythm）
- `lightStrip.color`: '#3FA9F5'（fixed 模式手动固定色）

## 原生
- `lightstrip/LightStripView.java`：自绘两侧灯带。
  - 50ms Handler 节拍：读 DSP 电平 → 快攻慢释平滑 → 算泛光宽度；rhythm 模式按能量在调色锚点间连续取色并平滑过渡。
  - onDraw：水平方向边缘实色 → 透明衰减（宽度随电平）；垂直方向分切片做亮度/不透明度渐变，避免整条单色。
- `lightstrip/LightStripController.java`：单例，attach(Activity)/detach()/setConfig(enabled,mode,colorHex)。
- `UtilsModule` 桥接：`attachLightStrip` / `detachLightStrip` / `setLightStripState`。

## 律动调色锚点（能量 0→1，RGB 连续插值）
| 能量 | 色值 | 氛围 |
|---|---|---|
| 0.00 | #3FA9F5 舒适蓝 | 舒缓 |
| 0.30 | #2FD6A7 青绿 | 舒缓偏亮 |
| 0.55 | #9B7BE8 柔紫 | 舒缓→快节奏过渡 |
| 0.80 | #FF8A5C 暖橙 | 明显节奏 |
| 1.00 | #E8453C 绯红 | 强鼓点/DJ |

- 目标色每拍朝当前色平滑逼近（系数 ~0.06），换色经过中间色相，不跳变。
- 固定色模式：直接用设置色，垂直方向做深浅/透明度渐变，两侧对称。

## JS
- `src/utils/nativeModules/lightStrip.ts`：桥接封装。
- `src/screens/Home/Views/Setting/settings/Theme/LightStrip.tsx`：开关 + 模式切换（律动/固定色）+ 固定色色板；
  插入 `Theme/index.tsx` 的 `IsAutoTheme` 之后（设置第三个条目）。
- PlayDetail Horizontal 挂载时 attach、卸载时 detach；设置变化即时 setLightStripState。
