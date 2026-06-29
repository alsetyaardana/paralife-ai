package com.paralife.ai.feature.planner

import com.paralife.ai.core.network.ParalifApiService
import com.paralife.ai.core.network.TimeboxPatchRequest
import com.paralife.ai.feature.tasks.ActivityUi
import com.paralife.ai.feature.tasks.TaskUi
import com.paralife.ai.feature.tasks.toUi
import javax.inject.Inject

class PlannerRepository @Inject constructor(
    private val api: ParalifApiService,
) {
    suspend fun loadTimeboxes(date: String): Result<List<TimeboxItem>> = runCatching {
        api.timeboxes(date).bodyOrThrow().items.orEmpty().map { it.toTimeboxItem() }
    }

    suspend fun loadPickables(): Result<PickablesData> = runCatching {
        val tasks = api.workspaceTasks().bodyOrThrow().tasks.orEmpty()
            .mapIndexed { i, dto -> dto.toUi(i) }
        val activities = api.workspaceActivities().bodyOrThrow().activities.orEmpty()
            .mapIndexed { i, dto -> dto.toUi(i) }
        PickablesData(tasks = tasks, activities = activities)
    }

    suspend fun patchTimebox(form: TimeboxForm): Result<Unit> = runCatching {
        validate(form)
        api.patchTimebox(
            entityType = form.entityType,
            itemId = form.id,
            request = TimeboxPatchRequest(
                timebox_date = form.date.blankToNull(),
                timebox_start = form.startTime.blankToNull(),
                timebox_end = form.endTime.blankToNull(),
            ),
        ).bodyOrThrow()
    }

    suspend fun deleteTimebox(entityType: String, itemId: Int): Result<Unit> = runCatching {
        api.patchTimebox(
            entityType = entityType,
            itemId = itemId,
            request = TimeboxPatchRequest(
                timebox_date = null,
                timebox_start = null,
                timebox_end = null,
            ),
        ).bodyOrThrow()
    }

    private fun validate(form: TimeboxForm) {
        if (form.date.isBlank()) throw ValidationException("Tanggal wajib diisi.")
        if (form.startTime.isNotBlank() && form.endTime.isNotBlank() && form.endTime <= form.startTime) {
            throw ValidationException("Jam selesai harus setelah jam mulai.")
        }
    }
}

data class PickablesData(
    val tasks: List<TaskUi>,
    val activities: List<ActivityUi>,
)

class PlannerLoadException(val statusCode: Int) : Exception()
class ValidationException(message: String) : Exception(message)

private fun String.blankToNull(): String? = trim().takeIf { it.isNotBlank() }

private fun <T> retrofit2.Response<T>.bodyOrThrow(): T {
    if (!isSuccessful) throw PlannerLoadException(code())
    return body() ?: throw PlannerLoadException(code())
}
