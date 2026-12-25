# Luna 包移植评估备忘（三分屏 / QQ 风 UI / 下载功能）

> 评估对象：附件 `LX-luna-music-1.9.65-btfocus.apk`（20,552,026 B，包名 `cn.toside.music.mobile`，Hermes hbc）。
> 基线工程：lx-music-Byd，RN 0.73.11，上游 lyswhut/lx-music-mobile v1.9.2/v1.9.4 裁剪版。
> 结论日期：2026-12-06。

## 一、反编译与比对方法

- 解包目录：`.re_luna/`；hbc 经 `hbc-decompiler` 反编译为 `/tmp/luna_dec.js`（22.8 MB，/tmp 易失，丢失需重跑）。
- 上游源码对照：浅克隆 `lyswhut/lx-music-mobile` tag `v1.9.4` 至 `/tmp/lx-upstream`。
- 逐模块比对：设置默认值、原生桥、样式常量、导航结构、类型定义。

## 二、三项诉求逐条结论

### 1. 下载功能 —— 可行，且本工程底子已保留大半

**证据**

- 上游 v1.9.4 的下载页本身也是 14 行占位（`src/screens/Home/Views/Download/index.js`），下载任务体系是 Luna 自研，不在上游公开源码里。
- Luna hbc 内确认存在：
  - 设置键 `download.savePath`（默认 `''`）、`download.maxConcurrent`（默认 `2`）、`download.fileName`（`歌名 - 歌手`）；
  - 事件 `downloadListUpdate`（任务列表更新广播）；
  - 下载通道走 `RNFS.downloadFile`（含 `backgroundTimeout / connectionTimeout / readTimeout / progressInterval` 参数校验）；
  - dex 内含 `com.filesystem`（react-native-fs）原生类。
- 本工程现状：
  - 依赖已装：`react-native-fs ^2.20.0`、`react-native-file-system`；`src/utils/fs.ts` 已封装 RNFS + FileSystem；
  - 类型定义完整保留：`src/types/download_list.d.ts`（DownloadTaskStatus / ProgressInfo / ListItem / DownloadTaskActions 全套）；
  - 残留引用：`download.fileName` 设置键已在 `defaultSetting.ts`、`app_setting.d.ts`、PlayerBar 标题格式化中使用；
  - 缺口：`download.savePath / maxConcurrent` 默认值与类型；下载任务 store（队列/并发/进度/持久化）；Download 视图；歌曲菜单"下载"动作；导航入口；保存路径选择与并发数设置项；i18n 文案。

**落点方案（任务 #134）**

1. 补设置默认值与类型：`download.savePath`、`download.maxConcurrent`。
2. 新建下载任务 store：任务状态机（run/waiting/pause/error/completed）、并发队列（上限取设置值）、RNFS 下载 + 进度/速度回调、AsyncStorage 持久化、`downloadListUpdate` 事件。
3. 重写 `Views/Download/index.js`：任务列表（封面/歌名/歌手/进度/速度/状态）、开始/暂停/删除/打开目录操作。
4. 歌曲菜单（OnlineList / Mylist listAction）增加"下载"动作，取当前音质 URL 入队。
5. 导航菜单放开 download 入口（`constant.ts` NAV_MENUS 现被注释），Home Main switch 补 case。
6. 设置页补：保存路径（AndroidScoped 目录选择）、并发数、文件名格式（已有）。
7. i18n 补下载相关文案。

**风险**：车机外置存储目录权限（Scoped Storage）；30s 试听片段下载需沿用现有试听识别兜底；并发下载对车机网络/存储的压力。

### 2. 三分屏 / 分屏适配 —— 现有横屏设置页已与 Luna 对齐；待截图确认目标页面

**已核实事实**

- Luna 设置页横屏：容器 `flex row`，左栏 `width: 22%`，右栏 main 内边距 15；本工程 `Setting/Horizontal/index.tsx` 样式常量逐条一致（22% 导航 + flex 1 内容，窄屏退化为固定宽 150）。
- Luna 播放详情横屏：左 45% / 右 55%，与本工程 `PlayDetail/Horizontal` 一致。
- Luna 首页横屏：图标侧栏固定宽 68px + 内容 flex 1，与本工程 `Home/Horizontal/Aside.tsx`（NAV_WIDTH=68）一致。
- 全 bundle 扫描百分比宽度：除上述外，仅有 26%（歌单封面列）、33%（三列网格）、50%、22%（设置导航）等，未发现新的 3:7 三栏主布局。

**缺口**：用户所说"3:7 三分屏"具体指哪个页面（首页三栏？歌单详情左右分栏？搜索结果？），反编译文本中无"三分屏/3:7"字样，比例写在 flex/百分比里，目前无法唯一对应。需用户提供看到该界面的截图，再定位 Luna 对应模块移植（任务 #135）。

### 3. QQ 音乐风整体 UI —— 缺视觉基准，不能盲改

**事实**

- Luna APK 内未内置界面截图；hbc 反编译可还原样式对象、颜色常量、字号圆角，但组件树与视觉层次需逐屏对照。
- 无截图基准时直接按想象改 UI，极易走样，且会覆盖本工程已完成的 BYD 主题/灯带/横竖屏适配。

**前置条件**：用户提供 Luna 各页面截图（首页、歌单/列表、播放页、下载页、设置页），逐屏提取卡片样式、配色、圆角、间距、排版后再改版（任务 #136）。

## 三、建议执行顺序

1. 先做下载功能（#134）：不依赖截图，依赖与类型底子已就绪，可独立出包验收。
2. 分屏（#135）、QQ 风 UI（#136）等参考截图到位后再动；避免反复返工现有适配。
3. 灯效参数调整按用户指示暂缓，等 v1.0.45 上车验收反馈。

## 四、重跑反编译命令（/tmp 清理后）

```bash
export PATH=$PATH:/home/user/.local/bin
hbc-decompiler .re_luna/assets/index.android.bundle /tmp/luna_dec.js
```
