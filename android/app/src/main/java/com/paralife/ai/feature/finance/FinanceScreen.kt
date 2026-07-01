package com.paralife.ai.feature.finance

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.paralife.ai.core.designsystem.TcError
import com.paralife.ai.core.designsystem.TcOutlineVariant
import com.paralife.ai.core.designsystem.component.ParalifCard
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifLoadingPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FinanceScreen(viewModel: FinanceViewModel = hiltViewModel()) {
    val state by viewModel.uiState.collectAsState()
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(
            title = "Finance",
            actions = {
                IconButton(onClick = viewModel::refresh) {
                    Icon(Icons.Outlined.Refresh, contentDescription = "Muat ulang")
                }
            },
        )
        when (val value = state) {
            FinanceUiState.Loading -> ParalifLoadingPlaceholder()
            is FinanceUiState.Error -> ErrorState(value.message, viewModel::refresh)
            is FinanceUiState.Content -> {
                PullToRefreshBox(
                    isRefreshing = value.isRefreshing,
                    onRefresh = viewModel::refresh,
                    modifier = Modifier.fillMaxSize(),
                ) {
                    FinanceContent(value, viewModel)
                }
                value.quickExpenseForm?.let { form ->
                    QuickExpenseDialog(
                        form = form,
                        accounts = value.data.accounts.filter { it.isActive },
                        categories = value.data.categories.filter { it.isActive && it.appliesTo(TransactionDirection.EXPENSE) },
                        saving = value.saving,
                        showErrors = value.showFormErrors,
                        onChange = viewModel::updateQuickExpenseForm,
                        onDismiss = viewModel::dismissQuickExpense,
                        onSave = { viewModel.submitQuickExpense() },
                    )
                }
            }
        }
    }
}

@Composable private fun ErrorState(message: String, onRetry: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        ParalifEmptyPlaceholder(message = message)
        IconButton(onClick = onRetry) { Icon(Icons.Outlined.Refresh, contentDescription = "Muat ulang") }
    }
}

@Composable private fun FinanceContent(state: FinanceUiState.Content, viewModel: FinanceViewModel) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        state.message?.let { Message(it) }
        SummaryCard(state.data.summary)
        Button(onClick = viewModel::openQuickExpense, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Outlined.Add, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("Catat Pengeluaran")
        }
        TodaySection(state.data.today)
        Spacer(Modifier.height(80.dp))
    }
}

@Composable private fun SummaryCard(summary: FinanceMonthlySummary) {
    ParalifCard {
        Text(monthLabel(summary.month), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            SummaryStat("Pemasukan", formatRupiah(summary.totalIncomeRupiah), MaterialTheme.colorScheme.primary)
            SummaryStat("Pengeluaran", formatRupiah(summary.totalExpenseRupiah), TcError)
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            SummaryStat("Bersih", formatSignedRupiah(summary.netRupiah), MaterialTheme.colorScheme.onSurface)
            summary.transactionCount?.let { SummaryStat("Transaksi", it.toString(), MaterialTheme.colorScheme.onSurface) }
        }
    }
}

@Composable private fun SummaryStat(label: String, value: String, color: androidx.compose.ui.graphics.Color) {
    Column {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = color)
    }
}

@Composable private fun TodaySection(today: FinanceTodayTransactions) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Transaksi Hari Ini", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        if (today.items.isEmpty()) {
            ParalifCard { Text("Belum ada transaksi hari ini.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            today.items.forEach { TransactionRow(it) }
        }
    }
}

@Composable private fun TransactionRow(tx: FinanceTransaction) {
    ParalifCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    tx.categoryName ?: "Tanpa kategori",
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(tx.accountName, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (tx.note.isNotBlank()) {
                    Text(tx.note, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Text(
                formatSignedRupiah(tx.signedAmountRupiah),
                fontWeight = FontWeight.SemiBold,
                color = if (tx.direction == TransactionDirection.EXPENSE) TcError else MaterialTheme.colorScheme.primary,
            )
        }
    }
}

@Composable private fun Message(text: String) {
    Text(
        text,
        modifier = Modifier.fillMaxWidth().background(TcOutlineVariant, RoundedCornerShape(8.dp)).padding(10.dp),
        color = MaterialTheme.colorScheme.primary,
    )
}

@Composable private fun QuickExpenseDialog(
    form: QuickExpenseForm,
    accounts: List<FinanceAccount>,
    categories: List<FinanceCategory>,
    saving: Boolean,
    showErrors: Boolean,
    onChange: (QuickExpenseForm) -> Unit,
    onDismiss: () -> Unit,
    onSave: () -> Unit,
) {
    AlertDialog(
        modifier = Modifier.imePadding().navigationBarsPadding(),
        onDismissRequest = onDismiss,
        title = { Text("Catat Pengeluaran", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold) },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth().fillMaxHeight(0.72f).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                AmountField(form.amountText, showErrors && !form.isAmountValid) { onChange(form.copy(amountText = it)) }
                AccountSelector(accounts, form.accountId, showErrors && !form.isAccountValid) { onChange(form.copy(accountId = it)) }
                CategorySelector(categories, form.categoryId, showErrors && !form.isCategoryValid) { onChange(form.copy(categoryId = it)) }
                DateField(form.transactionDate, showErrors && !form.isDateValid) { onChange(form.copy(transactionDate = it)) }
                OutlinedTextField(
                    value = form.note,
                    onValueChange = { onChange(form.copy(note = it)) },
                    label = { Text("Catatan (opsional)") },
                    modifier = Modifier.fillMaxWidth().sizeIn(minHeight = 56.dp),
                    singleLine = false,
                    minLines = 2,
                )
            }
        },
        dismissButton = { TextButton(enabled = !saving, onClick = onDismiss) { Text("Batal") } },
        confirmButton = {
            Button(
                enabled = !saving,
                onClick = onSave,
                contentPadding = PaddingValues(horizontal = 22.dp, vertical = 12.dp),
            ) {
                if (saving) {
                    CircularProgressIndicator(modifier = Modifier.height(18.dp).sizeIn(maxWidth = 18.dp), strokeWidth = 2.dp)
                } else {
                    Text("Simpan")
                }
            }
        },
    )
}

