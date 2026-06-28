package com.paralife.ai.feature.tasks

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/tugas_paralife/
@Composable
fun TasksScreen() {
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "Tasks")
        ParalifEmptyPlaceholder(
            message = "Project dan daftar tugas berdasarkan kuadran.",
            modifier = Modifier.padding(top = 24.dp),
        )
    }
}
