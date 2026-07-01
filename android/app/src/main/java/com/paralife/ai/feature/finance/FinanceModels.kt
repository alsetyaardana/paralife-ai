package com.paralife.ai.feature.finance

import com.paralife.ai.core.network.CreateExpenseApiRequest
import com.paralife.ai.core.network.FinanceAccountDto
import com.paralife.ai.core.network.FinanceCategoryDto
import com.paralife.ai.core.network.FinanceCategorySummaryDto
import com.paralife.ai.core.network.FinanceSummaryDto
import com.paralife.ai.core.network.FinanceTransactionDto

enum class TransactionDirection(val wireValue: String) {
    INCOME("income"),
    EXPENSE("expense");

    companion object {
        fun fromWire(value: String?): TransactionDirection = if (value == "income") INCOME else EXPENSE
    }
}

data class FinanceAccount(
    val id: Int,
    val name: String,
    val accountType: String,
    val currency: String,
    val balanceRupiah: Long,
    val color: String,
    val isActive: Boolean,
)

data class FinanceCategory(
    val id: Int,
    val name: String,
    val direction: String,
    val color: String,
    val isActive: Boolean,
) {
    // Category "direction" may be income/expense/both — both means usable for either transaction type.
    fun appliesTo(transactionDirection: TransactionDirection): Boolean =
        direction == "both" || direction == transactionDirection.wireValue
}

data class FinanceTransaction(
    val id: Int,
    val accountId: Int,
    val accountName: String,
    val categoryId: Int?,
    val categoryName: String?,
    val direction: TransactionDirection,
    val purpose: String,
    val status: String,
    val amountRupiah: Long,
    val note: String,
    val transactionDate: String,
) {
    // Backend stores amount as an unsigned magnitude; sign is derived here for display only.
    val signedAmountRupiah: Long = if (direction == TransactionDirection.EXPENSE) -amountRupiah else amountRupiah
}

data class FinanceCategorySummary(
    val categoryId: Int?,
    val categoryName: String?,
    val direction: TransactionDirection,
    val totalRupiah: Long,
)

data class FinanceMonthlySummary(
    val month: String,
    val accountId: Int?,
    val totalIncomeRupiah: Long,
    val totalExpenseRupiah: Long,
    val netRupiah: Long,
    val outstandingReceivablesRupiah: Long,
    val transactionCount: Int?,
    val byCategory: List<FinanceCategorySummary>,
)

data class FinanceTodayTransactions(
    val date: String,
    val items: List<FinanceTransaction>,
)

data class CreateExpenseRequest(
    val accountId: Int,
    val categoryId: Int?,
    val amountRupiah: Long,
    val note: String = "",
    val transactionDate: String,
)

data class CreateExpenseResult(
    val transaction: FinanceTransaction,
)

fun FinanceAccountDto.toDomain(index: Int = 0): FinanceAccount = FinanceAccount(
    id = id ?: -index - 1,
    name = name.orEmpty().ifBlank { "Akun tanpa nama" },
    accountType = account_type.orEmpty().ifBlank { "other" },
    currency = currency.orEmpty().ifBlank { "IDR" },
    balanceRupiah = balance ?: 0L,
    color = color.orEmpty().ifBlank { "#565b89" },
    isActive = is_active ?: true,
)

fun FinanceCategoryDto.toDomain(index: Int = 0): FinanceCategory = FinanceCategory(
    id = id ?: -index - 1,
    name = name.orEmpty().ifBlank { "Kategori tanpa nama" },
    direction = direction.orEmpty().ifBlank { "both" },
    color = color.orEmpty().ifBlank { "#565b89" },
    isActive = is_active ?: true,
)

fun FinanceTransactionDto.toDomain(index: Int = 0): FinanceTransaction = FinanceTransaction(
    id = id ?: -index - 1,
    accountId = account_id ?: -1,
    accountName = account_name.orEmpty(),
    categoryId = category_id,
    categoryName = category_name,
    direction = TransactionDirection.fromWire(direction),
    purpose = purpose.orEmpty().ifBlank { "personal" },
    status = status.orEmpty().ifBlank { "settled" },
    amountRupiah = amount ?: 0L,
    note = description.orEmpty(),
    transactionDate = transaction_date.orEmpty(),
)

fun FinanceCategorySummaryDto.toDomain(): FinanceCategorySummary = FinanceCategorySummary(
    categoryId = category_id,
    categoryName = category_name,
    direction = TransactionDirection.fromWire(direction),
    totalRupiah = total ?: 0L,
)

fun FinanceSummaryDto.toDomain(transactionCount: Int?): FinanceMonthlySummary = FinanceMonthlySummary(
    month = month.orEmpty(),
    accountId = account_id,
    totalIncomeRupiah = total_income ?: 0L,
    totalExpenseRupiah = total_expense ?: 0L,
    netRupiah = net ?: 0L,
    outstandingReceivablesRupiah = outstanding_receivables ?: 0L,
    transactionCount = transactionCount,
    byCategory = by_category.orEmpty().map { it.toDomain() },
)

fun CreateExpenseRequest.toApiRequest(): CreateExpenseApiRequest = CreateExpenseApiRequest(
    account_id = accountId,
    category_id = categoryId,
    amount = amountRupiah,
    description = note.trim(),
    transaction_date = transactionDate,
)

data class QuickExpenseForm(
    val amountText: String = "",
    val accountId: Int? = null,
    val categoryId: Int? = null,
    val transactionDate: String = "",
    val note: String = "",
) {
    val amountRupiah: Long? = amountText.filter(Char::isDigit).toLongOrNull()
    val isAmountValid: Boolean = (amountRupiah ?: 0L) > 0L
    val isAccountValid: Boolean = accountId != null
    val isCategoryValid: Boolean = categoryId != null
    val isDateValid: Boolean = transactionDate.isNotBlank()
    val isValid: Boolean = isAmountValid && isAccountValid && isCategoryValid && isDateValid
}

fun QuickExpenseForm.toRequest(): CreateExpenseRequest = CreateExpenseRequest(
    accountId = accountId ?: -1,
    categoryId = categoryId,
    amountRupiah = amountRupiah ?: 0L,
    note = note,
    transactionDate = transactionDate,
)
