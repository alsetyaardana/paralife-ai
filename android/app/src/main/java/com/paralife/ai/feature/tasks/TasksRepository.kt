package com.paralife.ai.feature.tasks

import com.paralife.ai.core.network.ParalifApiService
import javax.inject.Inject

class TasksRepository @Inject constructor(
    private val api: ParalifApiService,
) {
    suspend fun load(): Result<TasksData> = runCatching {
        val bootstrap = api.bootstrap().bodyOrThrow()
        val projects = api.workspaceProjects().bodyOrThrow().projects.orEmpty().map { it.toUi() }
        val tasks = api.workspaceTasks().bodyOrThrow().tasks.orEmpty().mapIndexed { index, item -> item.toUi(index) }
        val activities = api.workspaceActivities().bodyOrThrow().activities.orEmpty().mapIndexed { index, item -> item.toUi(index) }
        val defaultActivityCategoryId = bootstrap.categories.orEmpty().firstOrNull { it.module == "workspace" }?.id
        TasksData(projects = projects, tasks = tasks, activities = activities, defaultActivityCategoryId = defaultActivityCategoryId)
    }

    suspend fun saveTask(form: TaskForm): Result<Unit> = runCatching {
        if (form.title.trim().isBlank()) throw ValidationException("Judul task wajib diisi.")
        val request = form.toRequest()
        if (form.id == null) api.createTask(request).bodyOrThrow() else api.updateTask(form.id, request).bodyOrThrow()
    }

    suspend fun updateTaskStatus(task: TaskUi, status: String): Result<Unit> = saveTask(task.toForm().copy(status = status, progress = if (status == "done") "100" else task.progress.toString()))

    suspend fun deleteTask(taskId: Int): Result<Unit> = runCatching {
        api.deleteTask(taskId).bodyOrThrow()
    }

    suspend fun saveActivity(form: ActivityForm): Result<Unit> = runCatching {
        if (form.title.trim().isBlank()) throw ValidationException("Judul activity wajib diisi.")
        val request = form.toRequest()
        if (form.id == null) api.createActivity(request).bodyOrThrow() else api.updateActivity(form.id, request).bodyOrThrow()
    }
}

data class TasksData(
    val projects: List<ProjectUi>,
    val tasks: List<TaskUi>,
    val activities: List<ActivityUi>,
    val defaultActivityCategoryId: Int?,
)

class TasksLoadException(val statusCode: Int) : Exception()
class ValidationException(message: String) : Exception(message)

private fun <T> retrofit2.Response<T>.bodyOrThrow(): T {
    if (!isSuccessful) throw TasksLoadException(code())
    return body() ?: throw TasksLoadException(code())
}
