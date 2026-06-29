package com.paralife.ai.feature.routines

import com.paralife.ai.core.network.AreaDto
import com.paralife.ai.core.network.RoutineDto
import com.paralife.ai.core.network.RoutineLogDto
import java.time.LocalDate
import java.time.ZoneId

data class AreaUiItem(
    val id: Int,
    val name: String,
    val color: String,
    val purpose: String,
)

data class RoutineUiItem(
    val id: Int,
    val areaId: Int?,
    val title: String,
    val description: String,
    val cadenceLabel: String,
    val timeWindow: String,
    val estimateMinutes: Int,
    val checklist: List<String>,
    val status: String,
    val isDoneToday: Boolean,
    val lastDoneDate: String?,
)

data class RoutineLogUiItem(
    val id: Int,
    val doneDate: String,
    val notes: String,
)

private val DAY_LABELS = mapOf(0 to "Min", 1 to "Sen", 2 to "Sel", 3 to "Rab", 4 to "Kam", 5 to "Jum", 6 to "Sab")

private fun cadenceLabel(cadence: String?, days: String?): String = when (cadence) {
    "daily" -> "Harian"
    "weekday" -> "Sen–Jum"
    "weekly" -> {
        val labels = (days ?: "").split(",").mapNotNull { it.trim().toIntOrNull()?.let { d -> DAY_LABELS[d] } }
        if (labels.isEmpty()) "Mingguan" else "Mingguan (${labels.joinToString(", ")})"
    }
    "custom" -> {
        val labels = (days ?: "").split(",").mapNotNull { it.trim().toIntOrNull()?.let { d -> DAY_LABELS[d] } }
        if (labels.isEmpty()) "Kustom" else labels.joinToString(", ")
    }
    else -> cadence ?: "-"
}

private fun todayWib(): LocalDate = LocalDate.now(ZoneId.of("Asia/Jakarta"))

fun RoutineDto.toUiItem(): RoutineUiItem {
    val today = todayWib().toString()
    val lines = (checklist ?: "").lines().map { it.trim() }.filter { it.isNotBlank() }
    return RoutineUiItem(
        id = id ?: 0,
        areaId = area_id,
        title = title ?: "",
        description = description ?: "",
        cadenceLabel = cadenceLabel(cadence, days),
        timeWindow = time_window ?: "",
        estimateMinutes = estimate_minutes ?: 0,
        checklist = lines,
        status = status ?: "active",
        isDoneToday = last_done_date == today,
        lastDoneDate = last_done_date,
    )
}

fun AreaDto.toUiItem() = AreaUiItem(
    id = id ?: 0,
    name = name ?: "",
    color = color ?: "#48BB78",
    purpose = purpose ?: "",
)

fun RoutineLogDto.toUiItem() = RoutineLogUiItem(
    id = id ?: 0,
    doneDate = done_date ?: "",
    notes = notes ?: "",
)
