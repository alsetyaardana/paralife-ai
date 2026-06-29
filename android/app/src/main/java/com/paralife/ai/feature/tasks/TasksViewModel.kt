package com.paralife.ai.feature.tasks

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

sealed interface TasksUiState {
    data object Loading : TasksUiState
    data class Content(
        val data: TasksData,
        val moduleFilter: String = "workspace",
        val statusFilter: String = "active",
        val selectedProjectId: Int? = null,
        val taskForm: TaskForm? = null,
        val activityForm: ActivityForm? = null,
        val deleteCandidate: TaskUi? = null,
        val message: String? = null,
        val saving: Boolean = false,
        val isRefreshing: Boolean = false,
    ) : TasksUiState
    data class Error(val message: String) : TasksUiState
}

@HiltViewModel
class TasksViewModel @Inject constructor(
    private val repository: TasksRepository,
) : ViewModel() {
    private val _uiState = MutableStateFlow<TasksUiState>(TasksUiState.Loading)
    val uiState: StateFlow<TasksUiState> = _uiState.asStateFlow()

    init { refresh() }

    fun refresh() {
        val current = _uiState.value as? TasksUiState.Content
        if (current != null) {
            _uiState.value = current.copy(isRefreshing = true, message = null)
        }
        viewModelScope.launch {
            repository.load()
                .onSuccess { data ->
                    val c = _uiState.value as? TasksUiState.Content
                    _uiState.value = TasksUiState.Content(
                        data = data,
                        moduleFilter = c?.moduleFilter ?: "workspace",
                        statusFilter = c?.statusFilter ?: "active",
                        selectedProjectId = c?.selectedProjectId,
                    )
                }
                .onFailure {
                    val c = _uiState.value as? TasksUiState.Content
                    if (c != null) {
                        _uiState.value = c.copy(isRefreshing = false, message = "Tidak dapat memuat tasks. Periksa koneksi lalu coba lagi.")
                    } else {
                        _uiState.value = TasksUiState.Error("Tidak dapat memuat tasks. Periksa koneksi lalu coba lagi.")
                    }
                }
        }
    }

    fun setModuleFilter(module: String) = update { it.copy(moduleFilter = module, selectedProjectId = null, message = null) }
    fun setStatusFilter(status: String) = update { it.copy(statusFilter = status, selectedProjectId = null, message = null) }
    fun openProject(projectId: Int) = update { it.copy(selectedProjectId = projectId, message = null) }
    fun closeProject() = update { it.copy(selectedProjectId = null, message = null) }
    fun openNewTask(projectId: Int) = update { it.copy(taskForm = TaskForm(projectId = projectId), message = null) }
    fun openEditTask(task: TaskUi) = update { it.copy(taskForm = task.toForm(), message = null) }
    fun openNewActivity() = update { it.copy(activityForm = ActivityForm(categoryId = it.data.defaultActivityCategoryId), message = null) }
    fun openEditActivity(activity: ActivityUi) = update { it.copy(activityForm = activity.toForm(), message = null) }
    fun dismissForms() = update { it.copy(taskForm = null, activityForm = null, deleteCandidate = null, message = null) }
    fun confirmDelete(task: TaskUi) = update { it.copy(deleteCandidate = task, message = null) }

    fun saveTask(form: TaskForm) = mutate { repository.saveTask(form) }
    fun saveActivity(form: ActivityForm) = mutate { repository.saveActivity(form) }
    fun updateTaskStatus(task: TaskUi, status: String) = mutate { repository.updateTaskStatus(task, status) }
    fun deleteTask(task: TaskUi) = mutate { repository.deleteTask(task.id) }

    private fun mutate(block: suspend () -> Result<Unit>) {
        val current = _uiState.value as? TasksUiState.Content ?: return
        _uiState.value = current.copy(saving = true, message = null)
        viewModelScope.launch {
            block()
                .onSuccess {
                    repository.load().onSuccess { data ->
                        _uiState.value = current.copy(data = data, taskForm = null, activityForm = null, deleteCandidate = null, saving = false, message = "Tersimpan.")
                    }
                }
                .onFailure { error ->
                    val message = when (error) {
                        is ValidationException -> error.message ?: "Input tidak valid."
                        is TasksLoadException -> if (error.statusCode == 401) "Sesi berakhir. Masuk kembali." else "Gagal menyimpan. Periksa input."
                        else -> "Gagal menyimpan. Periksa koneksi."
                    }
                    _uiState.value = current.copy(saving = false, message = message)
                }
        }
    }

    private fun update(block: (TasksUiState.Content) -> TasksUiState.Content) {
        val current = _uiState.value as? TasksUiState.Content ?: return
        _uiState.value = block(current)
    }
}
