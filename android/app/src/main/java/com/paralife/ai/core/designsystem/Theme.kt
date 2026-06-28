package com.paralife.ai.core.designsystem

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val LightColorScheme = lightColorScheme(
    primary = TcPrimary,
    onPrimary = TcOnPrimary,
    primaryContainer = TcPrimaryContainer,
    onPrimaryContainer = TcOnPrimaryContainer,
    inversePrimary = TcInversePrimary,
    secondary = TcSecondary,
    onSecondary = TcOnSecondary,
    secondaryContainer = TcSecondaryContainer,
    onSecondaryContainer = TcOnSecondaryContainer,
    tertiary = TcTertiary,
    onTertiary = TcOnTertiary,
    tertiaryContainer = TcTertiaryContainer,
    onTertiaryContainer = TcOnTertiaryContainer,
    error = TcError,
    onError = TcOnError,
    errorContainer = TcErrorContainer,
    onErrorContainer = TcOnErrorContainer,
    background = TcBackground,
    onBackground = TcOnBackground,
    surface = TcSurface,
    onSurface = TcOnSurface,
    surfaceVariant = TcSurfaceVariant,
    onSurfaceVariant = TcOnSurfaceVariant,
    surfaceTint = TcSurfaceTint,
    inverseSurface = TcInverseSurface,
    inverseOnSurface = TcInverseOnSurface,
    outline = TcOutline,
    outlineVariant = TcOutlineVariant,
    surfaceContainerLowest = TcSurfaceContainerLowest,
    surfaceContainerLow = TcSurfaceContainerLow,
    surfaceContainer = TcSurfaceContainer,
    surfaceContainerHigh = TcSurfaceContainerHigh,
    surfaceContainerHighest = TcSurfaceContainerHighest,
)

private val DarkColorScheme = darkColorScheme(
    primary = TcDarkPrimary,
    onPrimary = TcDarkOnPrimary,
    primaryContainer = TcDarkPrimaryContainer,
    onPrimaryContainer = TcDarkOnPrimaryContainer,
    inversePrimary = TcDarkInversePrimary,
    secondary = TcDarkSecondary,
    onSecondary = TcDarkOnSecondary,
    secondaryContainer = TcDarkSecondaryContainer,
    onSecondaryContainer = TcDarkOnSecondaryContainer,
    tertiary = TcDarkTertiary,
    onTertiary = TcDarkOnTertiary,
    tertiaryContainer = TcDarkTertiaryContainer,
    onTertiaryContainer = TcDarkOnTertiaryContainer,
    error = TcDarkError,
    onError = TcDarkOnError,
    errorContainer = TcDarkErrorContainer,
    onErrorContainer = TcDarkOnErrorContainer,
    background = TcDarkBackground,
    onBackground = TcDarkOnBackground,
    surface = TcDarkSurface,
    onSurface = TcDarkOnSurface,
    surfaceVariant = TcDarkSurfaceVariant,
    onSurfaceVariant = TcDarkOnSurfaceVariant,
    inverseSurface = TcDarkInverseSurface,
    inverseOnSurface = TcDarkInverseOnSurface,
    outline = TcDarkOutline,
    outlineVariant = TcDarkOutlineVariant,
    surfaceContainerLowest = TcDarkSurfaceContainerLowest,
    surfaceContainerLow = TcDarkSurfaceContainerLow,
    surfaceContainer = TcDarkSurfaceContainer,
    surfaceContainerHigh = TcDarkSurfaceContainerHigh,
    surfaceContainerHighest = TcDarkSurfaceContainerHighest,
)

@Composable
fun ParalifTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    MaterialTheme(
        colorScheme = colorScheme,
        typography = ParalifTypography,
        shapes = ParalifShapes,
        content = content,
    )
}
