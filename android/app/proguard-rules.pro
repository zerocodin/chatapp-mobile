# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in the Android SDK tools.

# ===== React Native =====
-keep class com.facebook.hermes.unicode.** { *; }
-keep class com.facebook.jni.** { *; }

# ===== OkHttp / OkIO (used by networking) =====
-dontwarn okhttp3.**
-dontwarn okio.**
-keep class okhttp3.** { *; }
-keep interface okhttp3.** { *; }

# ===== Socket.IO =====
-keep class io.socket.** { *; }
-dontwarn io.socket.**

# ===== App-specific =====
-keep class com.chatapp.** { *; }

# Keep data model classes used by API responses
-keepclassmembers class com.chatapp.** {
    <fields>;
}