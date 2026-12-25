package cn.toside.music.mobile.utils;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.app.UiModeManager;
import android.graphics.Rect;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioManager;
import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;
import android.media.audiofx.EnvironmentalReverb;
import android.media.audiofx.PresetReverb;
import android.media.audiofx.Virtualizer;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.app.LocaleManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.os.LocaleListCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeArray;
import com.guichaguri.trackplayer.dsp.DspEqualizerProcessor;
import cn.toside.music.mobile.lightstrip.LightStripController;

import java.io.File;
import java.lang.reflect.Method;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class UtilsModule extends ReactContextBaseJavaModule {
  private final ReactApplicationContext reactContext;

  private int listenerCount = 0;

  UtilsEvent utilsEvent;

  /** 常驻光线传感器缓存的最新环境光照度（lux）；无传感器/未回调为 -1。 */
  private volatile double latestLux = -1;
  private SensorEventListener lightListener;
  private boolean lightListenerRegistered = false;

  UtilsModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    utilsEvent = new UtilsEvent(reactContext);
    registerScreenBroadcastReceiver();
  }

  @Override
  public String getName() {
    return "UtilsModule";
  }

  @ReactMethod
  public void addListener(String eventName) {
    if (listenerCount == 0) {
      // Set up any upstream listeners or background tasks as necessary
    }

    listenerCount += 1;
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    listenerCount -= count;
    if (listenerCount == 0) {
      // Remove upstream listeners, stop unnecessary background tasks
    }
  }

  private void registerScreenBroadcastReceiver() {
    final IntentFilter theFilter = new IntentFilter();
    /** System Defined Broadcast */
    theFilter.addAction(Intent.ACTION_SCREEN_ON);
    theFilter.addAction(Intent.ACTION_SCREEN_OFF);

    BroadcastReceiver screenOnOffReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        String strAction = intent.getAction();

        WritableMap params = Arguments.createMap();

        switch (Objects.requireNonNull(strAction)) {
          case Intent.ACTION_SCREEN_OFF:

            params.putString("state", "OFF");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
          case Intent.ACTION_SCREEN_ON:
            params.putString("state", "ON");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
        }
      }
    };

    reactContext.registerReceiver(screenOnOffReceiver, theFilter);
  }

  @ReactMethod
  public void exitApp() {
    // https://github.com/wumke/react-native-exit-app/blob/master/android/src/main/java/com/github/wumke/RNExitApp/RNExitAppModule.java
    // android.os.Process.killProcess(android.os.Process.myPid());

    // https://stackoverflow.com/questions/6330200/how-to-quit-android-application-programmatically
    Activity currentActivity = reactContext.getCurrentActivity();
    Log.d("Utils", "Exit app...");
    if (currentActivity == null) {
      Log.d("Utils", "killProcess");
      android.os.Process.killProcess(android.os.Process.myPid());
    } else {
      currentActivity.finishAndRemoveTask();
      System.exit(0);
    }
  }

  private static String schemeOf(int mask) {
    if (mask == Configuration.UI_MODE_NIGHT_YES) return "dark";
    if (mask == Configuration.UI_MODE_NIGHT_NO) return "light";
    return "unknown";
  }

  @ReactMethod
  public void getSystemColorScheme(Promise promise) {
    // 分别读全局系统、Application Context、当前 Activity 三份 configuration。
    int sysMask = android.content.res.Resources.getSystem().getConfiguration().uiMode
      & Configuration.UI_MODE_NIGHT_MASK;
    int appMask = reactContext.getResources().getConfiguration().uiMode
      & Configuration.UI_MODE_NIGHT_MASK;
    Activity act = reactContext.getCurrentActivity();
    int actMask = act != null
      ? act.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK
      : appMask;

    // UiModeManager 夜间模式：MODE_NIGHT_NO=1 / YES=2 / AUTO=0，辅助判断系统夜间开关。
    int nightMode = -1;
    try {
      UiModeManager um = (UiModeManager) reactContext.getSystemService(Context.UI_MODE_SERVICE);
      if (um != null) nightMode = um.getNightMode();
    } catch (Throwable t) {
      Log.w("UtilsModule", "read UiModeManager failed: " + t.getMessage());
    }

    Log.d("UtilsModule", "colorScheme sys=" + schemeOf(sysMask) + "(" + sysMask + ")"
      + " app=" + schemeOf(appMask) + "(" + appMask + ")"
      + " activity=" + schemeOf(actMask) + "(" + actMask + ")"
      + " nightMode=" + nightMode);

    WritableMap map = Arguments.createMap();
    map.putString("system", schemeOf(sysMask));
    map.putString("app", schemeOf(appMask));
    map.putString("activity", schemeOf(actMask));
    map.putInt("systemMask", sysMask);
    map.putInt("appMask", appMask);
    map.putInt("activityMask", actMask);
    map.putInt("nightMode", nightMode);
    promise.resolve(map);
  }

  /**
   * 反射读取 BYD 车机近光灯状态（参照攻城狮助手逆向结果）。
   * SDK 包：android.hardware.bydauto.light.BYDAutoLightDevice
   * 灯类型 LIGHT_LOW_BEAM=2；状态 LIGHT_ON=1 / LIGHT_OFF=0；其他或读不到为 unknown。
   * 全程反射 + try/catch：非车机 / 未授权时静默降级，不 reject，交由 JS 回落系统/时段判定。
   */
  @ReactMethod
  public void getLowBeamState(Promise promise) {
    WritableMap map = Arguments.createMap();
    map.putString("state", "unknown");
    map.putInt("raw", Integer.MIN_VALUE);
    map.putBoolean("available", false);
    try {
      Class<?> deviceCls = Class.forName("android.hardware.bydauto.light.BYDAutoLightDevice");
      Method getInstance = deviceCls.getMethod("getInstance", Context.class);
      Object device = getInstance.invoke(null, reactContext.getApplicationContext());
      if (device == null) {
        Log.w("UtilsModule", "low beam: device instance null");
        promise.resolve(map);
        return;
      }
      Method read = device.getClass().getMethod("getLightStatus", int.class);
      Object res = read.invoke(device, 2 /* LIGHT_LOW_BEAM */);
      if (res instanceof Integer) {
        int raw = (Integer) res;
        map.putInt("raw", raw);
        map.putBoolean("available", true);
        if (raw == 1) {
          map.putString("state", "on");
        } else if (raw == 0) {
          map.putString("state", "off");
        } else {
          Log.w("UtilsModule", "low beam: unknown raw=" + raw);
        }
      }
    } catch (Throwable t) {
      Log.w("UtilsModule", "read low beam failed: " + t.getClass().getSimpleName() + " " + t.getMessage());
    }
    promise.resolve(map);
  }

  // ===================== 诊断探针（只读，不修改任何系统设置） =====================

  private WritableMap probeEqualizer(int session) {
    WritableMap m = Arguments.createMap();
    m.putBoolean("constructed", false);
    m.putBoolean("hasControl", false);
    m.putBoolean("enabled", false);
    m.putString("error", "");
    m.putInt("bandCount", 0);
    m.putInt("levelRangeMinMb", 0);
    m.putInt("levelRangeMaxMb", 0);
    WritableArray bands = new WritableNativeArray();
    Equalizer fx = null;
    try {
      fx = new Equalizer(0, session);
      m.putBoolean("constructed", true);
      m.putBoolean("hasControl", fx.hasControl());
      m.putBoolean("enabled", fx.getEnabled());
      short[] range = fx.getBandLevelRange();
      m.putInt("levelRangeMinMb", range[0]);
      m.putInt("levelRangeMaxMb", range[1]);
      int bandsCount = fx.getNumberOfBands();
      m.putInt("bandCount", bandsCount);
      for (short b = 0; b < bandsCount; b++) {
        WritableMap band = Arguments.createMap();
        // getCenterFreq 返回毫赫(mHz)，换算成赫兹(Hz)上报
        band.putInt("hz", fx.getCenterFreq(b) / 1000);
        band.putInt("levelMb", fx.getBandLevel(b));
        bands.pushMap(band);
      }
      m.putArray("bands", bands);
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    } finally {
      if (fx != null) try { fx.release(); } catch (Throwable ignored) {}
    }
    return m;
  }

  private WritableMap probeBassBoost(int session) {
    WritableMap m = Arguments.createMap();
    m.putBoolean("constructed", false);
    m.putBoolean("hasControl", false);
    m.putBoolean("enabled", false);
    m.putString("error", "");
    BassBoost fx = null;
    try {
      fx = new BassBoost(0, session);
      m.putBoolean("constructed", true);
      m.putBoolean("hasControl", fx.hasControl());
      m.putBoolean("enabled", fx.getEnabled());
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    } finally {
      if (fx != null) try { fx.release(); } catch (Throwable ignored) {}
    }
    return m;
  }

  private WritableMap probeVirtualizer(int session) {
    WritableMap m = Arguments.createMap();
    m.putBoolean("constructed", false);
    m.putBoolean("hasControl", false);
    m.putBoolean("enabled", false);
    m.putString("error", "");
    Virtualizer fx = null;
    try {
      fx = new Virtualizer(0, session);
      m.putBoolean("constructed", true);
      m.putBoolean("hasControl", fx.hasControl());
      m.putBoolean("enabled", fx.getEnabled());
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    } finally {
      if (fx != null) try { fx.release(); } catch (Throwable ignored) {}
    }
    return m;
  }

  private WritableMap probePresetReverb() {
    WritableMap m = Arguments.createMap();
    m.putBoolean("constructed", false);
    m.putBoolean("hasControl", false);
    m.putBoolean("enabled", false);
    m.putString("error", "");
    PresetReverb fx = null;
    try {
      fx = new PresetReverb(0, 0);
      m.putBoolean("constructed", true);
      m.putBoolean("hasControl", fx.hasControl());
      m.putBoolean("enabled", fx.getEnabled());
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    } finally {
      if (fx != null) try { fx.release(); } catch (Throwable ignored) {}
    }
    return m;
  }

  private WritableMap probeEnvironmentalReverb(int session) {
    WritableMap m = Arguments.createMap();
    m.putBoolean("constructed", false);
    m.putBoolean("hasControl", false);
    m.putBoolean("enabled", false);
    m.putString("error", "");
    EnvironmentalReverb fx = null;
    try {
      fx = new EnvironmentalReverb(0, session);
      m.putBoolean("constructed", true);
      m.putBoolean("hasControl", fx.hasControl());
      m.putBoolean("enabled", fx.getEnabled());
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    } finally {
      if (fx != null) try { fx.release(); } catch (Throwable ignored) {}
    }
    return m;
  }

  private String encodingName(int enc) {
    switch (enc) {
      case androidx.media3.common.C.ENCODING_PCM_16BIT: return "16bit";
      case androidx.media3.common.C.ENCODING_PCM_FLOAT: return "float";
      case androidx.media3.common.C.ENCODING_PCM_24BIT: return "24bit";
      case androidx.media3.common.C.ENCODING_PCM_32BIT: return "32bit";
      default: return "enc" + enc;
    }
  }

  private WritableMap probeDsp() {
    WritableMap m = Arguments.createMap();
    try {
      DspEqualizerProcessor dsp = DspEqualizerProcessor.getInstance();
      m.putBoolean("configured", dsp.getConfigureCount() > 0);
      m.putBoolean("encodingSupported", dsp.isEncodingSupported());
      m.putBoolean("enabled", dsp.isDspEnabled());
      m.putString("encoding", encodingName(dsp.getLastEncoding()));
      m.putInt("channels", dsp.getChannelCount());
      m.putInt("sampleRate", dsp.getSampleRate());
      m.putDouble("configureCount", dsp.getConfigureCount());
      m.putDouble("queueInputCount", dsp.getQueueInputCount());
      m.putDouble("filteredCount", dsp.getFilteredCount());
      m.putDouble("bypassCount", dsp.getBypassCount());
      m.putInt("errorStreak", dsp.getErrorStreak());
      m.putString("lastError", dsp.getLastError());
      m.putDouble("preampDb", dsp.getPreampDb());
      WritableArray gains = new WritableNativeArray();
      for (float g : dsp.getGains()) gains.pushDouble(g);
      m.putArray("gains", gains);
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    }
    return m;
  }

  private WritableMap probeBydDevice(String className) {
    WritableMap m = Arguments.createMap();
    m.putBoolean("classFound", false);
    m.putBoolean("instanceFound", false);
    m.putString("error", "");
    try {
      Class<?> cls = Class.forName(className);
      m.putBoolean("classFound", true);
      Method getInstance = cls.getMethod("getInstance", Context.class);
      Object inst = getInstance.invoke(null, reactContext.getApplicationContext());
      m.putBoolean("instanceFound", inst != null);
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    }
    return m;
  }

  /**
   * 氛围灯（IAL, Interior Ambient Light）通道探针。
   * SDK：android.hardware.bydauto.setting.BYDAutoSettingDevice，颜色经监听回调
   * onIALColorChanged(area,color) / onIALBrightnessChanged(area,brightness) / onIALAreaChanged(area) 下发；
   * 该设备无同步 getter。本探针做：类/实例、监听方法、全部无参 getter 清单与回读值，
   * 并用 Unsafe 分配一个空监听实例真调 registerListener/unregisterListener，
   * 抓异常判断 BYDAUTO_SETTING_GET=denied 是否封死回调通道（空实例不取数据，仅验通道）。
   */
  private WritableMap probeAmbient(boolean enabled) {
    WritableMap m = Arguments.createMap();
    m.putBoolean("listenRequested", enabled);
    m.putBoolean("classFound", false);
    m.putBoolean("instanceFound", false);
    m.putBoolean("registerListenerExists", false);
    m.putString("listenerParam", "");
    m.putBoolean("listenerInstantiated", false);
    m.putBoolean("registered", false);
    m.putString("instantiateError", "");
    m.putString("registerError", "");
    m.putString("unregisterError", "");
    WritableArray getters = new WritableNativeArray();
    WritableArray getterValues = new WritableNativeArray();
    m.putString("error", "");
    if (!enabled) {
      m.putArray("getters", getters);
      m.putArray("getterValues", getterValues);
      return m;
    }
    try {
      Class<?> devCls = Class.forName("android.hardware.bydauto.setting.BYDAutoSettingDevice");
      m.putBoolean("classFound", true);
      Method getInstance = devCls.getMethod("getInstance", Context.class);
      Object dev = getInstance.invoke(null, reactContext.getApplicationContext());
      m.putBoolean("instanceFound", dev != null);

      for (Method mm : devCls.getMethods()) {
        if (mm.getName().equals("registerListener") || mm.getName().equals("unregisterListener")) {
          StringBuilder sb = new StringBuilder();
          for (Class<?> p : mm.getParameterTypes()) sb.append(p.getName()).append(",");
          m.putBoolean("registerListenerExists", true);
          m.putString("listenerParam", sb.toString());
        }
      }

      if (dev != null) {
        for (Method mm : devCls.getMethods()) {
          String n = mm.getName();
          if (n.startsWith("get") && mm.getParameterCount() == 0 && !n.equals("getType")) {
            getters.pushString(n);
            WritableMap gv = Arguments.createMap();
            gv.putString("name", n);
            try {
              Object v = mm.invoke(dev);
              if (v instanceof Integer) gv.putInt("value", (Integer) v);
              else if (v instanceof String) gv.putString("value", (String) v);
              else gv.putString("value", String.valueOf(v));
            } catch (Throwable g) {
              gv.putString("error", throwableChain(g));
            }
            // 只保留与氛围灯/权限相关的 getter 明细，避免 140 项撑爆 payload
            if (isIalGetter(n)) getterValues.pushMap(gv);
          }
        }

        // —— 真注册试探：反射分配一个空监听实例，调 registerListener，抓异常判断 GET denied 是否封死通道 ——
        Object listener = null;
        try {
          Class<?> listenerCls = Class.forName("android.hardware.bydauto.setting.AbsBYDAutoSettingListener");
          listener = allocateAbstract(listenerCls);
          m.putBoolean("listenerInstantiated", listener != null);
        } catch (Throwable t) {
          m.putString("instantiateError", throwableChain(t));
        }
        if (listener != null) {
          Method reg = null;
          Method unreg = null;
          for (Method mm : devCls.getMethods()) {
            if (mm.getParameterCount() != 1) continue;
            if (mm.getName().equals("registerListener")) reg = mm;
            else if (mm.getName().equals("unregisterListener")) unreg = mm;
          }
          if (reg != null) {
            try {
              reg.invoke(dev, listener);
              m.putBoolean("registered", true);
            } catch (Throwable t) {
              m.putString("registerError", throwableChain(t));
            }
          }
          // 无论成败都尝试注销，避免残留监听
          if (unreg != null) {
            try {
              unreg.invoke(dev, listener);
            } catch (Throwable t) {
              m.putString("unregisterError", throwableChain(t));
            }
          }
        }
      }
    } catch (Throwable t) {
      Throwable c = t;
      if (t instanceof java.lang.reflect.InvocationTargetException && t.getCause() != null) c = t.getCause();
      m.putString("error", c.getClass().getSimpleName() + ": " + c.getMessage());
    }
    m.putArray("getters", getters);
    m.putArray("getterValues", getterValues);
    return m;
  }

  /** 悬浮窗（SYSTEM_ALERT_WINDOW）权限可达性探针。 */
  private WritableMap probeOverlay() {
    WritableMap m = Arguments.createMap();
    boolean can = false;
    String error = "";
    try {
      can = Settings.canDrawOverlays(reactContext.getApplicationContext());
    } catch (Throwable t) {
      error = t.getClass().getSimpleName() + ": " + t.getMessage();
    }
    m.putBoolean("canDrawOverlays", can);
    m.putString("error", error);
    return m;
  }

  /**
   * 悬浮窗真实挂载测试：在 UI 线程 addView 一个 1px 透明覆盖窗（TYPE_APPLICATION_OVERLAY 2038），
   * 挂上即移除，用于验证权限表显示 denied 时实际能否绘制。只读、不留残留窗口。
   */
  private WritableMap probeOverlayAttach() {
    final WritableMap m = Arguments.createMap();
    m.putBoolean("attempted", false);
    m.putBoolean("attached", false);
    m.putString("error", "");
    final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
    final Runnable task = () -> {
      m.putBoolean("attempted", true);
      try {
        WindowManager wm = (WindowManager) reactContext.getSystemService(Context.WINDOW_SERVICE);
        View v = new View(reactContext);
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
          1, 1,
          WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
          WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
          android.graphics.PixelFormat.TRANSLUCENT);
        lp.gravity = android.view.Gravity.TOP | android.view.Gravity.LEFT;
        lp.x = 0;
        lp.y = 0;
        wm.addView(v, lp);
        m.putBoolean("attached", true);
        wm.removeView(v);
      } catch (Throwable t) {
        m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
      } finally {
        latch.countDown();
      }
    };
    // 已在主线程时直接执行，避免自己等待自己导致死锁。
    if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
      task.run();
    } else {
      new android.os.Handler(android.os.Looper.getMainLooper()).post(task);
      try {
        latch.await(2500, java.util.concurrent.TimeUnit.MILLISECONDS);
      } catch (Throwable ignored) {
        m.putString("error", "等待 UI 线程超时");
      }
    }
    return m;
  }

  /** 展开异常链（InvocationTargetException 会把真实原因藏在 cause 里）。 */
  private static String throwableChain(Throwable t) {
    StringBuilder sb = new StringBuilder();
    Throwable cur = t;
    int depth = 0;
    while (cur != null && depth < 4) {
      if (depth > 0) sb.append(" <- ");
      sb.append(cur.getClass().getSimpleName());
      String msg = cur.getMessage();
      if (msg != null && !msg.isEmpty()) sb.append(": ").append(msg);
      cur = cur.getCause();
      depth++;
    }
    return sb.toString();
  }

  private static boolean isIalGetter(String n) {
    return n.startsWith("getIAL") || n.equals("getILDuration") || n.equals("getGetPermission")
      || n.equals("getSetPermission") || n.equals("getFeatureList");
  }

  /**
   * 分配一个抽象类的实例：Unsafe.allocateInstance 对 abstract 会直接拒绝，
   * 因此先用 sun.reflect.ReflectionFactory.newConstructorForSerialization 绕过构造器。
   */
  private static Object allocateAbstract(Class<?> cls) throws Exception {
    try {
      Class<?> rfCls = Class.forName("sun.reflect.ReflectionFactory");
      Object rf = rfCls.getMethod("getReflectionFactory").invoke(null);
      java.lang.reflect.Method m = rfCls.getMethod("newConstructorForSerialization",
        Class.class, java.lang.reflect.Constructor.class);
      java.lang.reflect.Constructor<?> ctor = (java.lang.reflect.Constructor<?>) m.invoke(
        rf, cls, Object.class.getDeclaredConstructor());
      ctor.setAccessible(true);
      return ctor.newInstance();
    } catch (Throwable t) {
      // 保底：Unsafe（对非抽象类有效）
      Class<?> unsafeCls = Class.forName("sun.misc.Unsafe");
      java.lang.reflect.Field f = unsafeCls.getDeclaredField("theUnsafe");
      f.setAccessible(true);
      Object unsafe = f.get(null);
      Method alloc = unsafeCls.getMethod("allocateInstance", Class.class);
      try {
        return alloc.invoke(unsafe, cls);
      } catch (Throwable inner) {
        inner.addSuppressed(t);
        throw inner;
      }
    }
  }

  private String permissionState(String perm) {
    try {
      int r = reactContext.checkPermission(perm, android.os.Process.myPid(), android.os.Process.myUid());
      return r == PackageManager.PERMISSION_GRANTED ? "granted" : "denied";
    } catch (Throwable t) {
      return "unknown";
    }
  }

  private WritableMap probeShizuku() {
    WritableMap m = Arguments.createMap();
    m.putBoolean("installed", false);
    m.putBoolean("running", false);
    m.putBoolean("authorized", false);
    m.putString("error", "");
    try {
      reactContext.getPackageManager().getPackageInfo("moe.shizuku.privileged.api", 0);
      m.putBoolean("installed", true);
    } catch (Throwable ignored) {
      // 未安装
    }
    try {
      Class<?> cls = Class.forName("rikka.shizuku.Shizuku");
      Method ping = cls.getMethod("pingBinder");
      Object r = ping.invoke(null);
      if (r instanceof Boolean) m.putBoolean("running", (Boolean) r);
      Method check = cls.getMethod("checkSelfPermission");
      Object c = check.invoke(null);
      if (c instanceof Integer) m.putBoolean("authorized", (Integer) c == PackageManager.PERMISSION_GRANTED);
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    }
    return m;
  }

  /** 常驻注册光线传感器监听，持续缓存最新 lux；重复调用安全。 */
  private synchronized void ensureLightListener() {
    if (lightListenerRegistered) return;
    try {
      SensorManager sm = (SensorManager) reactContext.getSystemService(Context.SENSOR_SERVICE);
      Sensor light = sm != null ? sm.getDefaultSensor(Sensor.TYPE_LIGHT) : null;
      if (sm == null || light == null) return;
      lightListener = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent event) { latestLux = event.values[0]; }
        @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
      };
      sm.registerListener(lightListener, light, SensorManager.SENSOR_DELAY_UI);
      lightListenerRegistered = true;
    } catch (Throwable t) {
      Log.w("UtilsModule", "register light sensor failed: " + t.getMessage());
    }
  }

  /** 读取常驻缓存的环境光照度（lux）；无传感器/尚无回调返回 -1。 */
  @ReactMethod
  public void getAmbientLightLux(Promise promise) {
    ensureLightListener();
    promise.resolve(latestLux);
  }

  /** 短暂注册光线传感器监听，采样当前环境光照度（lux）；无传感器或超时返回 -1。 */
  private double readLightLux(SensorManager sm) {
    if (sm == null) return -1;
    Sensor light = sm.getDefaultSensor(Sensor.TYPE_LIGHT);
    if (light == null) return -1;
    final double[] value = {-1};
    final CountDownLatch latch = new CountDownLatch(1);
    SensorEventListener listener = new SensorEventListener() {
      @Override public void onSensorChanged(SensorEvent event) {
        value[0] = event.values[0];
        latch.countDown();
      }
      @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };
    try {
      sm.registerListener(listener, light, SensorManager.SENSOR_DELAY_UI);
      latch.await(1, TimeUnit.SECONDS);
    } catch (Throwable ignored) {
    } finally {
      try { sm.unregisterListener(listener); } catch (Throwable ignored) {}
    }
    return value[0];
  }

  private WritableMap probeSensors() {
    WritableMap m = Arguments.createMap();
    WritableArray list = new WritableNativeArray();
    boolean light = false;
    int count = 0;
    SensorManager sm = null;
    try {
      sm = (SensorManager) reactContext.getSystemService(Context.SENSOR_SERVICE);
      List<Sensor> sensors = sm != null ? sm.getSensorList(Sensor.TYPE_ALL) : java.util.Collections.<Sensor>emptyList();
      count = sensors.size();
      for (Sensor s : sensors) {
        WritableMap e = Arguments.createMap();
        e.putString("name", s.getName());
        e.putString("vendor", s.getVendor());
        e.putInt("type", s.getType());
        e.putDouble("resolution", s.getResolution());
        e.putDouble("maxRange", s.getMaximumRange());
        list.pushMap(e);
        if (s.getType() == Sensor.TYPE_LIGHT) light = true;
      }
    } catch (Throwable t) {
      m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
    }
    m.putInt("count", count);
    m.putBoolean("lightSensorPresent", light);
    m.putDouble("lightLux", readLightLux(sm));
    m.putArray("list", list);
    return m;
  }

  /**
   * 汇总 EQ / 主题 / BYD 反射 / 权限 / Shizuku 所需的车机参数（只读探针）。
   * 所有读取均在 try/catch 内，失败填未知或 false，不向原生抛异常、不改任何设置。
   */
  @ReactMethod
  public void getDiagnosticInfo(boolean levelReactive, boolean ambientLinkage, Promise promise) {
    WritableMap root = Arguments.createMap();

    // 测试开关状态（随探针一并回传，便于勾选/不勾选两份结果对比）
    WritableMap switches = Arguments.createMap();
    switches.putBoolean("levelReactive", levelReactive);
    switches.putBoolean("ambientLinkage", ambientLinkage);
    root.putMap("switches", switches);

    // —— 环境 ——
    WritableMap env = Arguments.createMap();
    env.putString("brand", Build.BRAND);
    env.putString("manufacturer", Build.MANUFACTURER);
    env.putString("model", Build.MODEL);
    env.putString("device", Build.DEVICE);
    env.putString("product", Build.PRODUCT);
    env.putString("androidRelease", Build.VERSION.RELEASE);
    env.putInt("sdkInt", Build.VERSION.SDK_INT);
    env.putString("packageName", reactContext.getPackageName());
    String versionName = "";
    int versionCode = -1;
    try {
      android.content.pm.PackageInfo pi = reactContext.getPackageManager()
        .getPackageInfo(reactContext.getPackageName(), 0);
      versionName = pi.versionName != null ? pi.versionName : "";
      versionCode = pi.versionCode;
    } catch (Throwable ignored) {}
    env.putString("versionName", versionName);
    env.putInt("versionCode", versionCode);
    env.putDouble("time", System.currentTimeMillis());
    root.putMap("env", env);

    // —— 主题 / 昼夜 ——
    WritableMap theme = Arguments.createMap();
    int sysMask = android.content.res.Resources.getSystem().getConfiguration().uiMode
      & Configuration.UI_MODE_NIGHT_MASK;
    int appMask = reactContext.getResources().getConfiguration().uiMode
      & Configuration.UI_MODE_NIGHT_MASK;
    Activity act = reactContext.getCurrentActivity();
    int actMask = act != null
      ? act.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK
      : appMask;
    theme.putString("systemScheme", schemeOf(sysMask));
    theme.putString("appScheme", schemeOf(appMask));
    theme.putString("activityScheme", schemeOf(actMask));
    theme.putInt("systemMask", sysMask);
    theme.putInt("appMask", appMask);
    theme.putInt("activityMask", actMask);
    int nightMode = -1;
    try {
      UiModeManager um = (UiModeManager) reactContext.getSystemService(Context.UI_MODE_SERVICE);
      if (um != null) nightMode = um.getNightMode();
    } catch (Throwable ignored) {}
    theme.putInt("nightMode", nightMode);
    int brightness = -1;
    int brightnessMode = -1;
    try {
      brightness = Settings.System.getInt(reactContext.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS);
    } catch (Throwable ignored) {}
    try {
      brightnessMode = Settings.System.getInt(reactContext.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE);
    } catch (Throwable ignored) {}
    theme.putInt("brightness", brightness);
    theme.putInt("brightnessMode", brightnessMode);
    theme.putMap("sensors", probeSensors());
    root.putMap("theme", theme);

    // —— 近光灯反射 ——
    WritableMap beam = Arguments.createMap();
    beam.putBoolean("classFound", false);
    beam.putBoolean("instanceFound", false);
    beam.putBoolean("available", false);
    beam.putInt("raw", Integer.MIN_VALUE);
    beam.putString("state", "unknown");
    beam.putString("error", "");
    try {
      Class<?> deviceCls = Class.forName("android.hardware.bydauto.light.BYDAutoLightDevice");
      beam.putBoolean("classFound", true);
      Method getInstance = deviceCls.getMethod("getInstance", Context.class);
      Object device = getInstance.invoke(null, reactContext.getApplicationContext());
      beam.putBoolean("instanceFound", device != null);
      if (device != null) {
        Method read = device.getClass().getMethod("getLightStatus", int.class);
        Object res = read.invoke(device, 2 /* LIGHT_LOW_BEAM */);
        if (res instanceof Integer) {
          int raw = (Integer) res;
          beam.putInt("raw", raw);
          beam.putBoolean("available", true);
          beam.putString("state", raw == 1 ? "on" : raw == 0 ? "off" : "unknown");
        }
      }
    } catch (Throwable t) {
      Throwable cause = t;
      if (t instanceof java.lang.reflect.InvocationTargetException && t.getCause() != null) cause = t.getCause();
      beam.putString("error", cause.getClass().getSimpleName() + ": " + cause.getMessage());
    }
    root.putMap("beam", beam);

    // —— 音频 / 音效 ——
    WritableMap audio = Arguments.createMap();
    AudioManager am = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
    if (am != null) {
      audio.putString("sampleRate", am.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE));
      audio.putString("framesPerBuffer", am.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER));
      audio.putInt("musicVolume", am.getStreamVolume(AudioManager.STREAM_MUSIC));
      audio.putInt("ringerMode", am.getRingerMode());
    } else {
      audio.putString("sampleRate", "unknown");
      audio.putString("framesPerBuffer", "unknown");
      audio.putInt("musicVolume", -1);
      audio.putInt("ringerMode", -1);
    }
    int session = 0; // 输出 mix 会话
    WritableMap effects = Arguments.createMap();
    effects.putMap("equalizer", probeEqualizer(session));
    effects.putMap("bassBoost", probeBassBoost(session));
    effects.putMap("virtualizer", probeVirtualizer(session));
    effects.putMap("presetReverb", probePresetReverb());
    effects.putMap("environmentalReverb", probeEnvironmentalReverb(session));
    audio.putMap("effects", effects);
    audio.putMap("dsp", probeDsp());
    root.putMap("audio", audio);

    // —— BYD 设备类反射探测 ——
    WritableMap byd = Arguments.createMap();
    byd.putMap("light", probeBydDevice("android.hardware.bydauto.light.BYDAutoLightDevice"));
    byd.putMap("audio", probeBydDevice("android.hardware.bydauto.audio.BYDAutoAudioDevice"));
    byd.putMap("multimedia", probeBydDevice("android.hardware.bydauto.multimedia.BYDAutoMultimediaDevice"));
    root.putMap("byd", byd);

    // —— 氛围灯（IAL）通道 ——
    root.putMap("ambient", probeAmbient(ambientLinkage));

    // —— 悬浮窗通道 ——
    root.putMap("overlay", probeOverlay());
    root.putMap("overlayAttach", probeOverlayAttach());

    // —— 权限 ——
    WritableMap perms = Arguments.createMap();
    perms.putString("BYDAUTO_LIGHT_COMMON", permissionState("android.permission.BYDAUTO_LIGHT_COMMON"));
    perms.putString("BYDAUTO_LIGHT_GET", permissionState("android.permission.BYDAUTO_LIGHT_GET"));
    perms.putString("BYDAUTO_LIGHT_SET", permissionState("android.permission.BYDAUTO_LIGHT_SET"));
    perms.putString("BYDAUTO_SETTING_COMMON", permissionState("android.permission.BYDAUTO_SETTING_COMMON"));
    perms.putString("BYDAUTO_SETTING_GET", permissionState("android.permission.BYDAUTO_SETTING_GET"));
    perms.putString("BYDAUTO_SETTING_SET", permissionState("android.permission.BYDAUTO_SETTING_SET"));
    perms.putString("SYSTEM_ALERT_WINDOW", permissionState("android.permission.SYSTEM_ALERT_WINDOW"));
    perms.putString("MODIFY_AUDIO_SETTINGS", permissionState("android.permission.MODIFY_AUDIO_SETTINGS"));
    perms.putString("SHIZUKU_API_V23", permissionState("moe.shizuku.manager.permission.API_V23"));
    root.putMap("permissions", perms);

    // —— Shizuku ——
    root.putMap("shizuku", probeShizuku());

    promise.resolve(root);
  }

  /**
   * 播放电平探针：读取 DSP 逐帧统计的 RMS/峰值，在约 300ms 窗口内多次采样，
   * 回传波动区间，用于验证「音乐电平驱动泛光宽度」的数据源是否可用。只读、不影响音频。
   */
  @ReactMethod
  public void probeAudioLevel(boolean enabled, Promise promise) {
    new Thread(() -> {
      WritableMap m = Arguments.createMap();
      m.putBoolean("enabled", enabled);
      m.putBoolean("hasData", false);
      m.putDouble("rmsNow", 0);
      m.putDouble("rmsMin", 0);
      m.putDouble("rmsMax", 0);
      m.putDouble("rmsAvg", 0);
      m.putDouble("peak", 0);
      m.putDouble("dbfsMax", -120);
      m.putDouble("frameCount", 0);
      m.putDouble("ageMs", -1);
      m.putInt("sampleRate", 0);
      m.putInt("channels", 0);
      m.putString("error", "");
      if (!enabled) {
        m.putString("error", "电平探针未开启");
        promise.resolve(m);
        return;
      }
      try {
        DspEqualizerProcessor dsp = DspEqualizerProcessor.getInstance();
        m.putInt("sampleRate", dsp.getSampleRate());
        m.putInt("channels", dsp.getChannelCount());
        double min = -1, max = -1, sum = 0;
        int n = 0;
        for (int i = 0; i < 12; i++) {
          double v = dsp.getLevelRms();
          if (v >= 0) {
            if (min < 0 || v < min) min = v;
            if (v > max) max = v;
            sum += v;
            n++;
          }
          try { Thread.sleep(25); } catch (InterruptedException ignored) { }
        }
        double peak = dsp.getLevelPeak();
        long updated = dsp.getLevelUpdatedMs();
        long frames = dsp.getLevelFrameCount();
        long age = updated > 0 ? SystemClock.uptimeMillis() - updated : -1;
        m.putBoolean("hasData", frames > 0 && age >= 0 && age < 2000);
        if (n > 0) {
          m.putDouble("rmsNow", dsp.getLevelRms());
          m.putDouble("rmsMin", min);
          m.putDouble("rmsMax", max);
          m.putDouble("rmsAvg", sum / n);
        }
        m.putDouble("peak", peak);
        m.putDouble("dbfsMax", peak > 1e-6 ? 20 * Math.log10(peak) : -120);
        m.putDouble("frameCount", frames);
        m.putDouble("ageMs", age);
      } catch (Throwable t) {
        m.putString("error", t.getClass().getSimpleName() + ": " + t.getMessage());
      }
      promise.resolve(m);
    }, "level-probe").start();
  }

  /** 灯带视图挂载到当前 Activity（播放器页面进入时调用）。 */
  @ReactMethod
  public void attachLightStrip(Promise promise) {
    LightStripController.getInstance().attach(getCurrentActivity());
    promise.resolve(true);
  }

  /** 灯带视图从当前 Activity 移除（播放器页面离开时调用）。 */
  @ReactMethod
  public void detachLightStrip(Promise promise) {
    LightStripController.getInstance().detach();
    promise.resolve(true);
  }

  /** 下发灯带配置：是否开启、模式（rhythm/fixed）、固定色 #RRGGBB。 */
  @ReactMethod
  public void setLightStripState(boolean enabled, String mode, String colorHex, Promise promise) {
    LightStripController.getInstance().setConfig(enabled, mode, colorHex);
    promise.resolve(true);
  }

  /** 运行时申请 BYD 读取权限（SETTING_GET / LIGHT_GET），用于验证是否为危险权限。 */
  @ReactMethod
  public void requestBydRead(Promise promise) {
    WritableMap m = Arguments.createMap();
    m.putBoolean("requested", false);
    m.putString("error", "");
    try {
      Activity activity = reactContext.getCurrentActivity();
      if (activity == null) {
        m.putString("error", "无前台 Activity，无法弹权限申请");
      } else {
        activity.requestPermissions(new String[] {
          "android.permission.BYDAUTO_SETTING_GET",
          "android.permission.BYDAUTO_LIGHT_GET",
        }, 0x6279);
        m.putBoolean("requested", true);
      }
    } catch (Throwable t) {
      m.putString("error", throwableChain(t));
    }
    promise.resolve(m);
  }

  /**
   * 氛围灯颜色采样：直接轮询 getIALColor / getIALBrightness / getIALArea，
   * 记录读数次数、颜色跳变次数与去重颜色集合，用于判断颜色编码与是否可轮询。
   */
  @ReactMethod
  public void probeIalColor(int sampleCount, int intervalMs, Promise promise) {
    new Thread(() -> {
      WritableMap m = Arguments.createMap();
      m.putBoolean("ok", false);
      m.putInt("reads", 0);
      m.putInt("successReads", 0);
      m.putInt("transitions", 0);
      m.putString("lastColorHex", "");
      m.putInt("lastColor", 0);
      m.putInt("lastBrightness", -1);
      m.putInt("lastArea", -1);
      m.putDouble("elapsedMs", 0);
      m.putString("error", "");
      WritableArray colors = new WritableNativeArray();
      WritableArray areas = new WritableNativeArray();
      WritableArray brightness = new WritableNativeArray();
      m.putArray("colors", colors);
      m.putArray("areas", areas);
      m.putArray("brightness", brightness);
      final int total = sampleCount <= 0 ? 1 : sampleCount;
      final int gap = intervalMs < 0 ? 0 : intervalMs;
      try {
        Class<?> devCls = Class.forName("android.hardware.bydauto.setting.BYDAutoSettingDevice");
        Object dev = devCls.getMethod("getInstance", Context.class)
          .invoke(null, reactContext.getApplicationContext());
        Method gColor = devCls.getMethod("getIALColor");
        Method gBright = devCls.getMethod("getIALBrightness");
        Method gArea = devCls.getMethod("getIALArea");
        java.util.LinkedHashMap<Integer, Integer> colorCount = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<Integer, Integer> areaCount = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<Integer, Integer> brightCount = new java.util.LinkedHashMap<>();
        int prevColor = Integer.MIN_VALUE;
        int transitions = 0;
        int success = 0;
        long t0 = SystemClock.uptimeMillis();
        for (int i = 0; i < total; i++) {
          m.putInt("reads", i + 1);
          int c = Integer.MIN_VALUE, b = -1, a = -1;
          try {
            c = ((Number) gColor.invoke(dev)).intValue();
          } catch (Throwable ignored) { }
          try {
            b = ((Number) gBright.invoke(dev)).intValue();
          } catch (Throwable ignored) { }
          try {
            a = ((Number) gArea.invoke(dev)).intValue();
          } catch (Throwable ignored) { }
          if (c != Integer.MIN_VALUE) {
            success++;
            if (prevColor != Integer.MIN_VALUE && c != prevColor) transitions++;
            prevColor = c;
            Integer n = colorCount.get(c);
            colorCount.put(c, n == null ? 1 : n + 1);
            m.putInt("lastColor", c);
            m.putString("lastColorHex", String.format("#%08X", c));
          }
          if (b >= 0) {
            m.putInt("lastBrightness", b);
            Integer n = brightCount.get(b);
            brightCount.put(b, n == null ? 1 : n + 1);
          }
          if (a >= 0) {
            m.putInt("lastArea", a);
            Integer n = areaCount.get(a);
            areaCount.put(a, n == null ? 1 : n + 1);
          }
          if (gap > 0) {
            try { Thread.sleep(gap); } catch (InterruptedException ignored) { }
          }
        }
        m.putDouble("elapsedMs", SystemClock.uptimeMillis() - t0);
        m.putInt("successReads", success);
        m.putInt("transitions", transitions);
        m.putBoolean("ok", success > 0);
        for (java.util.Map.Entry<Integer, Integer> e : colorCount.entrySet()) {
          WritableMap cm = Arguments.createMap();
          cm.putInt("value", e.getKey());
          cm.putString("hex", String.format("#%08X", e.getKey()));
          cm.putInt("count", e.getValue());
          colors.pushMap(cm);
        }
        for (java.util.Map.Entry<Integer, Integer> e : areaCount.entrySet()) {
          WritableMap am = Arguments.createMap();
          am.putInt("value", e.getKey());
          am.putInt("count", e.getValue());
          areas.pushMap(am);
        }
        for (java.util.Map.Entry<Integer, Integer> e : brightCount.entrySet()) {
          WritableMap bm = Arguments.createMap();
          bm.putInt("value", e.getKey());
          bm.putInt("count", e.getValue());
          brightness.pushMap(bm);
        }
      } catch (Throwable t) {
        m.putString("error", throwableChain(t));
      }
      promise.resolve(m);
    }, "ial-probe").start();
  }

  @ReactMethod
  public void getSupportedAbis(Promise promise) {
    WritableArray array = new WritableNativeArray();
    for (String abi : Build.SUPPORTED_ABIS) {
      array.pushString(abi);
    }
    promise.resolve(array);
  }

  @ReactMethod
  public void installApk(String filePath, String fileProviderAuthority, Promise promise) {
    // https://github.com/mikehardy/react-native-update-apk/blob/master/android/src/main/java/net/mikehardy/rnupdateapk/RNUpdateAPK.java
    File file = new File(filePath);
    if (!file.exists()) {
      Log.e("Utils", "installApk: file doe snot exist '" + filePath + "'");
      // FIXME this should take a promise and fail it
      promise.reject("Utils", "installApk: file doe snot exist '" + filePath + "'");
      return;
    }

    if (Build.VERSION.SDK_INT >= 24) {
      // API24 and up has a package installer that can handle FileProvider content:// URIs
      Uri contentUri;
      try {
        contentUri = FileProvider.getUriForFile(getReactApplicationContext(), fileProviderAuthority, file);
      } catch (Exception e) {
        // FIXME should be a Promise.reject really
        Log.e("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'", e);
        promise.reject("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'");
        return;
        // throw e;
      }
      Intent installApp = new Intent(Intent.ACTION_INSTALL_PACKAGE);
      installApp.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      installApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      installApp.setData(contentUri);
      installApp.putExtra(Intent.EXTRA_INSTALLER_PACKAGE_NAME, reactContext.getApplicationInfo().packageName);
      reactContext.startActivity(installApp);
      promise.resolve(null);
    } else {
      // Old APIs do not handle content:// URIs, so use an old file:// style
      String cmd = "chmod 777 " + file;
      try {
        Runtime.getRuntime().exec(cmd);
      } catch (Exception e) {
        // e.printStackTrace();
        Log.e("Utils", "installApk exception : " + e.getMessage(), e);
        promise.reject("Utils", e.getMessage());
      }
      Intent intent = new Intent(Intent.ACTION_VIEW);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      intent.setDataAndType(Uri.parse("file://" + file), "application/vnd.android.package-archive");
      reactContext.startActivity(intent);
      promise.resolve(null);
    }
  }

  @ReactMethod
  public void screenkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  @ReactMethod
  public void screenUnkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  /**
   Gets the device's WiFi interface IP address
   @return device's WiFi IP if connected to WiFi, else '0.0.0.0'
   */
  @ReactMethod
  public void getWIFIIPV4Address(final Promise promise) throws Exception {
    // https://github.com/pusherman/react-native-network-info/blob/master/android/src/main/java/com/pusherman/networkinfo/RNNetworkInfo.java
    WifiManager wifi = (WifiManager) reactContext.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    new Thread(new Runnable() {
      public void run() {
        try {
          WifiInfo info = wifi.getConnectionInfo();
          int ipAddress = info.getIpAddress();
          @SuppressLint("DefaultLocale") String stringip = String.format("%d.%d.%d.%d", (ipAddress & 0xff), (ipAddress >> 8 & 0xff),
            (ipAddress >> 16 & 0xff), (ipAddress >> 24 & 0xff));
          promise.resolve(stringip);
        }catch (Exception e) {
          promise.resolve(null);
        }
      }
    }).start();
  }

  // https://stackoverflow.com/a/26117646
  @ReactMethod
  public void getDeviceName(final Promise promise) {
    String manufacturer = Build.MANUFACTURER;
    String model = Build.MODEL;
    if (model.startsWith(manufacturer)) {
      promise.resolve(capitalize(model));
    } else {
      promise.resolve(capitalize(manufacturer) + " " + model);
    }
  }
  private String capitalize(String s) {
    if (s == null || s.isEmpty()) {
      return "";
    }
    char first = s.charAt(0);
    if (Character.isUpperCase(first)) {
      return s;
    } else {
      return Character.toUpperCase(first) + s.substring(1);
    }
  }

  @ReactMethod
  public void isNotificationsEnabled(final Promise promise) {
    new Thread(() -> {
      boolean enabled = NotificationPermissionUtil.isNotificationsEnabled(
        reactContext.getApplicationContext());
      promise.resolve(enabled);
    }).start();
  }

  @ReactMethod
  public void openNotificationPermissionActivity(Promise promise) {
    new Thread(() -> {
      boolean result = NotificationPermissionUtil.openNotificationPermissionActivity(
        reactContext.getApplicationContext());
      promise.resolve(result);
    }).start();
  }

  @ReactMethod
  public void shareText(String shareTitle, String title, String text) {
    Intent shareIntent = new Intent(Intent.ACTION_SEND);
    shareIntent.setType("text/plain");
    shareIntent.putExtra(Intent.EXTRA_TEXT,text);
    shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
    Objects.requireNonNull(reactContext.getCurrentActivity()).startActivity(Intent.createChooser(shareIntent, shareTitle));
  }

  // https://stackoverflow.com/questions/73463341/in-per-app-language-how-to-get-app-locale-in-api-33-if-system-locale-is-diffe
  @ReactMethod
  public void getSystemLocales(Promise promise) {
    Locale locale = null;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      LocaleListCompat list = LocaleManagerCompat.getSystemLocales(reactContext);
      if (!list.isEmpty()) {
        locale = list.get(0);
      } else {
        promise.resolve(null);
        return;
      }
    } else {
      locale = Locale.getDefault();
    }
    if (locale == null) {
      promise.resolve("");
      return;
    }

    // 格式化成 zh_cn、en_us 等
    String language = locale.getLanguage(); // zh, en
    String country = locale.getCountry();   // CN, US
    String localeStr;

    if (!country.isEmpty()) {
      localeStr = language.toLowerCase() + "_" + country.toLowerCase();
    } else {
      localeStr = language.toLowerCase();
    }

    promise.resolve(localeStr);
  }

  // https://github.com/Anthonyzou/react-native-full-screen/blob/master/android/src/main/java/com/rn/full/screen/FullScreen.java
  //  @ReactMethod
  //  public void onFullScreen() {
  //    UiThreadUtil.runOnUiThread(() -> {
  //      Activity currentActivity = reactContext.getCurrentActivity();
  //      if (currentActivity == null) return;
  //      currentActivity.getWindow().getDecorView().setSystemUiVisibility(
  //        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
  //          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
  //          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
  //          | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION // hide nav bar
  //          | View.SYSTEM_UI_FLAG_FULLSCREEN // hide status bar
  //          | View.SYSTEM_UI_FLAG_IMMERSIVE
  //      );
  //    });
  //  }
  //  @ReactMethod
  //  public void offFullScreen() {
  //    UiThreadUtil.runOnUiThread(() -> {
  //      Activity currentActivity = reactContext.getCurrentActivity();
  //      if (currentActivity == null) return;
  //      currentActivity.getWindow().getDecorView().setSystemUiVisibility(
  //        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
  //          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
  //          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
  //      );
  //    });
  //  }

  @ReactMethod
  public void getWindowSize(Promise promise) {
    WritableMap params = Arguments.createMap();

    Activity currentActivity = reactContext.getCurrentActivity();
    if (currentActivity == null) {
      params.putInt("width", 0);
      params.putInt("height", 0);
      promise.resolve(params);
      return;
    }
    // 获取当前应用可用区域大小
    Window window = currentActivity.getWindow();
    Rect rect = new Rect();
    window.getDecorView().getWindowVisibleDisplayFrame(rect);
    // View decorView = window.getDecorView();
    // int width = decorView.getMeasuredWidth();
    // int height = decorView.getMeasuredHeight();
    params.putInt("width", rect.width());
    params.putInt("height", rect.height());
    promise.resolve(params);
  }

  @ReactMethod
  public void isIgnoringBatteryOptimization(Promise promise) {
    new Thread(() -> {
      boolean result = BatteryOptimizationUtil.isIgnoringBatteryOptimization(
        reactContext.getApplicationContext(),
        reactContext.getPackageName()
      );
      promise.resolve(result);
    }).start();
  }

  @ReactMethod
  public void requestIgnoreBatteryOptimization(Promise promise) {
    new Thread(() -> {
      try {
        boolean result = BatteryOptimizationUtil.requestIgnoreBatteryOptimization(
          reactContext.getApplicationContext(),
          reactContext.getPackageName()
        );
        promise.resolve(result);
      } catch (Exception e) {
        promise.reject("ERROR", e);
      }
    }).start();
  }
}

