package com.paralife.ai.feature.more

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.paralife.ai.BuildConfig
import com.paralife.ai.core.designsystem.component.ParalifPrimaryButton

import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/lainnya_paralife/
@Composable
fun MoreScreen(
    username: String = "",
    onLogout: () -> Unit = {},
    onNavigatePlanner: () -> Unit = {},
    onNavigateRoutines: () -> Unit = {},
    onNavigateFocus: () -> Unit = {},
    onNavigateSearch: () -> Unit = {},
) {
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "More")
        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 16.dp),
        ) {
            if (username.isNotBlank()) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp),
                ) {
                    Icon(
                        Icons.Outlined.AccountCircle,
                        contentDescription = null,
                        modifier = Modifier.size(40.dp),
                        tint = MaterialTheme.colorScheme.primary,
                    )
                    Column(modifier = Modifier.padding(start = 12.dp)) {
                        Text(username, style = MaterialTheme.typography.titleSmall)
                        Text(
                            "Akun aktif",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                HorizontalDivider()
                Spacer(Modifier.height(16.dp))
            }

            ParalifPrimaryButton(text = "Cari", onClick = onNavigateSearch)
            Spacer(Modifier.height(12.dp))
            ParalifPrimaryButton(text = "Sesi Fokus", onClick = onNavigateFocus)
            Spacer(Modifier.height(12.dp))
            ParalifPrimaryButton(text = "Perencana Harian", onClick = onNavigatePlanner)
            Spacer(Modifier.height(12.dp))
            ParalifPrimaryButton(text = "Rutinitas", onClick = onNavigateRoutines)

            Spacer(Modifier.height(24.dp))
            HorizontalDivider()
            Spacer(Modifier.height(12.dp))
            Text(
                "Paralife AI v${BuildConfig.VERSION_NAME}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        ParalifPrimaryButton(
            text = "Keluar",
            onClick = onLogout,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 24.dp),
        )
    }
}
