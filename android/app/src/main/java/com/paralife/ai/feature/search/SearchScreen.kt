package com.paralife.ai.feature.search

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifLoadingPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchScreen(
    onBack: () -> Unit,
    onNavigateTasks: () -> Unit,
    onNavigateRoutines: () -> Unit,
    viewModel: SearchViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsState()
    val query by viewModel.query.collectAsState()
    var noteDetail by remember { mutableStateOf<SearchNavTarget.NoteDetail?>(null) }

    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(
            title = "Cari",
            navigationIcon = {
                IconButton(onClick = onBack) {
                    Icon(Icons.Default.ArrowBack, contentDescription = "Kembali")
                }
            },
        )

        OutlinedTextField(
            value = query,
            onValueChange = { viewModel.onQueryChange(it) },
            placeholder = { Text("Cari project, task, catatan…") },
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            singleLine = true,
            trailingIcon = {
                if (query.isNotEmpty()) {
                    IconButton(onClick = { viewModel.clear() }) {
                        Icon(Icons.Default.Close, contentDescription = "Hapus", modifier = Modifier.size(18.dp))
                    }
                }
            },
        )

        when (val state = uiState) {
            is SearchUiState.Idle -> ParalifEmptyPlaceholder(
                message = "Ketik minimal 2 karakter untuk mencari.",
                modifier = Modifier.padding(top = 32.dp),
            )
            is SearchUiState.Loading -> ParalifLoadingPlaceholder(message = "Mencari…")
            is SearchUiState.Empty -> ParalifEmptyPlaceholder(
                message = "Tidak ada hasil untuk \"${state.query}\".",
                modifier = Modifier.padding(top = 32.dp),
            )
            is SearchUiState.Error -> Column(
                modifier = Modifier.fillMaxSize().padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Spacer(Modifier.height(32.dp))
                Text(state.message, style = MaterialTheme.typography.bodyMedium)
                Spacer(Modifier.height(12.dp))
                TextButton(onClick = { viewModel.retry() }) { Text("Coba Lagi") }
            }
            is SearchUiState.Results -> SearchResultsList(
                state = state,
                onResultTap = { item ->
                    when (val target = item.navTarget()) {
                        is SearchNavTarget.Tasks -> onNavigateTasks()
                        is SearchNavTarget.Routines -> onNavigateRoutines()
                        is SearchNavTarget.NoteDetail -> noteDetail = target
                    }
                },
            )
        }
    }

    noteDetail?.let { detail ->
        NoteDetailSheet(
            detail = detail,
            onDismiss = { noteDetail = null },
        )
    }
}

@Composable
private fun SearchResultsList(
    state: SearchUiState.Results,
    onResultTap: (SearchResultItem) -> Unit,
) {
    val grouped = state.items.groupBy { it.entityType }
    val order = listOf("project", "task", "activity", "routine", "note")

    LazyColumn(modifier = Modifier.fillMaxSize()) {
        order.forEach { type ->
            val items = grouped[type] ?: return@forEach
            item(key = "header_$type") {
                val label = when (type) {
                    "project" -> "Proyek"
                    "task" -> "Tugas"
                    "activity" -> "Aktivitas"
                    "routine" -> "Rutinitas"
                    "note" -> "Catatan"
                    else -> type
                }
                Text(
                    label,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }
            items(items, key = { "${it.entityType}_${it.id}" }) { item ->
                SearchResultRow(item = item, onClick = { onResultTap(item) })
                HorizontalDivider(modifier = Modifier.padding(start = 16.dp))
            }
        }
        item { Spacer(Modifier.height(16.dp)) }
    }
}

@Composable
private fun SearchResultRow(item: SearchResultItem, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(item.title, style = MaterialTheme.typography.bodyMedium)
            Spacer(Modifier.height(2.dp))
            Text(
                item.subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Spacer(Modifier.width(8.dp))
        Text(
            item.typeLabel(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NoteDetailSheet(
    detail: SearchNavTarget.NoteDetail,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(modifier = Modifier.padding(horizontal = 24.dp, vertical = 16.dp)) {
            Text(detail.title, style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(12.dp))
            if (detail.content.isNotBlank()) {
                Text(
                    detail.content,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Text(
                    "(Tidak ada konten)",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Spacer(Modifier.height(32.dp))
        }
    }
}
