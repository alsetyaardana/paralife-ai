package com.paralife.ai.feature.more

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.paralife.ai.core.designsystem.component.ParalifPrimaryButton
import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/lainnya_paralife/
@Composable
fun MoreScreen(
    onLogout: () -> Unit = {},
    onNavigatePlanner: () -> Unit = {},
    onNavigateRoutines: () -> Unit = {},
    onNavigateFocus: () -> Unit = {},
) {
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "More")
        Column(modifier = Modifier.weight(1f).padding(horizontal = 24.dp, vertical = 16.dp)) {
            ParalifPrimaryButton(
                text = "Sesi Fokus",
                onClick = onNavigateFocus,
            )
            Spacer(modifier = Modifier.height(12.dp))
            ParalifPrimaryButton(
                text = "Perencana Harian",
                onClick = onNavigatePlanner,
            )
            Spacer(modifier = Modifier.height(12.dp))
            ParalifPrimaryButton(
                text = "Rutinitas",
                onClick = onNavigateRoutines,
            )
        }
        ParalifPrimaryButton(
            text = "Keluar",
            onClick = onLogout,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 24.dp),
        )
    }
}
