package cn.toside.music.mobile.lightstrip;

import android.app.Activity;
import android.view.ViewGroup;
import android.widget.FrameLayout;

/**
 * 灯带控制器：持有灯带视图，负责挂载到 Activity 内容根视图、配置下发与移除。
 * 单例，跨页面复用；detach 时移除视图但保留实例。
 * 注意：@ReactMethod 回调不在主线程，所有 View 操作必须派发到 UI 线程，
 * 否则会抛 CalledFromWrongThreadException 导致 UI 崩溃（音频服务独立不受影响）。
 */
public class LightStripController {

  private static LightStripController instance;

  private LightStripView view;
  private Activity activity;
  private boolean configEnabled = false;
  private String mode = LightStripView.MODE_RHYTHM;
  private String colorHex = "#3FA9F5";

  private LightStripController() {
  }

  public static synchronized LightStripController getInstance() {
    if (instance == null) instance = new LightStripController();
    return instance;
  }

  /** 页面挂载时调用：把灯带加到内容根视图，并按当前配置刷新。 */
  public synchronized void attach(Activity activity) {
    if (activity == null) return;
    this.activity = activity;
    activity.runOnUiThread(() -> {
      ViewGroup root = (ViewGroup) activity.findViewById(android.R.id.content);
      if (root == null) return;
      if (view == null) view = new LightStripView(activity);
      if (view.getParent() == null) {
        root.addView(view, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
      }
      applyConfig();
    });
  }

  /** 页面卸载时调用：从根视图移除灯带。 */
  public synchronized void detach() {
    final Activity act = activity;
    if (act == null || view == null) return;
    act.runOnUiThread(() -> {
      view.stop();
      ViewGroup parent = (ViewGroup) view.getParent();
      if (parent != null) parent.removeView(view);
    });
  }

  /** 设置变化时调用：刷新配置；视图已挂载则即时生效。 */
  public synchronized void setConfig(boolean enabled, String mode, String colorHex) {
    this.configEnabled = enabled;
    this.mode = mode;
    this.colorHex = colorHex;
    if (activity != null && view != null) {
      activity.runOnUiThread(this::applyConfig);
    }
  }

  private void applyConfig() {
    if (view == null) return;
    view.setConfig(configEnabled, mode, colorHex);
    if (configEnabled) view.start(); else view.stop();
  }

  /** 宿主销毁时释放。 */
  public synchronized void onDestroy() {
    detach();
  }
}
