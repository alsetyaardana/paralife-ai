package com.paralife.ai.feature.more

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifPrimaryButton
import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/lainnya_paralife/
@Composable
fun MoreScreen(onLogout: () -> Unit = {}) {
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "More")
        ParalifEmptyPlaceholder(
            message = "Search, Focus Timer, Routines, Perencana Harian, dan Settings.",
            modifier = Modifier
                .weight(1f)
                .padding(top = 24.dp),
        )
        ParalifPrimaryButton(
            text = "Keluar",
            onClick = onLogout,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 24.dp),
        )
    }
}
