package com.paralife.ai.feature.planner

import com.paralife.ai.core.network.CommandDayItemDto

data class TimeboxItem(
    val id: Int,
    val entityType: String,
    val title: String,
    val projectName: String,
    val timeboxDate: String,
    val timeboxStart: String,
    val timeboxEnd: String,
    val status: String,
)

data class PickableItem(
    val id: Int,
    val entityType: String,
    val title: String,
    val subtitle: String,
)

data class TimeboxForm(
    val id: Int,
    val entityType: String,
    val date: String = "",
    val startTime: String = "",
    val endTime: String = "",
    val startTimeError: String = "",
    val endTimeError: String = "",
)

fun CommandDayItemDto.toTimeboxItem() = TimeboxItem(
    id = id ?: -1,
    entityType = entity_type.orEmpty().ifBlank { "task" },
    title = title.orEmpty().ifBlank { "Tanpa judul" },
    projectName = project_name.orEmpty(),
    timeboxDate = timebox_date.orEmpty(),
    timeboxStart = timebox_start.orEmpty(),
    timeboxEnd = timebox_end.orEmpty(),
    status = status.orEmpty().ifBlank { "todo" },
)

fun TimeboxItem.toEditForm(date: String) = TimeboxForm(
    id = id,
    entityType = entityType,
    date = date,
    startTime = timeboxStart,
    endTime = timeboxEnd,
)
