# Paralife Android

Native Kotlin/Jetpack Compose client for fast daily execution against the shared Paralife backend.

Implemented source includes session/CSRF authentication, Today/Command Day, tasks and activities, planner/timeboxing, routines, focus, Quick Capture/AI review, search, Finance dashboard/quick expense, and supporting More/status flows. The established architecture is DTO -> Repository -> ViewModel -> Compose UI with Hilt and Retrofit/OkHttp.

## Build

Use JDK 21 and the Android SDK required by the version catalog:

```powershell
Set-Location android
.\gradlew testLocalDebugUnitTest testProductionDebugUnitTest
.\gradlew lintLocalDebug lintProductionDebug
.\gradlew assembleLocalDebug assembleProductionDebug
```

Open `android/` in Android Studio for device runs. Generated Gradle/build/APK output is ignored.

Automated JVM/build success is not device verification. Instrumented tests require an emulator or physical device, and important production workflows require explicit owner-authorized physical validation. Never create/delete production data merely to test a build without approval.

See [Android Current State](../docs/android/CURRENT_STATE.md). Older milestone handoff/stabilization documents are historical records.
