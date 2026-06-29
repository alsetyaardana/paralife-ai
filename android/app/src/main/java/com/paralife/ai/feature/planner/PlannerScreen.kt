package com.paralife.ai.feature.planner

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifLoadingPlaceholder
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlannerScreen(
    onBack: () -> Unit,
    viewModel: PlannerViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsState()
    val selectedDate by viewModel.selectedDate.collectAsState()
    val sheet by viewModel.sheet.collectAsState()

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Perencana Harian") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Kembali")
                    }
                },
            )
        },
        floatingActionButton = {
            FloatingActionButton(onClick = viewModel::openCreateFlow) {
                Icon(Icons.Default.Add, contentDescription = "Tambah timebox")
            }
        },
    ) { innerPadding ->
        Column(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
            DateNavRow(
                date = selectedDate,
                onPrev = viewModel::prevDay,
                onNext = viewModel::nextDay,
            )
            HorizontalDivider()
            when (val state = uiState) {
                is PlannerUiState.Loading -> ParalifLoadingPlaceholder()
                is PlannerUiState.Error -> ErrorState(state.message, onRetry = viewModel::refresh)
                is PlannerUiState.Content -> {
                    if (state.items.isEmpty()) {
                        ParalifEmptyPlaceholder(
                            message = "Belum ada timebox untuk hari ini.\nKetuk + untuk menambahkan.",
                            modifier = Modifier.weight(1f),
                        )
                    } else {
                        TimeboxList(
                            items = state.items,
                            onEdit = viewModel::openEditForm,
                            onDelete = viewModel::requestDelete,
                        )
                    }
                }
            }
        }
    }

    when (val s = sheet) {
        is PlannerSheet.None -> Unit
        is PlannerSheet.PickSource -> PickSourceSheet(
            onPickTask = { viewModel.pickSource("task") },
            onPickActivity = { viewModel.pickSource("activity") },
            onDismiss = viewModel::dismissSheet,
        )
        is PlannerSheet.PickItem -> PickItemSheet(
            entityType = s.entityType,
            items = s.pickables,
            isLoading = s.isLoading,
            onPick = viewModel::openCreateForm,
            onDismiss = viewModel::dismissSheet,
        )
        is PlannerSheet.EditForm -> TimeboxFormSheet(
            form = s.form,
            isSaving = s.isSaving,
            error = s.error,
            onFormChange = viewModel::updateForm,
            onSave = viewModel::saveForm,
            onDismiss = viewModel::dismissSheet,
        )
        is PlannerSheet.ConfirmDelete -> DeleteConfirmDialog(
            title = s.title,
            onConfirm = viewModel::confirmDelete,
            onDismiss = viewModel::dismissSheet,
        )
    }
}

@Composable
private fun DateNavRow(date: LocalDate, onPrev: () -> Unit, onNext: () -> Unit) {
    val fmt = DateTimeFormatter.ofPattern("EEE, dd MMMM yyyy", Locale("id"))
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        IconButton(onClick = onPrev) {
            Icon(Icons.Default.ChevronLeft, contentDescription = "Hari sebelumnya")
        }
        Text(
            text = date.format(fmt),
            style = MaterialTheme.typography.titleMedium,
        )
        IconButton(onClick = onNext) {
            Icon(Icons.Default.ChevronRight, contentDescription = "Hari berikutnya")
        }
    }
}

@Composable
private fun TimeboxList(
    items: List<TimeboxItem>,
    onEdit: (TimeboxItem) -> Unit,
    onDelete: (TimeboxItem) -> Unit,
) {
    LazyColumn(
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(items, key = { "${it.entityType}-${it.id}" }) { item ->
            TimeboxCard(item = item, onEdit = { onEdit(item) }, onDelete = { onDelete(item) })
        }
    }
}

@Composable
private fun TimeboxCard(item: TimeboxItem, onEdit: () -> Unit, onDelete: () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
        ),
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                val timeLabel = buildString {
                    if (item.timeboxStart.isNotBlank()) append(item.timeboxStart)
                    if (item.timeboxEnd.isNotBlank()) append(" – ${item.timeboxEnd}")
                }.ifBlank { "Waktu belum diset" }
                Text(timeLabel, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(4.dp))
                Text(item.title, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (item.projectName.isNotBlank()) {
                    Text(item.projectName, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Spacer(Modifier.height(4.dp))
                SuggestionChip(
                    onClick = {},
                    label = { Text(if (item.entityType == "task") "Task" else "Activity", style = MaterialTheme.typography.labelSmall) },
                )
            }
            IconButton(onClick = onEdit) {
                Icon(Icons.Default.Edit, contentDescription = "Edit timebox", modifier = Modifier.size(20.dp))
            }
            IconButton(onClick = onDelete) {
                Icon(Icons.Default.Delete, contentDescription = "Hapus timebox", modifier = Modifier.size(20.dp))
            }
        }
    }
}

