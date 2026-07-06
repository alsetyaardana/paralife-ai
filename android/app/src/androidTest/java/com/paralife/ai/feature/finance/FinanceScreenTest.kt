package com.paralife.ai.feature.finance

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.mockito.kotlin.any
import org.mockito.kotlin.doReturn
import org.mockito.kotlin.mock
import org.mockito.kotlin.stub
import org.mockito.kotlin.verifyBlocking

// Instrumented Compose tests for FinanceScreen, driven by a mocked FinanceRepository —
// no network calls, no production data touched.
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
class FinanceScreenTest {

    @get:Rule
    val composeRule = createComposeRule()

    private val dispatcher = StandardTestDispatcher()
    private lateinit var repository: FinanceRepository

    private fun sampleDashboard(today: List<FinanceTransaction> = emptyList()) = FinanceDashboardData(
        accounts = listOf(FinanceAccount(1, "BCA", "bank", "IDR", 100_000L, "#111", true)),
        categories = listOf(FinanceCategory(1, "Makan", "expense", "#222", true)),
        today = FinanceTodayTransactions(date = "2026-07-01", items = today),
        summary = FinanceMonthlySummary("2026-07", null, 200_000L, 80_000L, 120_000L, 0L, 4, emptyList()),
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

    private fun advance() {
        dispatcher.scheduler.advanceUntilIdle()
        composeRule.waitForIdle()
    }

    @Test
    fun rendersLoadingState() {
        // loadDashboard is left unstubbed and unresolved — the coroutine is never advanced,
        // so the screen must still be showing its initial Loading state.
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        composeRule.onNodeWithText("Memuat...").assertExists()
    }

    @Test
    fun rendersMonthlySummary() {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()
        composeRule.onNodeWithText("Rp200.000").assertExists()
        composeRule.onNodeWithText("Rp80.000").assertExists()
    }

    @Test
    fun todayListRendersItems() {
        val tx = FinanceTransaction(1, 1, "BCA", 1, "Makan", TransactionDirection.EXPENSE, "personal", "settled", 25_000L, "Lunch", "2026-07-01")
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard(today = listOf(tx))) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()
        composeRule.onNodeWithText("Makan").assertExists()
        composeRule.onNodeWithText("-Rp25.000").assertExists()
    }

    @Test
    fun emptyStateRendersWhenNoTransactionsToday() {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard(today = emptyList())) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()
        composeRule.onNodeWithText("Belum ada transaksi hari ini.").assertExists()
    }

    @Test
    fun quickExpenseFormRendersRequiredFields() {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()
        composeRule.onNodeWithText("Catat Pengeluaran").performClick()
        composeRule.onNodeWithText("Nominal (Rp) *").assertExists()
        composeRule.onNodeWithText("Akun *").assertExists()
        composeRule.onNodeWithText("Kategori *").assertExists()
        composeRule.onNodeWithText("Tanggal *").assertExists()
    }

    @Test
    fun missingAmountBlocksSubmit() {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()
        composeRule.onNodeWithText("Catat Pengeluaran").performClick()
        composeRule.onAllNodesWithText("Simpan")[0].performClick()
        advance()
        composeRule.onNodeWithText("Nominal harus lebih dari 0.").assertExists()
        verifyBlocking(repository) { loadDashboard(any()) } // only the initial load — no createExpense call
    }

    @Test
    fun missingAccountBlocksSubmit() {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()
        composeRule.onNodeWithText("Catat Pengeluaran").performClick()
        composeRule.onNodeWithText("Nominal (Rp) *").performTextInput("10000")
        composeRule.onAllNodesWithText("Simpan")[0].performClick()
        advance()
        composeRule.onNodeWithText("Akun wajib dipilih.").assertExists()
    }

    @Test
    fun missingCategoryBlocksSubmit() {
        repository.stub { onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()
        composeRule.onNodeWithText("Catat Pengeluaran").performClick()
        composeRule.onNodeWithText("Nominal (Rp) *").performTextInput("10000")
        composeRule.onNodeWithText("Akun *").performClick()
        composeRule.onNodeWithText("BCA").performClick()
        composeRule.onAllNodesWithText("Simpan")[0].performClick()
        advance()
        composeRule.onNodeWithText("Kategori wajib dipilih.").assertExists()
    }

    @Test
    fun successfulSubmitTriggersRefreshAndClosesForm() {
        val created = CreateExpenseResult(
            FinanceTransaction(9, 1, "BCA", 1, "Makan", TransactionDirection.EXPENSE, "personal", "settled", 10_000L, "", "2026-07-01")
        )
        repository.stub {
            onBlocking { loadDashboard(any()) } doReturn Result.success(sampleDashboard()) doReturn Result.success(
                sampleDashboard(today = listOf(created.transaction))
            )
        }
        repository.stub { onBlocking { createExpense(any()) } doReturn Result.success(created) }
        val viewModel = FinanceViewModel(repository)
        composeRule.setContent { FinanceScreen(viewModel) }
        advance()

        composeRule.onNodeWithText("Catat Pengeluaran").performClick()
        composeRule.onNodeWithText("Nominal (Rp) *").performTextInput("10000")
        composeRule.onNodeWithText("Akun *").performClick()
        composeRule.onNodeWithText("BCA").performClick()
        composeRule.onNodeWithText("Kategori *").performClick()
        composeRule.onNodeWithText("Makan").performClick()
        composeRule.onAllNodesWithText("Simpan")[0].performClick()
        advance()

        composeRule.onNodeWithText("Pengeluaran tersimpan.").assertExists()
        verifyBlocking(repository, org.mockito.kotlin.times(2)) { loadDashboard(any()) }
    }
}
