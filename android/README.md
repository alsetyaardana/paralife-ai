# Paralife Android

Native Android client for Paralife — the personal OS for daily execution.

## Requirements

| Tool | Required version | Notes |
|------|-----------------|-------|
| Android Studio | Hedgehog 2023.1+ | JBR 21 is bundled |
| JDK | 21 (Android Studio JBR) | JDK 25 is NOT compatible with Gradle 8.11.1 |
| Android SDK | Build Tools 35, Platform API 35 | |
| Gradle | 8.11.1 (wrapper) | Managed by `gradlew` |
| Min SDK | 26 (Android 8.0) | |

## Build

**Always build using `JAVA_HOME` pointed at Android Studio's bundled JBR:**

```powershell
# PowerShell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew assembleDebug
```

```bash
# Bash / WSL
export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
export ANDROID_HOME="$LOCALAPPDATA/Android/Sdk"
./gradlew assembleDebug
```

Output: `app/build/outputs/apk/debug/app-debug.apk`

## Run

Open the project in Android Studio (`File → Open → android/`) and use the standard Run button, or install the debug APK directly:

```bash
adb install app/build/outputs/apk/debug/app-debug.apk
```

## Project structure

```
android/
├── app/
│   └── src/main/
│       ├── java/com/paralife/ai/
│       │   ├── MainActivity.kt
│       │   ├── ParalifApplication.kt
│       │   ├── core/
│       │   │   ├── designsystem/       # Color, Theme, Type, Shape + 7 components
│       │   │   ├── navigation/         # NavGraph, TopLevelDestination
│       │   │   └── network/            # NetworkModule (placeholder, not connected)
│       │   └── feature/
│       │       ├── today/              # Command Day screen
│       │       ├── capture/            # Quick Capture screen
│       │       ├── tasks/              # Tasks screen
│       │       ├── finance/            # Ardfinance screen
│       │       └── more/               # More screen
│       ├── res/
│       │   ├── values/strings.xml
│       │   ├── values/themes.xml
│       │   └── mipmap-anydpi-v26/      # Adaptive launcher icons
│       └── AndroidManifest.xml
├── gradle/
│   ├── libs.versions.toml              # Version catalog
│   └── wrapper/
├── design/                             # Stitch design references (not compiled)
│   └── stitch/android/                 # 15 screens + DESIGN.md "Tactical Calm"
└── docs/android/                       # Architecture and handoff docs
```

## Current limitations

- All screens are placeholders — no real data, no API calls.
- Inter font is not yet loaded (system sans-serif used as fallback). See `Type.kt`.
- No authentication — backend connection is M2 scope.
- Dark mode is derived from Stitch inverse tokens; not independently verified in Stitch.
- Physical device ADB: connect via USB, authorize once on device, then `adb install -r app/build/outputs/apk/debug/app-debug.apk`.

## Design reference

`design/stitch/android/tactical_calm/DESIGN.md` — color palette, typography scale, spacing, shape, and component rules. All design tokens in `core/designsystem/` are sourced from this file.
