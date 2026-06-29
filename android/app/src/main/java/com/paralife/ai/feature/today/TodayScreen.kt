package com.paralife.ai.feature.today

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.TaskAlt
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.paralife.ai.core.designsystem.TcErrorContainer
import com.paralife.ai.core.designsystem.TcOnErrorContainer
import com.paralife.ai.core.designsystem.component.ParalifCard
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TodayScreen(
    viewModel: TodayViewModel = hiltViewModel(),
    onNavigateSearch: () -> Unit = {},
) {
    val state by viewModel.uiState.collectAsState()
    val isRefreshing = (state as? TodayUiState.Content)?.isRefreshing ?: false

    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(
            title = "Today",
            actions = {
                IconButton(onClick = onNavigateSearch) {
                    Icon(Icons.Outlined.Search, contentDescription = "Cari")
                }
            },
        )
        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = viewModel::refresh,
            modifier = Modifier.fillMaxSize(),
        ) {
            when (val value = state) {
                TodayUiState.Loading -> LoadingState()
                is TodayUiState.Error -> ErrorState(message = value.message, onRefresh = viewModel::refresh)
                is TodayUiState.Content -> TodayContent(
                    today = value.today,
                    isRefreshing = value.isRefreshing,
                    onRefresh = viewModel::refresh,
                )
            }
        }
    }
}

@Composable
private fun LoadingState() {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

@Composable
private fun ErrorState(message: String, onRefresh: () -> Unit) {
    Column(modifier = Modifier.fillMaxSize().padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(modifier = Modifier.height(48.dp))
        ParalifEmptyPlaceholder(message = message)
        IconButton(onClick = onRefresh) {
            Icon(Icons.Outlined.Refresh, contentDescription = "Muat ulang")
        }
    }
}

@Composable
private fun TodayContent(today: TodayUiModel, isRefreshing: Boolean, onRefresh: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Header(today = today, isRefreshing = isRefreshing, onRefresh = onRefresh)

        if (today.isEmpty) {
            ParalifEmptyPlaceholder(
                message = "Tidak ada jadwal atau rutinitas aktif untuk hari ini.",
                modifier = Modifier.padding(top = 12.dp),
            )
        } else {
            SummaryCards(today)
            if (today.isOverloaded) OverloadedCard(today)
            ItemSection("Jadwal Hari Ini", today.scheduledItems)
            ItemSection("Tunggakan", today.overdueItems, isOverdue = true)
            ItemSection("Agenda Mendatang", today.upcomingTimeboxes)
            RoutineSection(today)
        }
        Spacer(modifier = Modifier.height(12.dp))
    }
}

@Composable
private fun Header(today: TodayUiModel, isRefreshing: Boolean, onRefresh: () -> Unit) {
    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(modifier = Modifier.weight(1f)) {
            Text("Halo, Rian", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(today.dateLabel, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }
        IconButton(onClick = onRefresh, enabled = !isRefreshing) {
            Icon(Icons.Outlined.Refresh, contentDescription = "Muat ulang", modifier = Modifier.alpha(if (isRefreshing) 0.4f else 1f))
        }
    }
}

@Composable
private fun SummaryCards(today: TodayUiModel) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
        ParalifCard(modifier = Modifier.weight(1f)) {
            Text("Beban Kerja", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text("${today.workloadPercent}%", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            LinearProgressIndicator(
                progress = { today.workloadPercent / 100f },
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            )
        }
        ParalifCard(modifier = Modifier.weight(1f)) {
            Text("Tunggakan", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.error)
            Text("${today.overdueItems.size}", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Text("item", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun OverloadedCard(today: TodayUiModel) {
    ParalifCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(Icons.Outlined.Warning, contentDescription = null, tint = MaterialTheme.colorScheme.error)
            Column {
                Text("Butuh atensi", fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.error)
                Text(
                    "${today.scheduledItems.size} jadwal, ${today.overdueItems.size} tunggakan, beban ${today.workloadPercent}%.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun ItemSection(title: String, items: List<TodayItem>, isOverdue: Boolean = false) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        if (items.isEmpty()) {
            Text("Kosong", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            items.forEach { item -> TodayItemRow(item = item, isOverdue = isOverdue) }
        }
    }
}

@Composable
private fun TodayItemRow(item: TodayItem, isOverdue: Boolean) {
    ParalifCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            val tint = if (isOverdue) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
            Box(
                modifier = Modifier.size(44.dp).background(if (isOverdue) TcErrorContainer else MaterialTheme.colorScheme.secondaryContainer, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(if (item.type == "activity") Icons.Outlined.Event else Icons.Outlined.TaskAlt, contentDescription = null, tint = if (isOverdue) TcOnErrorContainer else tint)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(item.title, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.SemiBold)
                Text(
                    listOf(item.timeLabel, item.subtitle).filter { it.isNotBlank() }.joinToString(" - "),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun RoutineSection(today: TodayUiModel) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Rutinitas Harian", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Text("${today.completedRoutineCount}/${today.routines.size} selesai", style = MaterialTheme.typography.labelMedium)
        }
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            today.routines.forEach { routine ->
                RoutineChip(routine)
            }
        }
    }
}

@Composable
private fun RoutineChip(routine: TodayRoutine) {
    Column(
        modifier = Modifier
            .size(width = 96.dp, height = 96.dp)
            .background(MaterialTheme.colorScheme.surfaceContainerLowest, MaterialTheme.shapes.medium)
            .padding(10.dp)
            .alpha(if (routine.isDone) 1f else 0.62f),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = if (routine.isDone) MaterialTheme.colorScheme.primary else Color.Gray)
        Text(routine.title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelMedium)
        if (routine.timeWindow.isNotBlank()) {
            Text(routine.timeWindow, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall)
        }
    }
}
