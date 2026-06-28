package com.paralife.ai.feature.today

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

sealed interface TodayUiState {
    data object Loading : TodayUiState
    data class Content(val today: TodayUiModel, val isRefreshing: Boolean = false) : TodayUiState
    data class Error(val message: String) : TodayUiState
}

@HiltViewModel
class TodayViewModel @Inject constructor(
    private val repository: TodayRepository,
) : ViewModel() {
    private val _uiState = MutableStateFlow<TodayUiState>(TodayUiState.Loading)
    val uiState: StateFlow<TodayUiState> = _uiState.asStateFlow()

    init {
        refresh()
    }

    fun refresh() {
        val current = _uiState.value
        if (current is TodayUiState.Content) {
            _uiState.value = current.copy(isRefreshing = true)
        } else {
            _uiState.value = TodayUiState.Loading
        }

        viewModelScope.launch {
            repository.loadToday()
                .onSuccess { _uiState.value = TodayUiState.Content(it) }
                .onFailure { error ->
                    val message = if (error is TodayLoadException && error.statusCode == 401) {
                        "Sesi berakhir. Masuk kembali."
                    } else {
                        "Tidak dapat memuat Today. Periksa koneksi lalu coba lagi."
                    }
                    _uiState.value = TodayUiState.Error(message)
                }
        }
    }
}
