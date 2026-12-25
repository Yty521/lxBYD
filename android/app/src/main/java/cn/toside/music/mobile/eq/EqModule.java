package cn.toside.music.mobile.eq;

import android.util.Log;

import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.guichaguri.trackplayer.dsp.DspEqualizerProcessor;

import java.util.ArrayList;
import java.util.List;

/**
 * 均衡器桥接（应用内软件 DSP，不依赖系统 audiofx / Equalizer）。
 * 增益下发到 media3 AudioProcessor，在 PCM 输出阶段逐样本滤波。
 */
public class EqModule extends ReactContextBaseJavaModule {
  private static final String TAG = "EqModule";

  EqModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "EqModule";
  }

  private int nearestBandIndex(int bandHz, List<Integer> targetHz) {
    int best = -1;
    long bestDist = Long.MAX_VALUE;
    for (int i = 0; i < targetHz.size(); i++) {
      long d = Math.abs((long) bandHz - targetHz.get(i));
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  @ReactMethod
  public void applyEqualizer(boolean enabled, ReadableArray levels, ReadableArray targetFrequencies) {
    DspEqualizerProcessor dsp = DspEqualizerProcessor.getInstance();

    if (!enabled) {
      dsp.setEnabled(false);
      return;
    }

    try {
      List<Integer> targetHz = new ArrayList<>();
      List<Double> targetDb = new ArrayList<>();
      for (int i = 0; i < targetFrequencies.size(); i++) {
        targetHz.add(targetFrequencies.getInt(i));
      }
      for (int i = 0; i < levels.size(); i++) {
        targetDb.add(levels.getDouble(i));
      }

      float[] gains = new float[DspEqualizerProcessor.BAND_COUNT];
      for (int b = 0; b < DspEqualizerProcessor.BAND_COUNT; b++) {
        int bandHz = DspEqualizerProcessor.FREQUENCIES[b];
        int idx = nearestBandIndex(bandHz, targetHz);
        double db = idx >= 0 && idx < targetDb.size() ? targetDb.get(idx) : 0;
        gains[b] = (float) Math.max(-12.0, Math.min(12.0, db));
      }

      dsp.setGains(gains);
      dsp.setEnabled(true);
      StringBuilder sb = new StringBuilder("apply gains:");
      for (float g : gains) sb.append(' ').append(g);
      Log.d(TAG, sb.toString());
    } catch (Throwable t) {
      Log.w(TAG, "apply equalizer failed: " + t.getMessage());
    }
  }

  @ReactMethod
  public void destroy() {
    try {
      DspEqualizerProcessor.getInstance().setEnabled(false);
    } catch (Throwable ignored) {
    }
  }
}
