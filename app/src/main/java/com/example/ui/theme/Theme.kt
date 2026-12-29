package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

private val BarqLightColorScheme = lightColorScheme(
    primary = Emerald700,
    onPrimary = PureWhite,
    primaryContainer = Emerald100,
    onPrimaryContainer = Emerald950,
    secondary = Emerald600,
    onSecondary = PureWhite,
    secondaryContainer = Emerald50,
    onSecondaryContainer = Emerald900,
    tertiary = AmberWarning,
    onTertiary = PureWhite,
    tertiaryContainer = AmberContainerLight,
    onTertiaryContainer = Emerald950,
    background = SurfaceLight,
    onBackground = InkLight,
    surface = PureWhite,
    onSurface = InkLight,
    surfaceVariant = SurfaceLowLight,
    onSurfaceVariant = InkMutedLight,
    surfaceContainerLowest = PureWhite,
    surfaceContainerLow = SurfaceLight,
    surfaceContainer = SurfaceLowLight,
    surfaceContainerHigh = SurfaceHighLight,
    outline = OutlineLight,
    outlineVariant = Emerald100,
    error = DangerRed,
    onError = PureWhite,
    errorContainer = DangerContainerLight,
    onErrorContainer = DangerRed,
)

private val BarqDarkColorScheme = darkColorScheme(
    primary = Emerald400,
    onPrimary = Emerald950,
    primaryContainer = Emerald800,
    onPrimaryContainer = Emerald100,
    secondary = Emerald300,
    onSecondary = Emerald950,
    secondaryContainer = Emerald900,
    onSecondaryContainer = Emerald100,
    tertiary = StarGold,
    onTertiary = Emerald950,
    tertiaryContainer = AmberContainerDark,
    onTertiaryContainer = AmberContainerLight,
    background = SurfaceDark,
    onBackground = InkDark,
    surface = SurfaceLowDark,
    onSurface = InkDark,
    surfaceVariant = SurfaceCardDark,
    onSurfaceVariant = InkMutedDark,
    surfaceContainerLowest = SurfaceDark,
    surfaceContainerLow = SurfaceLowDark,
    surfaceContainer = SurfaceCardDark,
    surfaceContainerHigh = SurfaceHighDark,
    outline = OutlineDark,
    outlineVariant = SurfaceHighDark,
    error = ColorTokens.DarkError,
    onError = DangerContainerDark,
    errorContainer = DangerContainerDark,
    onErrorContainer = DangerContainerLight,
)

private object ColorTokens {
    val DarkError = androidx.compose.ui.graphics.Color(0xFFFCA5A5)
}

val BarqShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun BarqAppStoreTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    isUrdu: Boolean = false,
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) BarqDarkColorScheme else BarqLightColorScheme
    val layoutDirection = if (isUrdu) LayoutDirection.Rtl else LayoutDirection.Ltr

    CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = barqTypography(isUrdu),
            shapes = BarqShapes,
            content = content,
        )
    }
}
