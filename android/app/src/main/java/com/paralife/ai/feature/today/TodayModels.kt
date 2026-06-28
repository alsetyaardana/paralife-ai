package com.paralife.ai.feature.today

import com.paralife.ai.core.network.CommandDayItemDto
import com.paralife.ai.core.network.CommandDayResponse
import com.paralife.ai.core.network.RoutineDto
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

data class TodayUiModel(
    val dateLabel: String,
    val scheduledItems: List<TodayItem>,
    val overdueItems: List<TodayItem>,
    val upcomingTimeboxes: List<TodayItem>,
    val routines: List<TodayRoutine>,
    val completedRoutineCount: Int,
    val workloadPercent: Int,
) {
    val isEmpty: Boolean = scheduledItems.isEmpty() && overdueItems.isEmpty() && routines.isEmpty()
    val isOverloaded: Boolean = overdueItems.isNotEmpty() || workloadPercent >= 85 || scheduledItems.size >= 8
}

data class TodayItem(
    val id: Int,
    val type: String,
    val title: String,
    val subtitle: String,
    val timeLabel: String,
    val status: String,
    val estimateMinutes: Int,
)

data class TodayRoutine(
    val id: Int,
    val title: String,
    val timeWindow: String,
    val isDone: Boolean,
)

fun CommandDayResponse.toTodayUiModel(): TodayUiModel {
    val commandDate = date.orEmpty()
    val doneRoutineIds = routine_logs.orEmpty().mapNotNull { it.routine_id }.toSet()
    val scheduled = timeboxes.orEmpty().mapIndexed { index, item -> item.toTodayItem(index) }
    val overdue = overdue.orEmpty().mapIndexed { index, item -> item.toTodayItem(index) }
    val routineModels = routines.orEmpty().mapNotNull { it.toTodayRoutine(doneRoutineIds, commandDate) }
    val estimatedMinutes = scheduled.sumOf { it.estimateMinutes }
    val workloadPercent = ((estimatedMinutes / 480f) * 100).toInt().coerceIn(0, 100)

    return TodayUiModel(
        dateLabel = formatDateLabel(commandDate.ifBlank { today.orEmpty() }),
        scheduledItems = scheduled,
        overdueItems = overdue,
        upcomingTimeboxes = scheduled.filter { it.timeLabel.isNotBlank() }.take(4),
        routines = routineModels,
        completedRoutineCount = routineModels.count { it.isDone },
        workloadPercent = workloadPercent,
    )
}

private fun CommandDayItemDto.toTodayItem(index: Int): TodayItem {
    val safeTitle = title?.takeIf { it.isNotBlank() } ?: "Tanpa judul"
    val estimate = estimate_minutes?.takeIf { it > 0 }?.let { "$it menit" }
    val project = project_name?.takeIf { it.isNotBlank() }
    val moduleLabel = module?.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString() }
    val subtitle = listOfNotNull(estimate, project, moduleLabel).joinToString(" - ").ifBlank { status.orEmpty() }
    return TodayItem(
        id = id ?: -index - 1,
        type = entity_type.orEmpty().ifBlank { "item" },
        title = safeTitle,
        subtitle = subtitle.ifBlank { "Belum ada detail" },
        timeLabel = formatTimeRange(timebox_start, timebox_end),
        status = status.orEmpty(),
        estimateMinutes = estimate_minutes ?: 0,
    )
}

private fun RoutineDto.toTodayRoutine(doneRoutineIds: Set<Int>, commandDate: String): TodayRoutine? {
    val routineId = id ?: return null
    val safeTitle = title?.takeIf { it.isNotBlank() } ?: "Rutinitas"
    return TodayRoutine(
        id = routineId,
        title = safeTitle,
        timeWindow = time_window.orEmpty(),
        isDone = doneRoutineIds.contains(routineId) || last_done_date == commandDate,
    )
}

private fun formatTimeRange(start: String?, end: String?): String {
    val safeStart = start.orEmpty()
    val safeEnd = end.orEmpty()
    return when {
        safeStart.isNotBlank() && safeEnd.isNotBlank() -> "$safeStart-$safeEnd"
        safeStart.isNotBlank() -> safeStart
        else -> ""
    }
}

private fun formatDateLabel(value: String): String {
    return runCatching {
        LocalDate.parse(value).format(DateTimeFormatter.ofPattern("EEEE, d MMM yyyy", Locale("id", "ID")))
    }.getOrElse { value.ifBlank { "Hari ini" } }
}
