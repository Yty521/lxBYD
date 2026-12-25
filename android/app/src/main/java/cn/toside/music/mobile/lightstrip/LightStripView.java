package cn.toside.music.mobile.lightstrip;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.Handler;
import android.os.Looper;
import android.view.View;

import com.guichaguri.trackplayer.dsp.DspEqualizerProcessor;

/**
 * 播放器屏幕左右两侧律动灯带（应用内视图，非系统悬浮窗）。
 *
 * 电平取自软件 DSP 逐帧平滑 RMS/峰值：声音越大，水平方向泛光越宽；
 * 颜色在律动模式下按能量在调色锚点间连续插值并平滑过渡，固定色模式直接使用设置色。
 * 垂直方向分切片做亮度/不透明度渐变，避免整条单色。
 */
public class LightStripView extends View {

  public static final String MODE_RHYTHM = "rhythm";
  public static final String MODE_FIXED = "fixed";

  /** 律动调色锚点：能量 0→1（舒缓蓝绿 → 过渡紫 → 节奏橙红）。 */
  private static final float[] STOPS = {0f, 0.30f, 0.55f, 0.80f, 1f};
  private static final int[][] PALETTE = {
      {0x3F, 0xA9, 0xF5}, // 0.00 舒适蓝
      {0x2F, 0xD6, 0xA7}, // 0.30 青绿
      {0x9B, 0x7B, 0xE8}, // 0.55 柔紫（过渡段）
      {0xFF, 0x8A, 0x5C}, // 0.80 暖橙
      {0xE8, 0x45, 0x3C}, // 1.00 绯红
  };

  private static final int SLICE_COUNT = 18;

  private final Handler handler = new Handler(Looper.getMainLooper());
  private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final float density;

  private boolean enabled = false;
  private String mode = MODE_RHYTHM;
  private int fixedColor = Color.parseColor("#3FA9F5");

  /** 平滑后的电平 0..1（快攻慢释）。 */
  private float level = 0f;
  /** 平滑逼近后的当前颜色。 */
  private int currentColor = rgb(PALETTE[0]);

  private final Runnable tick = new Runnable() {
    @Override
    public void run() {
      updateLevel();
      handler.postDelayed(this, 50);
    }
  };

  public LightStripView(Context context) {
    super(context);
    density = context.getResources().getDisplayMetrics().density;
    setWillNotDraw(false);
  }

  void setConfig(boolean enabled, String mode, String colorHex) {
    this.enabled = enabled;
    this.mode = mode == null ? MODE_RHYTHM : mode;
    if (colorHex != null && colorHex.length() > 0) {
      try {
        fixedColor = Color.parseColor(colorHex);
      } catch (Throwable ignored) {
      }
    }
    if (!enabled) level = 0f;
    invalidate();
  }

  void start() {
    handler.removeCallbacks(tick);
    handler.post(tick);
  }

  void stop() {
    handler.removeCallbacks(tick);
  }

  private void updateLevel() {
    double rms = 0;
    double peak = 0;
    try {
      DspEqualizerProcessor dsp = DspEqualizerProcessor.getInstance();
      rms = dsp.getLevelRms();
      peak = dsp.getLevelPeak();
    } catch (Throwable ignored) {
    }
    float raw = (float) Math.max(rms, peak * 0.8);
    float target = clamp((raw - 0.06f) / 0.5f, 0f, 1f);
    // 快攻慢释：上升跟手，下降缓慢回落。
    level = target >= level
        ? level + (target - level) * 0.5f
        : level + (target - level) * 0.06f;

    int targetColor = MODE_FIXED.equals(mode) ? fixedColor : paletteColor(level);
    currentColor = lerpColor(currentColor, targetColor, 0.08f);
    invalidate();
  }

  @Override
  protected void onDraw(Canvas canvas) {
    super.onDraw(canvas);
    int w = getWidth();
    int h = getHeight();
    if (!enabled || w <= 0 || h <= 0) return;

    float glowPx = dp(8f + level * 40f);
    float corePx = dp(2.5f);
    float baseAlpha = 0.55f + 0.45f * level;

    drawSide(canvas, 0, w, h, glowPx, corePx, baseAlpha, true);
    drawSide(canvas, w, w, h, glowPx, corePx, baseAlpha, false);
  }

  private void drawSide(Canvas canvas, float edgeX, int w, int h, float glowPx,
                        float corePx, float baseAlpha, boolean left) {
    for (int i = 0; i < SLICE_COUNT; i++) {
      float t = (float) i / (SLICE_COUNT - 1);
      float y0 = h * t;
      float y1 = h * (i + 1) / (SLICE_COUNT - 1);
      // 垂直方向：顶部亮、底部暗（深浅 + 不透明度双重渐变）。
      float sliceAlpha = lerp(0.95f, 0.28f, t) * baseAlpha;
      int sliceColor = shade(currentColor, t);

      float x0 = left ? 0 : w - glowPx;
      float x1 = left ? glowPx : w;
      int edge = Color.argb((int) (255 * sliceAlpha),
          Color.red(sliceColor), Color.green(sliceColor), Color.blue(sliceColor));
      int fade = Color.argb(0,
          Color.red(sliceColor), Color.green(sliceColor), Color.blue(sliceColor));
      paint.setShader(new LinearGradient(x0, 0, x1, 0, edge, fade, Shader.TileMode.CLAMP));
      canvas.drawRect(x0, y0, x1, y1, paint);
    }

    // 边缘核心亮条。
    int core = Color.argb((int) (235 * baseAlpha),
        Color.red(currentColor), Color.green(currentColor), Color.blue(currentColor));
    paint.setShader(null);
    paint.setColor(core);
    float coreLeft = left ? 0 : w - corePx;
    canvas.drawRect(coreLeft, 0, coreLeft + corePx, h, paint);
  }

  private static int paletteColor(float e) {
    e = clamp(e, 0f, 1f);
    int seg = 0;
    for (int i = 0; i < STOPS.length - 1; i++) {
      if (e >= STOPS[i] && e <= STOPS[i + 1]) {
        seg = i;
        break;
      }
    }
    float span = STOPS[seg + 1] - STOPS[seg];
    float k = span <= 0 ? 0 : (e - STOPS[seg]) / span;
    return lerpColor(rgb(PALETTE[seg]), rgb(PALETTE[seg + 1]), k);
  }

  private static int shade(int color, float t) {
    // 底部向黑色压暗最多 35%。
    int r = (int) (Color.red(color) * (1 - 0.35f * t));
    int g = (int) (Color.green(color) * (1 - 0.35f * t));
    int b = (int) (Color.blue(color) * (1 - 0.35f * t));
    return Color.rgb(r, g, b);
  }

  private static int rgb(int[] c) {
    return Color.rgb(c[0], c[1], c[2]);
  }

  private static int lerpColor(int a, int b, float k) {
    k = clamp(k, 0f, 1f);
    int r = (int) lerp(Color.red(a), Color.red(b), k);
    int g = (int) lerp(Color.green(a), Color.green(b), k);
    int bl = (int) lerp(Color.blue(a), Color.blue(b), k);
    return Color.rgb(r, g, bl);
  }

  private float dp(float v) {
    return v * density;
  }

  private static float lerp(float a, float b, float k) {
    return a + (b - a) * k;
  }

  private static float clamp(float v, float lo, float hi) {
    return v < lo ? lo : Math.min(v, hi);
  }
}
