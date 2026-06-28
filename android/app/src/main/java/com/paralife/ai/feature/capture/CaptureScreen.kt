package com.paralife.ai.feature.capture

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/tangkap_cepat_paralife/
@Composable
fun CaptureScreen() {
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "Capture")
        ParalifEmptyPlaceholder(
            message = "Input cepat dan AI Capture akan tersedia di sini.",
            modifier = Modifier.padding(top = 24.dp),
        )
    }
}
