package com.paralife.ai.core.designsystem

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

// Stitch specifies Inter (Google Fonts). Inter is wired up here as a downloadable
// font using the GoogleFont API (requires adding the cert resource
// res/values/font_certs.xml from the Google Fonts provider documentation).
// Until that resource is added, FontFamily.SansSerif is used as a drop-in —
// the type SCALE (sizes, weights, tracking) is already correct.
//
// To enable Inter:
//   1. Add cert XML: https://developer.android.com/develop/ui/compose/text/fonts#downloadable
//   2. Replace FontFamily.SansSerif below with the InterFontFamily using GoogleFont.Provider.

private val Inter = FontFamily.SansSerif // TODO: replace with Inter via GoogleFont.Provider

// Typography mapped 1-to-1 from Stitch "Tactical Calm" type scale.
// See: design/stitch/android/tactical_calm/DESIGN.md → typography section.
val ParalifTypography = Typography(
    // display-lg: 32sp / W700 / LS -0.02em / LH 40sp
    displayLarge = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.Bold,
        fontSize = 32.sp,
        lineHeight = 40.sp,
        letterSpacing = (-0.64).sp,
    ),
    // headline-md: 24sp / W600 / LS -0.01em / LH 32sp
    headlineLarge = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 32.sp,
        letterSpacing = (-0.24).sp,
    ),
    // headline-md-mobile: 20sp / W600 / LH 28sp
    headlineMedium = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 28.sp,
        letterSpacing = 0.sp,
    ),
    // title-sm: 18sp / W600 / LH 24sp
    titleLarge = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.SemiBold,
        fontSize = 18.sp,
        lineHeight = 24.sp,
        letterSpacing = 0.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
        letterSpacing = 0.sp,
    ),
    // body-lg: 16sp / W400 / LH 24sp
    bodyLarge = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
        letterSpacing = 0.sp,
    ),
    // body-md: 14sp / W400 / LH 20sp (Stitch minimum body size)
    bodyMedium = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.1.sp,
    ),
    // label-sm: 12sp / W500 / LH 16sp
    labelMedium = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.sp,
    ),
    // label-caps: 12sp / W700 / LS +0.05em / LH 16sp — mapped to labelSmall
    labelSmall = TextStyle(
        fontFamily = Inter,
        fontWeight = FontWeight.Bold,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.6.sp,
    ),
)
