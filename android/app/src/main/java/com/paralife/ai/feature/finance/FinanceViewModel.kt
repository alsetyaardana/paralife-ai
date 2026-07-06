package com.paralife.ai.feature.finance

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

sealed interface FinanceUiState {
    data object Loading : FinanceUiState
    data class Content(
        val data: FinanceDashboardData,
        val quickExpenseForm: QuickExpenseForm? = null,
        val showFormErrors: Boolean = false,
        val message: String? = null,
        val saving: Boolean = false,
        val isRefreshing: Boolean = false,
    ) : FinanceUiState
    data class Error(val message: String) : FinanceUiState
}

private val JAKARTA: ZoneId = ZoneId.of("Asia/Jakarta")

@HiltViewModel
class FinanceViewModel @Inject constructor(
    private val repository: FinanceRepository,
) : ViewModel() {
    private val _uiState = MutableStateFlow<FinanceUiState>(FinanceUiState.Loading)
    val uiState: StateFlow<FinanceUiState> = _uiState.asStateFlow()

    init { refresh() }

    fun refresh() {
        val current = _uiState.value as? FinanceUiState.Content
        if (current != null) {
            _uiState.value = current.copy(isRefreshing = true, message = null)
        }
        viewModelScope.launch {
            repository.loadDashboard(LocalDate.now(JAKARTA))
                .onSuccess { data ->
                    val c = _uiState.value as? FinanceUiState.Content
                    _uiState.value = FinanceUiState.Content(
                        data = data,
                        quickExpenseForm = c?.quickExpenseForm,
                        showFormErrors = c?.showFormErrors ?: false,
                    )
                }
                .onFailure { error ->
                    val c = _uiState.value as? FinanceUiState.Content
                    val message = errorMessage(error)
                    _uiState.value = if (c != null) {
                        c.copy(isRefreshing = false, message = message)
                    } else {
                        FinanceUiState.Error(message)
                    }
                }
        }
    }

    fun openQuickExpense() = update {
        it.copy(
            quickExpenseForm = QuickExpenseForm(transactionDate = LocalDate.now(JAKARTA).toString()),
            showFormErrors = false,
            message = null,
        )
    }

    fun dismissQuickExpense() = update { it.copy(quickExpenseForm = null, showFormErrors = false, message = null) }

    fun updateQuickExpenseForm(form: QuickExpenseForm) = update { it.copy(quickExpenseForm = form) }

    fun submitQuickExpense() {
        val current = _uiState.value as? FinanceUiState.Content ?: return
        val form = current.quickExpenseForm ?: return
        if (current.saving) return // duplicate-submit guard
        if (!form.isValid) {
            _uiState.value = current.copy(showFormErrors = true)
            return
        }
        _uiState.value = current.copy(saving = true, showFormErrors = true, message = null)
        viewModelScope.launch {
            repository.createExpense(form.toRequest())
                .onSuccess {
                    repository.loadDashboard(LocalDate.now(JAKARTA))
                        .onSuccess { data ->
                            _uiState.value = FinanceUiState.Content(
                                data = data,
                                quickExpenseForm = null,
                                showFormErrors = false,
                                saving = false,
                                message = "Pengeluaran tersimpan.",
                            )
                        }
                        .onFailure {
                            // The expense itself was created successfully; only the refresh afterward failed.
                            val latest = _uiState.value as? FinanceUiState.Content ?: current
                            _uiState.value = latest.copy(
                                quickExpenseForm = null,
                                showFormErrors = false,
                                saving = false,
                                message = "Tersimpan, tapi gagal memuat ulang data. Tarik untuk menyegarkan.",
                            )
                        }
                }
                .onFailure { error ->
                    val latest = _uiState.value as? FinanceUiState.Content ?: current
                    _uiState.value = latest.copy(saving = false, message = errorMessage(error))
                }
        }
    }

    private fun errorMessage(error: Throwable): String = when (error) {
        is FinanceValidationException -> error.message ?: "Input tidak valid."
        is FinanceLoadException -> when (error.statusCode) {
            401 -> "Sesi berakhir. Masuk kembali."
            403 -> "Sesi tidak valid. Muat ulang lalu coba lagi."
            422 -> error.detail ?: "Data tidak valid. Periksa input."
            else -> "Tidak dapat memuat Finance. Periksa koneksi lalu coba lagi."
        }
        else -> "Tidak dapat terhubung ke server."
    }

    private fun update(block: (FinanceUiState.Content) -> FinanceUiState.Content) {
        val current = _uiState.value as? FinanceUiState.Content ?: return
        _uiState.value = block(current)
    }
}
