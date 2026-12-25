package cn.toside.music.mobile.userApi;

import android.os.Bundle;
import android.os.Handler;
import android.os.Message;
import android.util.Log;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import java.lang.Thread;
import java.util.HashMap;
import java.util.Map;

public class UserApiModule extends ReactContextBaseJavaModule {
  private static class Entry {
    JavaScriptThread thread;
    UtilsEvent event;
  }

  private final Map<String, Entry> entries = new HashMap<>();
  private final ReactApplicationContext reactContext;

  private int listenerCount = 0;

  UserApiModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
  }

  @Override
  public String getName() {
    return "UserApiModule";
  }

  @ReactMethod
  public void addListener(String eventName) {
    listenerCount += 1;
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    listenerCount -= count;
    if (listenerCount < 0) listenerCount = 0;
  }

  private Entry getOrCreateEvent(String apiId) {
    Entry entry = entries.get(apiId);
    if (entry == null) {
      entry = new Entry();
      entry.event = new UtilsEvent(this.reactContext);
      entries.put(apiId, entry);
    }
    return entry;
  }

  private void startScript(String apiId, ReadableMap data) {
    Entry entry = getOrCreateEvent(apiId);
    if (entry.thread != null) destroyApi(apiId);
    Bundle info = Arguments.toBundle(data);
    JavaScriptThread thread = new JavaScriptThread(this.reactContext, info, apiId);
    entry.thread = thread;
    thread.prepareHandler(new JsHandler(this.reactContext.getMainLooper(), entry.event, apiId));
    thread.getHandler().sendEmptyMessage(HandlerWhat.INIT);
    thread.setUncaughtExceptionHandler((t, ex) -> {
      Handler jsHandler = entry.thread != null ? entry.thread.getHandler() : null;
      if (jsHandler == null) return;
      Message message = jsHandler.obtainMessage();
      message.what = HandlerWhat.LOG;
      message.obj = new Object[]{"error", "Uncaught exception in JavaScriptThread: " + ex.getMessage()};
      jsHandler.sendMessage(message);
      Log.e("JavaScriptThread", "Uncaught exception: " + ex.getMessage());
    });
    Log.d("UserApi", "loadScript apiId=" + apiId + " thread=" + Thread.currentThread().getId());
  }

  @ReactMethod
  public void loadScript(ReadableMap data) {
    startScript("default", data);
  }

  @ReactMethod
  public void loadScriptTo(String apiId, ReadableMap data) {
    startScript(apiId == null || apiId.length() == 0 ? "default" : apiId, data);
  }

  @ReactMethod
  public boolean sendAction(String action, String info) {
    return sendActionTo("default", action, info);
  }

  @ReactMethod
  public boolean sendActionTo(String apiId, String action, String info) {
    Entry entry = entries.get(apiId == null ? "default" : apiId);
    if (entry == null || entry.thread == null) return false;
    Handler jsHandler = entry.thread.getHandler();
    Message message = jsHandler.obtainMessage();
    message.what = HandlerWhat.ACTION;
    message.obj = new Object[]{action, info};
    jsHandler.sendMessage(message);
    return true;
  }

  @ReactMethod
  public void destroy() {
    destroyApi("default");
  }

  @ReactMethod
  public void destroyAll() {
    for (String apiId : new java.util.ArrayList<>(entries.keySet())) {
      destroyApi(apiId);
    }
    entries.clear();
  }

  @ReactMethod
  public void destroyApi(String apiId) {
    String id = apiId == null ? "default" : apiId;
    Entry entry = entries.get(id);
    if (entry == null || entry.thread == null) return;
    entry.thread.getHandler().sendEmptyMessage(HandlerWhat.DESTROY);
    entry.thread.stopThread();
    entry.thread = null;
  }
}
