package com.paralife.ai.core.designsystem

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.unit.dp

// Stitch "Tactical Calm" shape tokens:
//   sm (4px)  → M3 extraSmall  — checkboxes, mini-tags
//   DEFAULT (8px)  → M3 small  — buttons, inputs
//   md (12px) → M3 medium      — bento cards
//   lg (16px) → M3 large
//   xl (24px) → M3 extraLarge  — bottom sheets top corners
val ParalifShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(24.dp),
)
