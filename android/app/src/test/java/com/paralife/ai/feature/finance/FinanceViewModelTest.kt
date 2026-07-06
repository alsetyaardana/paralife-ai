package com.paralife.ai.feature.finance

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.doReturn
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.stub
import org.mockito.kotlin.times
import org.mockito.kotlin.verifyBlocking
import java.io.IOException

@OptIn(ExperimentalCoroutinesApi::class)
class FinanceViewModelTest {

    private val dispatcher = StandardTestDispatcher()
    private lateinit var repository: FinanceRepository

    private fun sampleDashboard(today: List<FinanceTransaction> = emptyList()) = FinanceDashboardData(
        accounts = listOf(FinanceAccount(1, "BCA", "bank", "IDR", 100_000L, "#111", true)),
        categories = listOf(FinanceCategory(1, "Makan", "expense", "#222", true)),
        today = FinanceTodayTransactions(date = "2026-07-01", items = today),
        summary = FinanceMonthlySummary("2026-07", null, 0L, 0L, 0L, 0L, 3, emptyList()),
    )

    @Before
    fun setUp() {
        Dispatchers.setMain(dispatcher)
        repository = mock()
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun initialStateIsLoading() = runTest(dispatcher) {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        // The init{} coroutine hasn't run yet on this StandardTestDispatcher.
        assertTrue(viewModel.uiState.value is FinanceUiState.Loading)
    }

    @Test
    fun successfulLoadShowsContent() = runTest(dispatcher) {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()
        val state = viewModel.uiState.value
        assertTrue(state is FinanceUiState.Content)
        assertEquals(3, (state as FinanceUiState.Content).data.summary.transactionCount)
    }

    @Test
    fun emptyTodayShowsEmptyList() = runTest(dispatcher) {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard(today = emptyList())) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()
        val state = viewModel.uiState.value as FinanceUiState.Content
        assertTrue(state.data.today.items.isEmpty())
    }

    @Test
    fun networkFailureShowsErrorState() = runTest(dispatcher) {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.failure(IOException("no route to host")) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()
        val state = viewModel.uiState.value
        assertTrue(state is FinanceUiState.Error)
        assertEquals("Tidak dapat terhubung ke server.", (state as FinanceUiState.Error).message)
    }

    @Test
    fun unauthorizedShowsSessionExpiredMessage() = runTest(dispatcher) {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.failure(FinanceLoadException(401)) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()
        val state = viewModel.uiState.value
        assertTrue(state is FinanceUiState.Error)
        assertEquals("Sesi berakhir. Masuk kembali.", (state as FinanceUiState.Error).message)
    }

    @Test
    fun quickExpenseMissingFieldsBlockSubmit() = runTest(dispatcher) {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()

        viewModel.openQuickExpense()
        viewModel.submitQuickExpense() // form has no amount/account/category filled
        dispatcher.scheduler.advanceUntilIdle()

        val state = viewModel.uiState.value as FinanceUiState.Content
        assertTrue(state.showFormErrors)
        assertTrue(state.quickExpenseForm != null) // dialog stays open
        verifyBlocking(repository, never()) { createExpense(any()) }
    }

    @Test
    fun duplicateSubmitIsPrevented() = runTest(dispatcher) {
        val created = CreateExpenseResult(
            FinanceTransaction(1, 1, "BCA", 1, "Makan", TransactionDirection.EXPENSE, "personal", "settled", 10_000L, "", "2026-07-01")
        )
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        repository.stub { onBlocking { createExpense(any()) } doReturn Result.success(created) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()

        viewModel.openQuickExpense()
        viewModel.updateQuickExpenseForm(
            QuickExpenseForm(amountText = "10000", accountId = 1, categoryId = 1, transactionDate = "2026-07-01")
        )
        viewModel.submitQuickExpense()
        viewModel.submitQuickExpense() // second call while the first is still in-flight (saving=true already)
        dispatcher.scheduler.advanceUntilIdle()

        verifyBlocking(repository, times(1)) { createExpense(any()) }
    }

    @Test
    fun inputPreservedAfterFailedSubmit() = runTest(dispatcher) {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        repository.stub { onBlocking { createExpense(any()) } doReturn Result.failure(IOException("timeout")) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()

        viewModel.openQuickExpense()
        val form = QuickExpenseForm(amountText = "10000", accountId = 1, categoryId = 1, transactionDate = "2026-07-01", note = "Kopi")
        viewModel.updateQuickExpenseForm(form)
        viewModel.submitQuickExpense()
        dispatcher.scheduler.advanceUntilIdle()

        val state = viewModel.uiState.value as FinanceUiState.Content
        assertFalse(state.saving)
        assertEquals(form, state.quickExpenseForm)
        assertEquals("Tidak dapat terhubung ke server.", state.message)
    }

    @Test
    fun refreshAfterSuccessfulSubmitClosesFormAndReloads() = runTest(dispatcher) {
        val afterSubmitDashboard = sampleDashboard(
            today = listOf(
                FinanceTransaction(9, 1, "BCA", 1, "Makan", TransactionDirection.EXPENSE, "personal", "settled", 10_000L, "Kopi", "2026-07-01")
            )
        )
        val created = CreateExpenseResult(
            FinanceTransaction(9, 1, "BCA", 1, "Makan", TransactionDirection.EXPENSE, "personal", "settled", 10_000L, "Kopi", "2026-07-01")
        )
        repository.stub {
            onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) doReturn Result.success(afterSubmitDashboard)
        }
        repository.stub { onBlocking { createExpense(any()) } doReturn Result.success(created) }
        val viewModel = FinanceViewModel(repository)
        dispatcher.scheduler.advanceUntilIdle()

        viewModel.openQuickExpense()
        viewModel.updateQuickExpenseForm(
            QuickExpenseForm(amountText = "10000", accountId = 1, categoryId = 1, transactionDate = "2026-07-01", note = "Kopi")
        )
        viewModel.submitQuickExpense()
        dispatcher.scheduler.advanceUntilIdle()

        val state = viewModel.uiState.value as FinanceUiState.Content
        assertNull(state.quickExpenseForm)
        assertFalse(state.saving)
        assertEquals(1, state.data.today.items.size)
        verifyBlocking(repository, times(2)) { loadDashboard(any()) }
    }
}
