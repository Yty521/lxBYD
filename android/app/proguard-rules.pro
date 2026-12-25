# ============================================================
# 基础混淆（R8/ProGuard）keep 规则
# 原则：JS 桥接方法名、Manifest 组件、反射/JNI 绑定类必须保留；
#       其余未引用代码由 R8 收缩，可优化类名按规则重命名。
# ============================================================

# ---------- React Native 框架 ----------
-keep class com.facebook.react.** { *; }
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
    @com.facebook.react.bridge.ReactMethod$IsBlockingSynchronousMethod <methods>;
    @com.facebook.react.uimanager.ReactProp <methods>;
    @com.facebook.react.uimanager.ReactPropGroup <methods>;
}
-keepclassmembers class ** {
    @androidx.annotation.Keep *;
}

# ---------- 应用自有模块（桥接 / 广播 / 组件 / QuickJS 互操作） ----------
# 体量小，为保证车机端稳定整体保留；普通工具类如需后续收窄可再迭代
-keep class cn.toside.music.mobile.** { *; }

# ---------- 原生三方模块 ----------
-keep class com.reactnativecommunity.asyncstorage.** { *; }
-keep class com.reactnativecommunity.clipboard.** { *; }
-keep class com.reactnativecommunity.slider.** { *; }
-keep class com.ocetnik.timer.** { *; }
-keep class com.filesystem.** { *; }
-keep class com.rnfs.** { *; }
-keep class com.localmediametadata.** { *; }
-keep class com.reactnativequickmd5.** { *; }
-keep class com.guichaguri.trackplayer.** { *; }
-keep class com.oblador.vectoricons.** { *; }
-keep class com.reactnativepagerview.** { *; }
-keep class com.reactnativenavigation.** { *; }
-keep class wang.harlon.quickjs.** { *; }

# ---------- 既有三方库（图片 / 标签 / 音频元数据） ----------
-keep class org.jaudiotagger.tag.** { *; }
-keep public class com.dylanvann.fastimage.* {*;}
-keep public class com.dylanvann.fastimage.** {*;}
-keep public class * implements com.bumptech.glide.module.GlideModule
-keep public class * extends com.bumptech.glide.module.AppGlideModule
-keep public enum com.bumptech.glide.load.ImageHeaderParser$** {
  **[] $VALUES;
  public *;
}

# ---------- 通用：序列化 / 枚举 / Parcelable ----------
-keepclassmembers class * implements java.io.Serializable {
    static final long serialVersionUID;
    private void writeObject(java.io.ObjectOutputStream);
    private void readObject(java.io.ObjectInputStream);
}
-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}
-keep class * implements android.os.Parcelable {
  public static final android.os.Parcelable$Creator *;
}

# ---------- 注解 / 元数据保留（避免反射读取注解被剥离） ----------
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses
-keepattributes EnclosingMethod

# ---------- 优化：允许 R8 调整访问修饰符以利于内联与收缩（不改变 keep 规则） ----------
-allowaccessmodification
