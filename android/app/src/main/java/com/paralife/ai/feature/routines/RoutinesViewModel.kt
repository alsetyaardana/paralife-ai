package com.paralife.ai.feature.routines

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

sealed interface RoutinesUiState {
    object Loading : RoutinesUiState
    data class Content(
        val areas: List<AreaUiItem>,
        val routines: List<RoutineUiItem>,
        val isRefreshing: Boolean = false,
    ) : RoutinesUiState
    data class Error(val message: String) : RoutinesUiState
}

sealed interface RoutineSheet {
    object None : RoutineSheet
    data class Detail(
        val routine: RoutineUiItem,
        val logs: List<RoutineLogUiItem> = emptyList(),
        val isLoadingLogs: Boolean = true,
        val isSaving: Boolean = false,
    ) : RoutineSheet
}

@HiltViewModel
class RoutinesViewModel @Inject constructor(
    private val repository: RoutinesRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow<RoutinesUiState>(RoutinesUiState.Loading)
    val uiState: StateFlow<RoutinesUiState> = _uiState

    private val _sheet = MutableStateFlow<RoutineSheet>(RoutineSheet.None)
    val sheet: StateFlow<RoutineSheet> = _sheet

    init {
        load()
    }

    fun load() {
        viewModelScope.launch {
            _uiState.value = RoutinesUiState.Loading
            runCatching {
                val areas = repository.loadAreas()
                val routines = repository.loadRoutines()
                Pair(areas, routines)
            }.onSuccess { (areas, routines) ->
                _uiState.value = RoutinesUiState.Content(areas = areas, routines = routines)
            }.onFailure { e ->
                _uiState.value = RoutinesUiState.Error(e.message ?: "Gagal memuat data")
            }
        }
    }

    fun refresh() {
        val current = _uiState.value as? RoutinesUiState.Content ?: return
        viewModelScope.launch {
            _uiState.value = current.copy(isRefreshing = true)
            runCatching {
                val areas = repository.loadAreas()
                val routines = repository.loadRoutines()
                Pair(areas, routines)
            }.onSuccess { (areas, routines) ->
                _uiState.value = RoutinesUiState.Content(areas = areas, routines = routines)
            }.onFailure {
                _uiState.value = current.copy(isRefreshing = false)
            }
        }
    }

    fun openDetail(routine: RoutineUiItem) {
        _sheet.value = RoutineSheet.Detail(routine = routine, isLoadingLogs = true)
        viewModelScope.launch {
            runCatching { repository.loadLogs(routine.id) }
                .onSuccess { logs ->
                    val current = _sheet.value as? RoutineSheet.Detail ?: return@onSuccess
                    _sheet.value = current.copy(logs = logs, isLoadingLogs = false)
                }
                .onFailure {
                    val current = _sheet.value as? RoutineSheet.Detail ?: return@onFailure
                    _sheet.value = current.copy(isLoadingLogs = false)
                }
        }
    }

    fun dismissSheet() {
        _sheet.value = RoutineSheet.None
    }

    fun completeRoutine(routineId: Int) {
        val detail = _sheet.value as? RoutineSheet.Detail ?: return
        if (detail.isSaving) return
        val today = LocalDate.now(ZoneId.of("Asia/Jakarta")).toString()
        _sheet.value = detail.copy(isSaving = true)
        viewModelScope.launch {
            runCatching { repository.completeRoutine(routineId, today) }
                .onSuccess { updated ->
                    updateRoutineInState(updated)
                    val updatedLog = RoutineLogUiItem(id = 0, doneDate = today, notes = "")
                    val current = _sheet.value as? RoutineSheet.Detail ?: return@onSuccess
                    val newLogs = if (current.logs.none { it.doneDate == today })
                        listOf(updatedLog) + current.logs else current.logs
                    _sheet.value = current.copy(routine = updated, logs = newLogs, isSaving = false)
                }
                .onFailure {
                    val current = _sheet.value as? RoutineSheet.Detail ?: return@onFailure
                    _sheet.value = current.copy(isSaving = false)
                }
        }
    }

    fun uncompleteRoutine(routineId: Int) {
        val detail = _sheet.value as? RoutineSheet.Detail ?: return
        if (detail.isSaving) return
        val today = LocalDate.now(ZoneId.of("Asia/Jakarta")).toString()
        _sheet.value = detail.copy(isSaving = true)
        viewModelScope.launch {
            runCatching { repository.uncompleteRoutine(routineId, today) }
                .onSuccess { updated ->
                    updateRoutineInState(updated)
                    val current = _sheet.value as? RoutineSheet.Detail ?: return@onSuccess
                    val newLogs = current.logs.filter { it.doneDate != today }
                    _sheet.value = current.copy(routine = updated, logs = newLogs, isSaving = false)
                }
                .onFailure {
                    val current = _sheet.value as? RoutineSheet.Detail ?: return@onFailure
                    _sheet.value = current.copy(isSaving = false)
                }
        }
    }

    fun completeRoutineQuick(routine: RoutineUiItem) {
        val today = LocalDate.now(ZoneId.of("Asia/Jakarta")).toString()
        viewModelScope.launch {
            runCatching { repository.completeRoutine(routine.id, today) }
                .onSuccess { updated -> updateRoutineInState(updated) }
        }
    }

    fun uncompleteRoutineQuick(routine: RoutineUiItem) {
        val today = LocalDate.now(ZoneId.of("Asia/Jakarta")).toString()
        viewModelScope.launch {
            runCatching { repository.uncompleteRoutine(routine.id, today) }
                .onSuccess { updated -> updateRoutineInState(updated) }
        }
    }

    private fun updateRoutineInState(updated: RoutineUiItem) {
        val current = _uiState.value as? RoutinesUiState.Content ?: return
        _uiState.value = current.copy(
            routines = current.routines.map { if (it.id == updated.id) updated else it }
        )
    }
}
