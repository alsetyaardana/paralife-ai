package com.paralife.ai.feature.routines

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.paralife.ai.core.designsystem.component.ParalifTopBar

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RoutinesScreen(onBack: () -> Unit, viewModel: RoutinesViewModel = hiltViewModel()) {
    val uiState by viewModel.uiState.collectAsState()
    val sheet by viewModel.sheet.collectAsState()

    Scaffold(
        topBar = {
            ParalifTopBar(
                title = "Rutinitas",
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Kembali")
                    }
                },
                actions = {
                    if (uiState is RoutinesUiState.Content) {
                        IconButton(onClick = { viewModel.refresh() }) {
                            Icon(Icons.Default.Refresh, contentDescription = "Muat ulang")
                        }
                    }
                },
            )
        }
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            when (val state = uiState) {
                is RoutinesUiState.Loading -> {
                    CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
                }
                is RoutinesUiState.Error -> {
                    ErrorState(message = state.message, onRetry = { viewModel.load() })
                }
                is RoutinesUiState.Content -> {
                    PullToRefreshBox(
                        isRefreshing = state.isRefreshing,
                        onRefresh = viewModel::refresh,
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        RoutinesList(
                            areas = state.areas,
                            routines = state.routines,
                            onRoutineClick = { viewModel.openDetail(it) },
                            onLongPressComplete = { viewModel.completeRoutineQuick(it) },
                            onLongPressUncomplete = { viewModel.uncompleteRoutineQuick(it) },
                        )
                    }
                }
            }
        }
    }

    if (sheet is RoutineSheet.Detail) {
        val detail = sheet as RoutineSheet.Detail
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { viewModel.dismissSheet() },
            sheetState = sheetState,
        ) {
            RoutineDetailSheet(
                detail = detail,
                onComplete = { viewModel.completeRoutine(detail.routine.id) },
                onUncomplete = { viewModel.uncompleteRoutine(detail.routine.id) },
            )
        }
    }
}

@Composable
private fun RoutinesList(
    areas: List<AreaUiItem>,
    routines: List<RoutineUiItem>,
    onRoutineClick: (RoutineUiItem) -> Unit,
    onLongPressComplete: (RoutineUiItem) -> Unit,
    onLongPressUncomplete: (RoutineUiItem) -> Unit,
) {
    val routinesByArea = routines.groupBy { it.areaId }
    val unassigned = routinesByArea[null] ?: emptyList()

    if (areas.isEmpty() && routines.isEmpty()) {
        EmptyState()
        return
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 24.dp),
    ) {
        areas.forEach { area ->
            val areaRoutines = routinesByArea[area.id] ?: emptyList()
            item(key = "area-${area.id}") {
                AreaSectionHeader(area = area, routineCount = areaRoutines.size)
            }
            if (areaRoutines.isEmpty()) {
                item(key = "area-${area.id}-empty") {
                    Text(
                        text = "Belum ada rutinitas di area ini.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp),
                    )
                }
            } else {
                items(areaRoutines, key = { "routine-${it.id}" }) { routine ->
                    RoutineRow(
                        routine = routine,
                        onClick = { onRoutineClick(routine) },
                        onLongPressComplete = { onLongPressComplete(routine) },
                        onLongPressUncomplete = { onLongPressUncomplete(routine) },
                    )
                }
            }
        }

        if (unassigned.isNotEmpty()) {
            item(key = "area-unassigned") {
                Text(
                    text = "Lainnya",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 24.dp, vertical = 12.dp),
                )
                HorizontalDivider(modifier = Modifier.padding(horizontal = 24.dp))
            }
            items(unassigned, key = { "routine-${it.id}" }) { routine ->
                RoutineRow(
                    routine = routine,
                    onClick = { onRoutineClick(routine) },
                    onLongPressComplete = { onLongPressComplete(routine) },
                    onLongPressUncomplete = { onLongPressUncomplete(routine) },
                )
            }
        }
    }
}

