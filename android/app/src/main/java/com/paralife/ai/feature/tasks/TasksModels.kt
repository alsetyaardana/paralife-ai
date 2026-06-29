package com.paralife.ai.feature.tasks

import com.paralife.ai.core.network.ActivityDto
import com.paralife.ai.core.network.ActivityRequest
import com.paralife.ai.core.network.ProjectDto
import com.paralife.ai.core.network.TaskDto
import com.paralife.ai.core.network.TaskRequest
import java.time.LocalDate

data class ProjectUi(
    val id: Int,
    val module: String,
    val title: String,
    val status: String,
    val deadline: String,
    val progress: Int,
    val activeTasks: List<TaskUi>,
    val completedTasks: List<TaskUi>,
    val overdueTasks: List<TaskUi>,
)

data class TaskUi(
    val id: Int,
    val projectId: Int,
    val title: String,
    val notes: String,
    val quadrant: String,
    val status: String,
    val progress: Int,
    val deadline: String,
    val timeboxDate: String,
    val timeboxStart: String,
    val timeboxEnd: String,
    val estimateMinutes: Int,
    val projectName: String,
) {
    val isDone: Boolean = status == "done"
    val isOverdue: Boolean = deadline.isNotBlank() && runCatching { LocalDate.parse(deadline).isBefore(LocalDate.now()) }.getOrDefault(false) && !isDone
}

data class ActivityUi(
    val id: Int,
    val module: String,
    val categoryId: Int?,
    val title: String,
    val notes: String,
    val outcome: String,
    val quadrant: String,
    val status: String,
    val deadline: String,
    val timeboxDate: String,
    val timeboxStart: String,
    val timeboxEnd: String,
    val estimateMinutes: Int,
)

data class TaskForm(
    val id: Int? = null,
    val projectId: Int,
    val title: String = "",
    val notes: String = "",
    val quadrant: String = "Q2",
    val status: String = "todo",
    val progress: String = "0",
    val deadline: String = "",
    val timeboxDate: String = "",
    val timeboxStart: String = "",
    val timeboxEnd: String = "",
    val estimateMinutes: String = "0",
)

data class ActivityForm(
    val id: Int? = null,
    val categoryId: Int? = null,
    val title: String = "",
    val notes: String = "",
    val outcome: String = "",
    val quadrant: String = "Q2",
    val status: String = "todo",
    val deadline: String = "",
    val timeboxDate: String = "",
    val timeboxStart: String = "",
    val timeboxEnd: String = "",
    val estimateMinutes: String = "0",
)

fun ProjectDto.toUi(): ProjectUi {
    val taskModels = tasks.orEmpty().mapIndexed { index, task -> task.toUi(index, name.orEmpty()) }
    val active = taskModels.filter { !it.isDone && !it.isOverdue }
    val done = taskModels.filter { it.isDone }
    val overdue = taskModels.filter { it.isOverdue }
    val progressValue = if (taskModels.isEmpty()) 0 else taskModels.sumOf { it.progress } / taskModels.size
    return ProjectUi(
        id = id ?: -1,
        module = module.orEmpty().ifBlank { "workspace" },
        title = name.orEmpty().ifBlank { "Tanpa judul" },
        status = status.orEmpty().ifBlank { "active" },
        deadline = deadline.orEmpty(),
        progress = progressValue.coerceIn(0, 100),
        activeTasks = active,
        completedTasks = done,
        overdueTasks = overdue,
    )
}

fun TaskDto.toUi(index: Int = 0, fallbackProjectName: String = "") = TaskUi(
    id = id ?: -index - 1,
    projectId = project_id ?: -1,
    title = title.orEmpty().ifBlank { "Tanpa judul" },
    notes = notes.orEmpty(),
    quadrant = quadrant.orEmpty().ifBlank { "Q2" },
    status = status.orEmpty().ifBlank { "todo" },
    progress = (progress ?: 0).coerceIn(0, 100),
    deadline = deadline.orEmpty(),
    timeboxDate = timebox_date.orEmpty(),
    timeboxStart = timebox_start.orEmpty(),
    timeboxEnd = timebox_end.orEmpty(),
    estimateMinutes = estimate_minutes ?: 0,
    projectName = project_name.orEmpty().ifBlank { fallbackProjectName },
)

fun ActivityDto.toUi(index: Int = 0) = ActivityUi(
    id = id ?: -index - 1,
    module = module.orEmpty().ifBlank { "workspace" },
    categoryId = category_id,
    title = title.orEmpty().ifBlank { "Tanpa judul" },
    notes = notes.orEmpty(),
    outcome = outcome.orEmpty(),
    quadrant = quadrant.orEmpty().ifBlank { "Q2" },
    status = status.orEmpty().ifBlank { "todo" },
    deadline = deadline.orEmpty(),
    timeboxDate = timebox_date.orEmpty(),
    timeboxStart = timebox_start.orEmpty(),
    timeboxEnd = timebox_end.orEmpty(),
    estimateMinutes = estimate_minutes ?: 0,
)

fun TaskUi.toForm() = TaskForm(id, projectId, title, notes, quadrant, status, progress.toString(), deadline, timeboxDate, timeboxStart, timeboxEnd, estimateMinutes.toString())
fun ActivityUi.toForm() = ActivityForm(id, categoryId, title, notes, outcome, quadrant, status, deadline, timeboxDate, timeboxStart, timeboxEnd, estimateMinutes.toString())

fun TaskForm.toRequest() = TaskRequest(
    project_id = projectId,
    title = title.trim(),
    notes = notes,
    quadrant = quadrant,
    status = status,
    progress = progress.toIntOrNull()?.coerceIn(0, 100) ?: 0,
    deadline = deadline.blankToNull(),
    timebox_date = timeboxDate.blankToNull(),
    timebox_start = timeboxStart.blankToNull(),
    timebox_end = timeboxEnd.blankToNull(),
    estimate_minutes = estimateMinutes.toIntOrNull()?.coerceAtLeast(0) ?: 0,
)

fun ActivityForm.toRequest() = ActivityRequest(
    category_id = categoryId,
    title = title.trim(),
    notes = notes,
    outcome = outcome,
    quadrant = quadrant,
    status = status,
    deadline = deadline.blankToNull(),
    timebox_date = timeboxDate.blankToNull(),
    timebox_start = timeboxStart.blankToNull(),
    timebox_end = timeboxEnd.blankToNull(),
    estimate_minutes = estimateMinutes.toIntOrNull()?.coerceAtLeast(0) ?: 0,
)

private fun String.blankToNull(): String? = trim().takeIf { it.isNotBlank() }
