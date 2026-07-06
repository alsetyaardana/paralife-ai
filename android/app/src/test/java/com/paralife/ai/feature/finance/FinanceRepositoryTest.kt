package com.paralife.ai.feature.finance

import com.paralife.ai.core.network.ParalifApiService
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.time.LocalDate

class FinanceRepositoryTest {

    private lateinit var server: MockWebServer
    private lateinit var repository: FinanceRepository

    @Before
    fun setUp() {
        server = MockWebServer().apply { start() }
        val retrofit = Retrofit.Builder()
            .baseUrl(server.url("/"))
            .addConverterFactory(GsonConverterFactory.create())
            .build()
        repository = FinanceRepository(retrofit.create(ParalifApiService::class.java))
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun getAccounts_parsesResponse() = runTest {
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """[{"id":1,"name":"BCA","account_type":"bank","currency":"IDR","initial_balance":0,
                    |"balance":150000,"color":"#111111","is_active":true,"sort_order":0}]""".trimMargin()
            )
        )
        val result = repository.getAccounts()
        assertTrue(result.isSuccess)
        val accounts = result.getOrThrow()
        assertEquals(1, accounts.size)
        assertEquals("BCA", accounts[0].name)
        assertEquals(150_000L, accounts[0].balanceRupiah)
    }

    @Test
    fun getAccounts_mapsUnauthorizedStatus() = runTest {
        server.enqueue(MockResponse().setResponseCode(401))
        val result = repository.getAccounts()
        assertTrue(result.isFailure)
        val error = result.exceptionOrNull() as FinanceLoadException
        assertEquals(401, error.statusCode)
    }

    @Test
    fun getFinanceCategories_parsesResponse() = runTest {
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """[{"id":1,"name":"Makan","direction":"expense","color":"#565b89","is_active":true}]"""
            )
        )
        val result = repository.getFinanceCategories()
        assertTrue(result.isSuccess)
        assertEquals("Makan", result.getOrThrow()[0].name)
    }

    @Test
    fun getTodayTransactions_sendsMatchingDateRangeQuery() = runTest {
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"items":[],"total":0,"page":1,"page_size":100,"total_pages":0}"""))
        val today = LocalDate.of(2026, 7, 1)
        val result = repository.getTodayTransactions(today)
        assertTrue(result.isSuccess)
        assertEquals("2026-07-01", result.getOrThrow().date)
        val recorded = server.takeRequest()
        assertTrue(recorded.path!!.contains("date_from=2026-07-01"))
        assertTrue(recorded.path!!.contains("date_to=2026-07-01"))
    }

    @Test
    fun getTodayTransactions_mapsItems() = runTest {
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"items":[{"id":1,"account_id":1,"account_name":"BCA","category_id":2,"category_name":"Makan",
                    |"linked_transaction_id":null,"linked_transaction":null,"direction":"expense","purpose":"personal",
                    |"status":"settled","amount":25000,"description":"Lunch","transaction_date":"2026-07-01",
                    |"external_id":null,"is_deleted":false}],"total":1,"page":1,"page_size":100,"total_pages":1}""".trimMargin()
            )
        )
        val result = repository.getTodayTransactions(LocalDate.of(2026, 7, 1))
        val items = result.getOrThrow().items
        assertEquals(1, items.size)
        assertEquals(-25_000L, items[0].signedAmountRupiah)
    }

    @Test
    fun getMonthlySummary_padsSingleDigitMonth() = runTest {
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"month":"2026-03","account_id":null,"total_income":0,"total_expense":0,"net":0,"outstanding_receivables":0,"by_category":[]}"""))
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"items":[],"total":0,"page":1,"page_size":1,"total_pages":0}"""))
        repository.getMonthlySummary(2026, 3)
        val recorded = server.takeRequest()
        assertTrue(recorded.path!!.contains("month=2026-03"))
    }

    @Test
    fun getMonthlySummary_combinesTotalsAndTransactionCount() = runTest {
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"month":"2026-07","account_id":null,"total_income":100000,"total_expense":80000,"net":20000,"outstanding_receivables":0,"by_category":[]}"""
            )
        )
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"items":[],"total":42,"page":1,"page_size":1,"total_pages":42}"""))
        val result = repository.getMonthlySummary(2026, 7)
        val summary = result.getOrThrow()
        assertEquals(100_000L, summary.totalIncomeRupiah)
        assertEquals(80_000L, summary.totalExpenseRupiah)
        assertEquals(20_000L, summary.netRupiah)
        assertEquals(42, summary.transactionCount)
    }

    @Test
    fun getMonthlySummary_stillSucceedsWhenCountCallFails() = runTest {
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"month":"2026-07","account_id":null,"total_income":0,"total_expense":0,"net":0,"outstanding_receivables":0,"by_category":[]}"""))
        server.enqueue(MockResponse().setResponseCode(500))
        val result = repository.getMonthlySummary(2026, 7)
        assertTrue(result.isSuccess)
        assertEquals(null, result.getOrThrow().transactionCount)
    }

    @Test
    fun createExpense_sendsExpectedRequestBody() = runTest {
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"id":10,"account_id":1,"account_name":"BCA","category_id":2,"category_name":"Makan",
                    |"linked_transaction_id":null,"linked_transaction":null,"direction":"expense","purpose":"personal",
                    |"status":"settled","amount":25000,"description":"Lunch","transaction_date":"2026-07-01",
                    |"external_id":null,"is_deleted":false}""".trimMargin()
            )
        )
        val request = CreateExpenseRequest(accountId = 1, categoryId = 2, amountRupiah = 25_000L, note = "Lunch", transactionDate = "2026-07-01")
        val result = repository.createExpense(request)
        assertTrue(result.isSuccess)
        assertEquals(25_000L, result.getOrThrow().transaction.amountRupiah)
        val body = server.takeRequest().body.readUtf8()
        assertTrue(body.contains("\"amount\":25000"))
        assertTrue(body.contains("\"account_id\":1"))
        assertTrue(body.contains("\"direction\":\"expense\""))
    }

    @Test
    fun createExpense_rejectsNonPositiveAmountWithoutNetworkCall() = runTest {
        val request = CreateExpenseRequest(accountId = 1, categoryId = 2, amountRupiah = 0L, note = "", transactionDate = "2026-07-01")
        val result = repository.createExpense(request)
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull() is FinanceValidationException)
        assertEquals(0, server.requestCount)
    }

    @Test
    fun createExpense_mapsValidationErrorDetail() = runTest {
        server.enqueue(MockResponse().setResponseCode(422).setBody("""{"detail":"amount harus > 0"}"""))
        val request = CreateExpenseRequest(accountId = 1, categoryId = 2, amountRupiah = 5_000L, note = "", transactionDate = "2026-07-01")
        val result = repository.createExpense(request)
        assertTrue(result.isFailure)
        val error = result.exceptionOrNull() as FinanceLoadException
        assertEquals(422, error.statusCode)
        assertEquals("amount harus > 0", error.detail)
    }

    @Test
    fun createExpense_mapsCsrfRejection() = runTest {
        server.enqueue(MockResponse().setResponseCode(403).setBody("""{"detail":"CSRF token tidak valid"}"""))
        val request = CreateExpenseRequest(accountId = 1, categoryId = 2, amountRupiah = 5_000L, note = "", transactionDate = "2026-07-01")
        val result = repository.createExpense(request)
        val error = result.exceptionOrNull() as FinanceLoadException
        assertEquals(403, error.statusCode)
    }
}
