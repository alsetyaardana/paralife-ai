package com.paralife.ai.feature.capture

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.LocalDate
import javax.inject.Inject

@HiltViewModel
class CaptureViewModel @Inject constructor(
    private val repository: CaptureRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow<CaptureUiState>(CaptureUiState.Idle)
    val uiState: StateFlow<CaptureUiState> = _uiState.asStateFlow()

    private var hasSaved = false

    fun parse(text: String, module: String) {
        if (text.isBlank()) return
        viewModelScope.launch {
            _uiState.value = CaptureUiState.Parsing
            try {
                val result = repository.parseCapture(text.trim(), module)
                _uiState.value = CaptureUiState.Review(
                    items = result.items,
                    summary = result.summary,
                    confidence = result.confidence,
                    questions = result.questions,
                    originalText = text,
                    module = module,
                )
            } catch (e: Exception) {
                _uiState.value = CaptureUiState.ParseError(
                    message = e.message ?: "Gagal parsing.",
                    originalText = text,
                    module = module,
                )
            }
        }
    }

    fun createManualDraft(text: String, module: String) {
        // Default to "note" — no category required; user can change type in Review
        val draft = DraftItem(
            entityType = "note",
            title = text.trim().take(240),
            notes = "",
            module = module,
            projectId = null,
            categoryId = null,
            estimateMinutes = 0,
            activityType = "general_task",
            entryType = "journal",
            content = text.trim(),
            noteDate = LocalDate.now().toString(),
            timebox_date = null,
            deadline = null,
        )
        _uiState.value = CaptureUiState.Review(
            items = listOf(draft),
            summary = "Draft manual — isi dan simpan.",
            confidence = "low",
            questions = emptyList(),
            originalText = text,
            module = module,
        )
    }

    fun save(items: List<DraftItem>) {
        if (hasSaved) return
        val validItems = items.filter { it.title.isNotBlank() }
        if (validItems.isEmpty()) return
        hasSaved = true
        viewModelScope.launch {
            _uiState.value = CaptureUiState.Saving
            try {
                val saved = repository.applyItems(validItems)
                _uiState.value = CaptureUiState.Done(saved)
            } catch (e: Exception) {
                hasSaved = false
                _uiState.value = CaptureUiState.SaveError(
                    message = e.message ?: "Gagal menyimpan.",
                    items = validItems,
                )
            }
        }
    }

    fun reset() {
        hasSaved = false
        _uiState.value = CaptureUiState.Idle
    }

    fun retryParse(text: String, module: String) {
        parse(text, module)
    }

    fun retrySave(items: List<DraftItem>) {
        hasSaved = false
        save(items)
    }
}
