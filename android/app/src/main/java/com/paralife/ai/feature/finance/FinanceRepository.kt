package com.paralife.ai.feature.finance

import com.paralife.ai.core.network.ParalifApiService
import java.time.LocalDate
import java.time.YearMonth
import javax.inject.Inject

data class FinanceDashboardData(
    val accounts: List<FinanceAccount>,
    val categories: List<FinanceCategory>,
    val today: FinanceTodayTransactions,
    val summary: FinanceMonthlySummary,
)

// open: lets instrumented Compose tests mock this with Mockito's standard (non-inline) mock
// maker, which is the reliable option on Android — inline mocking of final classes needs
// device-side agent support that isn't consistently available across API levels.
open class FinanceRepository @Inject constructor(
    private val api: ParalifApiService,
) {
    open suspend fun getAccounts(): Result<List<FinanceAccount>> = runCatching {
        api.financeAccounts().bodyOrThrow().mapIndexed { index, dto -> dto.toDomain(index) }
    }

    open suspend fun getFinanceCategories(): Result<List<FinanceCategory>> = runCatching {
        api.financeCategories().bodyOrThrow().mapIndexed { index, dto -> dto.toDomain(index) }
    }

    open suspend fun getTodayTransactions(today: LocalDate): Result<FinanceTodayTransactions> = runCatching {
        val dateStr = today.toString()
        // page_size caps this well below "all history" — a single day rarely exceeds it,
        // and the backend already orders newest-first so the cap only ever drops old items.
        val page = api.financeTransactions(dateFrom = dateStr, dateTo = dateStr, pageSize = 100).bodyOrThrow()
        FinanceTodayTransactions(
            date = dateStr,
            items = page.items.orEmpty().mapIndexed { index, dto -> dto.toDomain(index) },
        )
    }

    open suspend fun getMonthlySummary(year: Int, month: Int): Result<FinanceMonthlySummary> = runCatching {
        val monthKey = "%04d-%02d".format(year, month)
        val summaryDto = api.financeSummary(month = monthKey).bodyOrThrow()
        // The summary endpoint doesn't return a transaction count; fetch it cheaply via
        // page_size=1 (reads pagination metadata only, not the whole month's transactions).
        val transactionCount = runCatching {
            val range = YearMonth.of(year, month)
            api.financeTransactions(
                dateFrom = range.atDay(1).toString(),
                dateTo = range.atEndOfMonth().toString(),
                page = 1,
                pageSize = 1,
            ).bodyOrThrow().total
        }.getOrNull()
        summaryDto.toDomain(transactionCount)
    }

    open suspend fun createExpense(request: CreateExpenseRequest): Result<CreateExpenseResult> = runCatching {
        if (request.amountRupiah <= 0) throw FinanceValidationException("Nominal harus lebih dari 0.")
        if (request.accountId <= 0) throw FinanceValidationException("Akun wajib dipilih.")
        if (request.transactionDate.isBlank()) throw FinanceValidationException("Tanggal wajib diisi.")
        val dto = api.createFinanceTransaction(request.toApiRequest()).bodyOrThrow()
        CreateExpenseResult(dto.toDomain())
    }

    open suspend fun loadDashboard(today: LocalDate): Result<FinanceDashboardData> = runCatching {
        val accounts = getAccounts().getOrThrow()
        val categories = getFinanceCategories().getOrThrow()
        val todayTransactions = getTodayTransactions(today).getOrThrow()
        val summary = getMonthlySummary(today.year, today.monthValue).getOrThrow()
        FinanceDashboardData(accounts, categories, todayTransactions, summary)
    }
}

class FinanceLoadException(val statusCode: Int, val detail: String? = null) : Exception()
class FinanceValidationException(message: String) : Exception(message)

private fun <T> retrofit2.Response<T>.bodyOrThrow(): T {
    if (!isSuccessful) throw FinanceLoadException(code(), errorDetailOrNull())
    return body() ?: throw FinanceLoadException(code())
}

// Backend HTTPException bodies are {"detail": "..."} — surfaced only for 422 so the user
// sees the actual validation reason instead of a generic message. Never logged or included
// in any payload beyond this single string.
private fun retrofit2.Response<*>.errorDetailOrNull(): String? = runCatching {
    val json = errorBody()?.string() ?: return null
    com.google.gson.JsonParser.parseString(json).asJsonObject.get("detail")?.asString
}.getOrNull()