@Composable
private fun AreaSectionHeader(area: AreaUiItem, routineCount: Int) {
    val areaColor = runCatching { Color(android.graphics.Color.parseColor(area.color)) }
        .getOrDefault(MaterialTheme.colorScheme.primary)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(10.dp)
                .clip(CircleShape)
                .background(areaColor)
        )
        Text(
            text = area.name,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f),
        )
        Text(
            text = "$routineCount rutinitas",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    HorizontalDivider(modifier = Modifier.padding(horizontal = 24.dp))
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun RoutineRow(
    routine: RoutineUiItem,
    onClick: () -> Unit,
    onLongPressComplete: () -> Unit,
    onLongPressUncomplete: () -> Unit,
) {
    var showMenu by remember { mutableStateOf(false) }
    Box(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .combinedClickable(
                    onClick = onClick,
                    onLongClick = { showMenu = true },
                )
                .padding(horizontal = 24.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                imageVector = if (routine.isDoneToday) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked,
                contentDescription = if (routine.isDoneToday) "Selesai" else "Belum selesai",
                tint = if (routine.isDoneToday) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(22.dp),
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = routine.title,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Medium,
                )
                Text(
                    text = routine.cadenceLabel + if (routine.estimateMinutes > 0) " · ${routine.estimateMinutes} menit" else "",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        DropdownMenu(
            expanded = showMenu,
            onDismissRequest = { showMenu = false },
        ) {
            if (!routine.isDoneToday) {
                DropdownMenuItem(
                    text = { Text("Tandai Selesai") },
                    leadingIcon = { Icon(Icons.Default.CheckCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                    onClick = { showMenu = false; onLongPressComplete() },
                )
            } else {
                DropdownMenuItem(
                    text = { Text("Batalkan Selesai") },
                    leadingIcon = { Icon(Icons.Default.RadioButtonUnchecked, contentDescription = null) },
                    onClick = { showMenu = false; onLongPressUncomplete() },
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RoutineDetailSheet(
    detail: RoutineSheet.Detail,
    onComplete: () -> Unit,
    onUncomplete: () -> Unit,
) {
    val routine = detail.routine
    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(start = 24.dp, end = 24.dp, top = 8.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        item {
            Text(
                text = routine.title,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.SemiBold,
            )
            Spacer(Modifier.height(4.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MetaChip(routine.cadenceLabel)
                if (routine.timeWindow.isNotBlank()) MetaChip(routine.timeWindow)
                if (routine.estimateMinutes > 0) MetaChip("${routine.estimateMinutes} mnt")
            }
        }

        if (routine.description.isNotBlank()) {
            item {
                Spacer(Modifier.height(12.dp))
                Text(
                    text = routine.description,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (routine.checklist.isNotEmpty()) {
            item {
                Spacer(Modifier.height(16.dp))
                Text(
                    text = "Checklist",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(6.dp))
            }
            items(routine.checklist, key = { "cl-$it" }) { line ->
                Row(
                    modifier = Modifier.padding(vertical = 3.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.Top,
                ) {
                    Text("•", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
                    Text(
                        text = line.removePrefix("- [ ]").removePrefix("- [x]").removePrefix("- ").trim(),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }

        item {
            Spacer(Modifier.height(20.dp))
            HorizontalDivider()
            Spacer(Modifier.height(16.dp))

            if (detail.isSaving) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    Text("Menyimpan...", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else if (routine.isDoneToday) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Icon(
                        Icons.Default.CheckCircle,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(22.dp),
                    )
                    Text(
                        "Selesai hari ini",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Medium,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedButton(onClick = onUncomplete) { Text("Batal") }
                }
            } else {
                Button(
                    onClick = onComplete,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Tandai Selesai Hari Ini")
                }
            }
        }

        item {
            Spacer(Modifier.height(20.dp))
            HorizontalDivider()
            Spacer(Modifier.height(12.dp))
            Text(
                text = "Riwayat",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(8.dp))
        }

        if (detail.isLoadingLogs) {
            item {
                CircularProgressIndicator(modifier = Modifier.size(18.dp).padding(4.dp), strokeWidth = 2.dp)
            }
        } else if (detail.logs.isEmpty()) {
            item {
                Text(
                    text = "Belum ada riwayat check-in.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            items(detail.logs.take(14), key = { "log-${it.id}-${it.doneDate}" }) { log ->
                Row(
                    modifier = Modifier.padding(vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        Icons.Default.CheckCircle,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(log.doneDate, style = MaterialTheme.typography.bodySmall)
                    if (log.notes.isNotBlank()) {
                        Text(
                            "· ${log.notes}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MetaChip(text: String) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(4.dp))
            .background(MaterialTheme.colorScheme.surfaceContainerHighest)
            .padding(horizontal = 8.dp, vertical = 3.dp)
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall)
    }
}

@Composable
private fun EmptyState() {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Belum ada rutinitas.", style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
            Text(
                "Tambahkan area dan rutinitas melalui web dashboard.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun ErrorState(message: String, onRetry: () -> Unit) {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                "Tidak dapat memuat Rutinitas. Periksa koneksi lalu coba lagi.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Button(onClick = onRetry) { Text("Coba lagi") }
        }
    }
}