@Composable private fun AmountField(value: String, isError: Boolean, onChange: (String) -> Unit) {
    OutlinedTextField(
        value = value,
        onValueChange = { onChange(it.filter(Char::isDigit)) },
        label = { Text("Nominal (Rp) *") },
        modifier = Modifier.fillMaxWidth().sizeIn(minHeight = 56.dp),
        isError = isError,
        supportingText = { if (isError) Text("Nominal harus lebih dari 0.") },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun AccountSelector(accounts: List<FinanceAccount>, selectedId: Int?, isError: Boolean, onSelect: (Int) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val label = accounts.firstOrNull { it.id == selectedId }?.name.orEmpty()
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = label,
            onValueChange = {},
            readOnly = true,
            label = { Text("Akun *") },
            isError = isError,
            supportingText = {
                when {
                    isError -> Text("Akun wajib dipilih.")
                    accounts.isEmpty() -> Text("Tidak ada akun aktif.")
                }
            },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier.menuAnchor().fillMaxWidth(),
            singleLine = true,
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            accounts.forEach { account ->
                DropdownMenuItem(
                    text = { Text(account.name) },
                    onClick = { onSelect(account.id); expanded = false },
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun CategorySelector(categories: List<FinanceCategory>, selectedId: Int?, isError: Boolean, onSelect: (Int) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val label = categories.firstOrNull { it.id == selectedId }?.name.orEmpty()
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = label,
            onValueChange = {},
            readOnly = true,
            label = { Text("Kategori *") },
            isError = isError,
            supportingText = {
                when {
                    isError -> Text("Kategori wajib dipilih.")
                    categories.isEmpty() -> Text("Tidak ada kategori pengeluaran.")
                }
            },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier.menuAnchor().fillMaxWidth(),
            singleLine = true,
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            categories.forEach { category ->
                DropdownMenuItem(
                    text = { Text(category.name) },
                    onClick = { onSelect(category.id); expanded = false },
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun DateField(value: String, isError: Boolean, onChange: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val selectedDate = remember(value) { value.toLocalDateOrNull() }
    val datePickerState = rememberDatePickerState(initialSelectedDateMillis = selectedDate?.toEpochMillis())
    OutlinedTextField(
        value = value,
        onValueChange = {},
        readOnly = true,
        label = { Text("Tanggal *") },
        isError = isError,
        modifier = Modifier.fillMaxWidth().clickable { open = true },
        trailingIcon = {
            IconButton(onClick = { open = true }) {
                Icon(Icons.Outlined.CalendarMonth, contentDescription = "Pilih tanggal")
            }
        },
        supportingText = { if (isError) Text("Tanggal wajib diisi.") else Text("YYYY-MM-DD") },
        singleLine = true,
    )
    if (open) {
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = {
                TextButton(onClick = {
                    datePickerState.selectedDateMillis?.let { millis -> onChange(millis.toLocalDateString()) }
                    open = false
                }) { Text("Pilih") }
            },
            dismissButton = { TextButton(onClick = { open = false }) { Text("Batal") } },
        ) {
            DatePicker(state = datePickerState)
        }
    }
}

private fun monthLabel(month: String): String = runCatching {
    val parts = month.split("-")
    val ym = java.time.YearMonth.of(parts[0].toInt(), parts[1].toInt())
    ym.month.getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale("id", "ID")) + " " + ym.year
}.getOrElse { month.ifBlank { "Bulan ini" } }

private fun String.toLocalDateOrNull(): LocalDate? = runCatching { LocalDate.parse(this) }.getOrNull()
private fun LocalDate.toEpochMillis(): Long = atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli()
private fun Long.toLocalDateString(): String = Instant.ofEpochMilli(this).atZone(ZoneOffset.UTC).toLocalDate().toString()
