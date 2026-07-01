package com.paralife.ai.feature.finance

import com.google.gson.Gson
import com.paralife.ai.core.network.FinanceAccountDto
import com.paralife.ai.core.network.FinanceCategoryDto
import com.paralife.ai.core.network.FinanceTransactionDto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FinanceModelsTest {

    @Test
    fun gsonParsesFinanceCategoryDto() {
        val json = """{"id":1,"name":"Makan","direction":"expense","color":"#565b89","is_active":true}"""
        val dto = Gson().fromJson(json, FinanceCategoryDto::class.java)
        assertEquals(1, dto.id)
        assertEquals("Makan", dto.name)
        assertEquals("expense", dto.direction)
        assertTrue(dto.is_active!!)
    }

    @Test
    fun gsonParsesFinanceTransactionDto() {
        val json = """{"id":10,"account_id":1,"account_name":"BCA","category_id":2,"category_name":"Makan",
            "linked_transaction_id":null,"linked_transaction":null,"direction":"income","purpose":"personal",
            "status":"settled","amount":75000,"description":"Gaji","transaction_date":"2026-07-01",
            "external_id":null,"is_deleted":false}""".trimIndent()
        val dto = Gson().fromJson(json, FinanceTransactionDto::class.java)
        assertEquals(75000L, dto.amount)
        assertEquals("income", dto.direction)
        assertEquals("2026-07-01", dto.transaction_date)
    }

    @Test
    fun accountDto_mapsToDomain_withNullFallbacks() {
        val dto = FinanceAccountDto(
            id = null, name = null, account_type = null, currency = null,
            initial_balance = null, balance = null, color = null, is_active = null, sort_order = null,
        )
        val domain = dto.toDomain(index = 2)
        assertEquals(-3, domain.id)
        assertEquals("Akun tanpa nama", domain.name)
        assertEquals("IDR", domain.currency)
        assertEquals(0L, domain.balanceRupiah)
        assertTrue(domain.isActive)
    }

    @Test
    fun accountDto_mapsToDomain_preservesRealValues() {
        val dto = FinanceAccountDto(
            id = 7, name = "Mandiri", account_type = "bank", currency = "IDR",
            initial_balance = 0L, balance = 250_000L, color = "#112233", is_active = true, sort_order = 1,
        )
        val domain = dto.toDomain()
        assertEquals(7, domain.id)
        assertEquals(250_000L, domain.balanceRupiah)
    }

    @Test
    fun transaction_signedAmount_expenseIsNegative() {
        val dto = FinanceTransactionDto(
            id = 1, account_id = 1, account_name = "BCA", category_id = null, category_name = null,
            linked_transaction_id = null, linked_transaction = null, direction = "expense", purpose = "personal",
            status = "settled", amount = 50_000L, description = "", transaction_date = "2026-07-01",
            external_id = null, is_deleted = false,
        )
        val domain = dto.toDomain()
        assertEquals(-50_000L, domain.signedAmountRupiah)
        assertEquals(TransactionDirection.EXPENSE, domain.direction)
    }

    @Test
    fun transaction_signedAmount_incomeIsPositive() {
        val dto = FinanceTransactionDto(
            id = 1, account_id = 1, account_name = "BCA", category_id = null, category_name = null,
            linked_transaction_id = null, linked_transaction = null, direction = "income", purpose = "personal",
            status = "settled", amount = 50_000L, description = "", transaction_date = "2026-07-01",
            external_id = null, is_deleted = false,
        )
        val domain = dto.toDomain()
        assertEquals(50_000L, domain.signedAmountRupiah)
    }

    @Test
    fun formatRupiah_groupsThousandsWithDot() {
        assertEquals("Rp1.500.000", formatRupiah(1_500_000L))
        assertEquals("Rp0", formatRupiah(0L))
        assertEquals("Rp500", formatRupiah(500L))
    }

    @Test
    fun formatSignedRupiah_prefixesSign() {
        assertEquals("-Rp50.000", formatSignedRupiah(-50_000L))
        assertEquals("+Rp50.000", formatSignedRupiah(50_000L))
        assertEquals("Rp0", formatSignedRupiah(0L))
    }

    @Test
    fun quickExpenseForm_invalidWhenEmpty() {
        val form = QuickExpenseForm()
        assertFalse(form.isValid)
        assertFalse(form.isAmountValid)
        assertFalse(form.isAccountValid)
        assertFalse(form.isCategoryValid)
        assertFalse(form.isDateValid)
    }

    @Test
    fun quickExpenseForm_validWhenAllFieldsSet() {
        val form = QuickExpenseForm(amountText = "10000", accountId = 1, categoryId = 2, transactionDate = "2026-07-01")
        assertTrue(form.isValid)
    }

    @Test
    fun quickExpenseForm_amountTextStripsNonDigits() {
        val form = QuickExpenseForm(amountText = "Rp12.345")
        assertEquals(12345L, form.amountRupiah)
    }

    @Test
    fun quickExpenseForm_zeroAmountIsInvalid() {
        val form = QuickExpenseForm(amountText = "0", accountId = 1, categoryId = 2, transactionDate = "2026-07-01")
        assertFalse(form.isAmountValid)
        assertFalse(form.isValid)
    }

    @Test
    fun category_bothDirection_appliesToIncomeAndExpense() {
        val category = FinanceCategory(id = 1, name = "Umum", direction = "both", color = "#fff", isActive = true)
        assertTrue(category.appliesTo(TransactionDirection.EXPENSE))
        assertTrue(category.appliesTo(TransactionDirection.INCOME))
    }

    @Test
    fun category_expenseOnlyDirection_doesNotApplyToIncome() {
        val category = FinanceCategory(id = 1, name = "Belanja", direction = "expense", color = "#fff", isActive = true)
        assertTrue(category.appliesTo(TransactionDirection.EXPENSE))
        assertFalse(category.appliesTo(TransactionDirection.INCOME))
    }

    @Test
    fun quickExpenseForm_toRequest_trimsNote() {
        val form = QuickExpenseForm(amountText = "5000", accountId = 1, categoryId = 2, transactionDate = "2026-07-01", note = "  Lunch  ")
        val request = form.toRequest().toApiRequest()
        assertEquals("Lunch", request.description)
        assertEquals(5000L, request.amount)
        assertEquals(1, request.account_id)
        assertEquals(2, request.category_id)
        assertEquals("expense", request.direction)
    }
}
