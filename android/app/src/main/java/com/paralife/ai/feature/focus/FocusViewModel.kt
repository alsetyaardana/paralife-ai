package com.paralife.ai.feature.focus

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.paralife.ai.core.network.FocusSessionRequest
import com.paralife.ai.core.network.ParalifApiService
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import javax.inject.Inject

private val ISO_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss")

@HiltViewModel
class FocusViewModel @Inject constructor(
    private val repository: FocusRepository,
    private val api: ParalifApiService,
) : ViewModel() {

    private val _state = MutableStateFlow<FocusUiState>(FocusUiState.Idle(isLoadingHistory = true))
    val state: StateFlow<FocusUiState> = _state

    private val _sheet = MutableStateFlow<FocusPickerSheet>(FocusPickerSheet.None)
    val sheet: StateFlow<FocusPickerSheet> = _sheet

    private var timerJob: Job? = null
    private var elapsedSeconds = 0L
    private var startedAt: ZonedDateTime? = null

    // Prevent double-save if state updates race with UI events
    private var hasSaved = false

    init {
        loadHistory()
    }

    fun loadHistory() {
        viewModelScope.launch {
            _state.value = FocusUiState.Idle(isLoadingHistory = true)
            try {
                val history = repository.loadSessions()
                _state.value = FocusUiState.Idle(history = history, isLoadingHistory = false)
            } catch (e: Exception) {
                _state.value = FocusUiState.Error(e.message ?: "Gagal memuat riwayat")
            }
        }
    }

    fun openPicker() {
        _sheet.value = FocusPickerSheet.Open(
            tasks = emptyList(),
            activities = emptyList(),
            isLoading = true,
        )
        viewModelScope.launch {
            try {
                val tasksResp = api.workspaceTasks()
                val activitiesResp = api.workspaceActivities()
                val tasks = (tasksResp.body()?.tasks ?: emptyList())
                    .filter { it.status !in listOf("done", "archived") }
                    .map { FocusPickItem(it.id ?: 0, "task", it.title ?: "", it.project_name ?: "") }
                val activities = (activitiesResp.body()?.activities ?: emptyList())
                    .filter { it.status !in listOf("done", "archived") }
                    .map { FocusPickItem(it.id ?: 0, "activity", it.title ?: "", it.module ?: "") }
                _sheet.value = FocusPickerSheet.Open(tasks, activities, isLoading = false)
            } catch (e: Exception) {
                _sheet.value = FocusPickerSheet.None
            }
        }
    }

    fun dismissPicker() {
        _sheet.value = FocusPickerSheet.None
    }

    fun startSession(entityType: String?, entityId: Int?, title: String) {
        _sheet.value = FocusPickerSheet.None
        hasSaved = false
        elapsedSeconds = 0L
        startedAt = ZonedDateTime.now(ZoneId.of("UTC"))
        _state.value = FocusUiState.Running(
            entityType = entityType,
            entityId = entityId,
            entityTitle = title,
            elapsedSeconds = 0L,
            isPaused = false,
        )
        startTicker()
    }

    fun pause() {
        val current = _state.value as? FocusUiState.Running ?: return
        timerJob?.cancel()
        _state.value = current.copy(isPaused = true)
    }

    fun resume() {
        val current = _state.value as? FocusUiState.Running ?: return
        _state.value = current.copy(isPaused = false)
        startTicker()
    }

    fun finish() {
        if (hasSaved) return
        hasSaved = true
        timerJob?.cancel()
        val current = _state.value as? FocusUiState.Running ?: return
        val ended = ZonedDateTime.now(ZoneId.of("UTC"))
        val started = startedAt ?: ended.minusSeconds(elapsedSeconds)
        _state.value = FocusUiState.Saving
        viewModelScope.launch {
            try {
                val session = repository.saveSession(
                    FocusSessionRequest(
                        entity_type = current.entityType,
                        entity_id = current.entityId,
                        started_at = started.format(ISO_FMT),
                        ended_at = ended.format(ISO_FMT),
                        duration_seconds = elapsedSeconds.toInt(),
                        note = "",
                    )
                )
                val history = try { repository.loadSessions() } catch (e: Exception) { listOf(session) }
                _state.value = FocusUiState.Done(session = session, history = history)
            } catch (e: Exception) {
                hasSaved = false
                _state.value = current.copy(isPaused = true)
            }
        }
    }

    fun cancel() {
        timerJob?.cancel()
        val history = (_state.value as? FocusUiState.Idle)?.history ?: emptyList()
        _state.value = FocusUiState.Idle(history = history, isLoadingHistory = false)
        loadHistory()
    }

    fun backToIdle() {
        _state.value = FocusUiState.Idle(isLoadingHistory = true)
        loadHistory()
    }

    private fun startTicker() {
        timerJob?.cancel()
        timerJob = viewModelScope.launch {
            while (true) {
                delay(1000L)
                val current = _state.value as? FocusUiState.Running ?: break
                elapsedSeconds++
                _state.value = current.copy(elapsedSeconds = elapsedSeconds)
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        timerJob?.cancel()
    }
}
