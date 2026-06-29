package com.paralife.ai.feature.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class SearchViewModel @Inject constructor(
    private val repository: SearchRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow<SearchUiState>(SearchUiState.Idle)
    val uiState: StateFlow<SearchUiState> = _uiState.asStateFlow()

    private val _query = MutableStateFlow("")
    val query: StateFlow<String> = _query.asStateFlow()

    private var searchJob: Job? = null

    fun onQueryChange(text: String) {
        _query.value = text
        searchJob?.cancel()
        if (text.trim().length < 2) {
            _uiState.value = SearchUiState.Idle
            return
        }
        searchJob = viewModelScope.launch {
            delay(400)
            _uiState.value = SearchUiState.Loading
            try {
                val results = repository.search(text.trim())
                _uiState.value = if (results.isEmpty()) {
                    SearchUiState.Empty(text.trim())
                } else {
                    SearchUiState.Results(results, text.trim())
                }
            } catch (e: Exception) {
                _uiState.value = SearchUiState.Error(
                    message = e.message ?: "Gagal mencari.",
                    query = text.trim(),
                )
            }
        }
    }

    fun retry() {
        onQueryChange(_query.value)
    }

    fun clear() {
        searchJob?.cancel()
        _query.value = ""
        _uiState.value = SearchUiState.Idle
    }
}
