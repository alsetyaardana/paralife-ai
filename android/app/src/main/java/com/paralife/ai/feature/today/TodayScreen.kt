package com.paralife.ai.feature.today

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/hari_ini_paralife/
// Placeholder — full implementation in a later milestone.
@Composable
fun TodayScreen() {
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "Command Day")
        ParalifEmptyPlaceholder(
            message = "Jadwal hari ini, agenda, dan rutinitas harian.",
            modifier = Modifier.padding(top = 24.dp),
        )
    }
}