@Composable
private fun ErrorState(message: String, onRetry: () -> Unit) {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(32.dp)) {
            Text(message, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            Spacer(Modifier.height(16.dp))
            Button(onClick = onRetry) { Text("Coba lagi") }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PickSourceSheet(
    onPickTask: () -> Unit,
    onPickActivity: () -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState()
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp).fillMaxWidth()) {
            Text("Tambah Timebox dari", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(16.dp))
            Button(onClick = onPickTask, modifier = Modifier.fillMaxWidth()) { Text("Task") }
            Spacer(Modifier.height(8.dp))
            Button(onClick = onPickActivity, modifier = Modifier.fillMaxWidth()) { Text("Activity") }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PickItemSheet(
    entityType: String,
    items: List<PickableItem>,
    isLoading: Boolean,
    onPick: (PickableItem) -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState()
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Text(
                text = if (entityType == "task") "Pilih Task" else "Pilih Activity",
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 12.dp),
            )
            HorizontalDivider()
            if (isLoading) {
                Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            } else if (items.isEmpty()) {
                Text(
                    text = "Tidak ada item tersedia.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(24.dp),
                )
            } else {
                LazyColumn(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(bottom = 32.dp)) {
                    items(items, key = { it.id }) { item ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onPick(item) }
                                .padding(horizontal = 24.dp, vertical = 12.dp),
                        ) {
                            Text(item.title, style = MaterialTheme.typography.bodyMedium)
                            if (item.subtitle.isNotBlank()) {
                                Text(item.subtitle, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        HorizontalDivider(modifier = Modifier.padding(horizontal = 24.dp))
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TimeboxFormSheet(
    form: TimeboxForm,
    isSaving: Boolean,
    error: String,
    onFormChange: (TimeboxForm) -> Unit,
    onSave: () -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var showDatePicker by remember { mutableStateOf(false) }
    var showStartPicker by remember { mutableStateOf(false) }
    var showEndPicker by remember { mutableStateOf(false) }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 8.dp),
        ) {
            Text("Timebox", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(16.dp))

            OutlinedTextField(
                value = form.date,
                onValueChange = {},
                label = { Text("Tanggal") },
                readOnly = true,
                modifier = Modifier.fillMaxWidth().clickable { showDatePicker = true },
                enabled = false,
            )
            Spacer(Modifier.height(8.dp))

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = form.startTime,
                    onValueChange = {},
                    label = { Text("Jam mulai") },
                    readOnly = true,
                    modifier = Modifier.weight(1f).clickable { showStartPicker = true },
                    enabled = false,
                )
                OutlinedTextField(
                    value = form.endTime,
                    onValueChange = {},
                    label = { Text("Jam selesai") },
                    readOnly = true,
                    modifier = Modifier.weight(1f).clickable { showEndPicker = true },
                    enabled = false,
                )
            }
            if (error.isNotBlank()) {
                Spacer(Modifier.height(4.dp))
                Text(error, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
            }
            Spacer(Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                TextButton(onClick = onDismiss, enabled = !isSaving) { Text("Batal") }
                Spacer(Modifier.width(8.dp))
                Button(onClick = onSave, enabled = !isSaving) {
                    if (isSaving) CircularProgressIndicator(modifier = Modifier.size(16.dp)) else Text("Simpan")
                }
            }
            Spacer(Modifier.height(32.dp))
        }
    }

    if (showDatePicker) {
        val initialMillis = runCatching {
            form.date.let { if (it.isBlank()) null else LocalDate.parse(it).atStartOfDay(ZoneId.of("Asia/Jakarta")).toInstant().toEpochMilli() }
        }.getOrNull()
        val datePickerState = rememberDatePickerState(initialSelectedDateMillis = initialMillis)
        DatePickerDialog(
            onDismissRequest = { showDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    showDatePicker = false
                    datePickerState.selectedDateMillis?.let { millis ->
                        val picked = Instant.ofEpochMilli(millis).atZone(ZoneId.of("UTC")).toLocalDate()
                        onFormChange(form.copy(date = picked.toString()))
                    }
                }) { Text("OK") }
            },
            dismissButton = { TextButton(onClick = { showDatePicker = false }) { Text("Batal") } },
        ) {
            DatePicker(state = datePickerState)
        }
    }

    if (showStartPicker) {
        val (initHour, initMin) = parseHHMM(form.startTime)
        val timeState = rememberTimePickerState(initialHour = initHour, initialMinute = initMin, is24Hour = true)
        TimePickerDialog(
            onDismiss = { showStartPicker = false },
            onConfirm = {
                showStartPicker = false
                onFormChange(form.copy(startTime = "%02d:%02d".format(timeState.hour, timeState.minute)))
            },
        ) { TimePicker(state = timeState) }
    }

    if (showEndPicker) {
        val (initHour, initMin) = parseHHMM(form.endTime)
        val timeState = rememberTimePickerState(initialHour = initHour, initialMinute = initMin, is24Hour = true)
        TimePickerDialog(
            onDismiss = { showEndPicker = false },
            onConfirm = {
                showEndPicker = false
                onFormChange(form.copy(endTime = "%02d:%02d".format(timeState.hour, timeState.minute)))
            },
        ) { TimePicker(state = timeState) }
    }
}

@Composable
private fun TimePickerDialog(
    onDismiss: () -> Unit,
    onConfirm: () -> Unit,
    content: @Composable () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        dismissButton = { TextButton(onClick = onDismiss) { Text("Batal") } },
        confirmButton = { TextButton(onClick = onConfirm) { Text("OK") } },
        text = { content() },
    )
}

@Composable
private fun DeleteConfirmDialog(title: String, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Hapus timebox?") },
        text = { Text("\"$title\" akan dihapus dari jadwal. Task / Activity tetap ada.") },
        confirmButton = { TextButton(onClick = onConfirm) { Text("Hapus", color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Batal") } },
    )
}

private fun parseHHMM(value: String): Pair<Int, Int> {
    val parts = value.split(":")
    return if (parts.size == 2) {
        (parts[0].toIntOrNull() ?: 9) to (parts[1].toIntOrNull() ?: 0)
    } else {
        9 to 0
    }
}
