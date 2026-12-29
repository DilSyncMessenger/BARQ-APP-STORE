# Preserve stack trace line numbers for crash triage while obfuscating file names
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Firestore model classes and property annotations
-keep class com.example.model.** { *; }
-keepclassmembers class com.example.model.** {
    @com.google.firebase.firestore.PropertyName *;
    <fields>;
    <init>(...);
}

# Firebase Messaging & Credentials keep rules
-keep class com.example.service.BarqMessagingService { *; }
-keepattributes *Annotation*, Signature, InnerClasses

# OkHttp optional platform classes
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

