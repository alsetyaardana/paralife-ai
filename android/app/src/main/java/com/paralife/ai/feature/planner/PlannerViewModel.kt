package com.paralife.ai.feature.planner

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

sealed interface PlannerUiState {
    data object Loading : PlannerUiState
    data class Content(
        val items: List<TimeboxItem>,
        val isRefreshing: Boolean = false,
    ) : PlannerUiState
    data class Error(val message: String) : PlannerUiState
}

sealed interface PlannerSheet {
    data object None : PlannerSheet
    data object PickSource : PlannerSheet
    data class PickItem(val entityType: String, val pickables: List<PickableItem>, val isLoading: Boolean = false) : PlannerSheet
    data class EditForm(val form: TimeboxForm, val isSaving: Boolean = false, val error: String = "") : PlannerSheet
    data class ConfirmDelete(val entityType: String, val itemId: Int, val title: String) : PlannerSheet
}

@HiltViewModel
class PlannerViewModel @Inject constructor(
    private val repository: PlannerRepository,
) : ViewModel() {
    private val wib = ZoneId.of("Asia/Jakarta")

    private val _selectedDate = MutableStateFlow(LocalDate.now(wib))
    val selectedDate: StateFlow<LocalDate> = _selectedDate.asStateFlow()

    private val _uiState = MutableStateFlow<PlannerUiState>(PlannerUiState.Loading)
    val uiState: StateFlow<PlannerUiState> = _uiState.asStateFlow()

    private val _sheet = MutableStateFlow<PlannerSheet>(PlannerSheet.None)
    val sheet: StateFlow<PlannerSheet> = _sheet.asStateFlow()

    init { loadTimeboxes() }

    fun selectDate(date: LocalDate) {
        _selectedDate.value = date
        loadTimeboxes()
    }

    fun prevDay() = selectDate(_selectedDate.value.minusDays(1))
    fun nextDay() = selectDate(_selectedDate.value.plusDays(1))

    fun refresh() {
        val current = _uiState.value
        if (current is PlannerUiState.Content) {
            _uiState.value = current.copy(isRefreshing = true)
        } else {
            _uiState.value = PlannerUiState.Loading
        }
        loadTimeboxes()
    }

    private fun loadTimeboxes() {
        viewModelScope.launch {
            repository.loadTimeboxes(_selectedDate.value.toString())
                .onSuccess { items ->
                    val sorted = items.sortedWith(compareBy({ it.timeboxStart.ifBlank { "99:99" } }, { it.id }))
                    _uiState.value = PlannerUiState.Content(sorted)
                }
                .onFailure { error ->
                    val msg = if (error is PlannerLoadException && error.statusCode == 401)
                        "Sesi berakhir. Masuk kembali."
                    else
                        "Tidak dapat memuat Planner. Periksa koneksi lalu coba lagi."
                    _uiState.value = PlannerUiState.Error(msg)
                }
        }
    }

    fun openCreateFlow() { _sheet.value = PlannerSheet.PickSource }

    fun pickSource(entityType: String) {
        _sheet.value = PlannerSheet.PickItem(entityType = entityType, pickables = emptyList(), isLoading = true)
        viewModelScope.launch {
            repository.loadPickables()
                .onSuccess { data ->
                    val list = if (entityType == "task") {
                        data.tasks.map { PickableItem(it.id, "task", it.title, it.projectName) }
                    } else {
                        data.activities.map { PickableItem(it.id, "activity", it.title, it.module) }
                    }
                    _sheet.value = PlannerSheet.PickItem(entityType = entityType, pickables = list, isLoading = false)
                }
                .onFailure {
                    _sheet.value = PlannerSheet.None
                }
        }
    }

    fun openCreateForm(item: PickableItem) {
        _sheet.value = PlannerSheet.EditForm(
            form = TimeboxForm(
                id = item.id,
                entityType = item.entityType,
                date = _selectedDate.value.toString(),
            ),
        )
    }

    fun openEditForm(item: TimeboxItem) {
        _sheet.value = PlannerSheet.EditForm(form = item.toEditForm(_selectedDate.value.toString()))
    }

    fun updateForm(form: TimeboxForm) {
        val current = _sheet.value
        if (current is PlannerSheet.EditForm) {
            _sheet.value = current.copy(form = form, error = "")
        }
    }

    fun saveForm() {
        val current = _sheet.value as? PlannerSheet.EditForm ?: return
        if (current.isSaving) return

        val form = current.form
        if (form.startTime.isNotBlank() && form.endTime.isNotBlank() && form.endTime <= form.startTime) {
            _sheet.value = current.copy(error = "Jam selesai harus setelah jam mulai.")
            return
        }

        _sheet.value = current.copy(isSaving = true, error = "")
        viewModelScope.launch {
            repository.patchTimebox(form)
                .onSuccess {
                    _sheet.value = PlannerSheet.None
                    loadTimeboxes()
                }
                .onFailure { error ->
                    val msg = when {
                        error is ValidationException -> error.message.orEmpty()
                        error is PlannerLoadException && error.statusCode == 401 -> "Sesi berakhir. Masuk kembali."
                        else -> "Gagal menyimpan. Coba lagi."
                    }
                    _sheet.value = current.copy(isSaving = false, error = msg)
                }
        }
    }

    fun requestDelete(item: TimeboxItem) {
        _sheet.value = PlannerSheet.ConfirmDelete(entityType = item.entityType, itemId = item.id, title = item.title)
    }

    fun confirmDelete() {
        val current = _sheet.value as? PlannerSheet.ConfirmDelete ?: return
        viewModelScope.launch {
            repository.deleteTimebox(current.entityType, current.itemId)
                .onSuccess {
                    _sheet.value = PlannerSheet.None
                    loadTimeboxes()
                }
                .onFailure {
                    _sheet.value = PlannerSheet.None
                }
        }
    }

    fun dismissSheet() { _sheet.value = PlannerSheet.None }
}
