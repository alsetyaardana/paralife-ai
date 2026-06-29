package com.paralife.ai.feature.capture

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.paralife.ai.core.designsystem.component.ParalifLoadingPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifPrimaryButton
import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/tangkap_cepat_paralife/
@Composable
fun CaptureScreen(viewModel: CaptureViewModel = hiltViewModel()) {
    val uiState by viewModel.uiState.collectAsState()

    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "Capture")
        Box(modifier = Modifier.weight(1f)) {
            when (val state = uiState) {
                is CaptureUiState.Idle -> IdleContent(
                    onParse = { text, module -> viewModel.parse(text, module) },
                    onManual = { text, module -> viewModel.createManualDraft(text, module) },
                )
                is CaptureUiState.Parsing -> ParalifLoadingPlaceholder(message = "Memproses dengan AI…")
                is CaptureUiState.Review -> ReviewContent(
                    state = state,
                    onSave = { items -> viewModel.save(items) },
                    onCancel = { viewModel.reset() },
                )
                is CaptureUiState.Saving -> ParalifLoadingPlaceholder(message = "Menyimpan…")
                is CaptureUiState.Done -> DoneContent(
                    state = state,
                    onReset = { viewModel.reset() },
                )
                is CaptureUiState.ParseError -> ParseErrorContent(
                    state = state,
                    onRetry = { viewModel.retryParse(state.originalText, state.module) },
                    onManual = { viewModel.createManualDraft(state.originalText, state.module) },
                    onCancel = { viewModel.reset() },
                )
                is CaptureUiState.SaveError -> SaveErrorContent(
                    state = state,
                    onRetry = { viewModel.retrySave(state.items) },
                    onCancel = { viewModel.reset() },
                )
            }
        }
    }
}

@Composable
private fun IdleContent(
    onParse: (String, String) -> Unit,
    onManual: (String, String) -> Unit,
) {
    var text by rememberSaveable { mutableStateOf("") }
    var module by rememberSaveable { mutableStateOf("workspace") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 16.dp),
    ) {
        Text("Modul", style = MaterialTheme.typography.labelMedium)
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = module == "workspace",
                onClick = { module = "workspace" },
                label = { Text("Workspace") },
            )
            FilterChip(
                selected = module == "ardspace",
                onClick = { module = "ardspace" },
                label = { Text("Ardspace") },
            )
        }
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            label = { Text("Tulis apa yang ingin kamu capture…") },
            modifier = Modifier
                .fillMaxWidth()
                .height(160.dp),
            maxLines = 8,
        )
        Spacer(Modifier.height(16.dp))
        ParalifPrimaryButton(
            text = "Parse dengan AI",
            onClick = { onParse(text, module) },
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(8.dp))
        TextButton(
            onClick = { onManual(text.ifBlank { "Draft baru" }, module) },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("Buat Draft Manual")
        }
    }
}

@Composable
private fun ReviewContent(
    state: CaptureUiState.Review,
    onSave: (List<DraftItem>) -> Unit,
    onCancel: () -> Unit,
) {
    val editableItems = remember(state.items) { mutableStateListOf(*state.items.toTypedArray()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 16.dp),
    ) {
        if (state.summary.isNotBlank()) {
            SummaryCard(
                summary = state.summary,
                confidence = state.confidence,
                questions = state.questions,
            )
            Spacer(Modifier.height(16.dp))
        }

        if (editableItems.isEmpty()) {
            Text(
                "AI tidak menghasilkan item. Tambahkan manual atau buat ulang.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(8.dp))
            TextButton(onClick = onCancel) { Text("Kembali") }
        } else {
            editableItems.forEachIndexed { index, item ->
                DraftItemCard(
                    item = item,
                    onUpdate = { updated -> editableItems[index] = updated },
                    onDelete = { editableItems.removeAt(index) },
                )
                Spacer(Modifier.height(12.dp))
            }
        }

        Spacer(Modifier.height(8.dp))
        if (editableItems.isNotEmpty()) {
            ParalifPrimaryButton(
                text = "Simpan Semua (${editableItems.size})",
                onClick = { onSave(editableItems.toList()) },
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(8.dp))
        }
        OutlinedButton(
            onClick = onCancel,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("Batal")
        }
    }
}

@Composable
private fun SummaryCard(summary: String, confidence: String, questions: List<String>) {
    Card(
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
        ),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "Ringkasan AI",
                    style = MaterialTheme.typography.titleSmall,
                    modifier = Modifier.weight(1f),
                )
                ConfidenceBadge(confidence)
            }
            Spacer(Modifier.height(8.dp))
            Text(summary, style = MaterialTheme.typography.bodySmall)
            if (questions.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                HorizontalDivider()
                Spacer(Modifier.height(8.dp))
                Text("Pertanyaan AI:", style = MaterialTheme.typography.labelSmall)
                questions.forEach { q ->
                    Text("• $q", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun ConfidenceBadge(confidence: String) {
    val label = when (confidence) {
        "high" -> "Tinggi"
        "medium" -> "Sedang"
        else -> "Rendah"
    }
    val color = when (confidence) {
        "high" -> MaterialTheme.colorScheme.primary
        "medium" -> MaterialTheme.colorScheme.secondary
        else -> MaterialTheme.colorScheme.error
    }
    Text(
        "Akurasi: $label",
        style = MaterialTheme.typography.labelSmall,
        color = color,
    )
}

@Composable
private fun DraftItemCard(
    item: DraftItem,
    onUpdate: (DraftItem) -> Unit,
    onDelete: () -> Unit,
) {
    Card(
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
        ),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(
                    onClick = {
                        val next = nextEntityType(item.entityType, item.projectId != null)
                        onUpdate(item.copy(entityType = next))
                    },
                    contentPadding = ButtonDefaults.TextButtonContentPadding,
                ) {
                    Icon(
                        Icons.Default.SwapHoriz,
                        contentDescription = "Ganti tipe",
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(item.displayEntityType(), style = MaterialTheme.typography.labelMedium)
                }
                Spacer(Modifier.weight(1f))
                IconButton(onClick = onDelete) {
                    Icon(Icons.Default.Close, contentDescription = "Hapus item")
                }
            }
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = item.title,
                onValueChange = { onUpdate(item.copy(title = it)) },
                label = { Text("Judul") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                isError = item.title.isBlank(),
            )
            Spacer(Modifier.height(8.dp))
            val notesLabel = if (item.entityType == "note") "Isi Catatan" else "Catatan/Detail"
            OutlinedTextField(
                value = if (item.entityType == "note") item.content else item.notes,
                onValueChange = { value ->
                    if (item.entityType == "note") onUpdate(item.copy(content = value))
                    else onUpdate(item.copy(notes = value))
                },
                label = { Text(notesLabel) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(80.dp),
                maxLines = 4,
            )
            if (item.entityType == "task" && item.projectId == null) {
                Spacer(Modifier.height(4.dp))
                Text(
                    "Tugas tanpa proyek akan disimpan sebagai Aktivitas.",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun DoneContent(state: CaptureUiState.Done, onReset: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            Icons.Default.CheckCircle,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.primary,
            modifier = Modifier.size(64.dp),
        )
        Spacer(Modifier.height(16.dp))
        Text("${state.saved.size} item berhasil disimpan!", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(12.dp))
        state.saved.forEach { item ->
            val typeLabel = when (item.entityType) {
                "task" -> "Tugas"
                "note" -> "Catatan"
                else -> "Aktivitas"
            }
            Text(
                "• [$typeLabel] ${item.title}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Spacer(Modifier.height(24.dp))
        ParalifPrimaryButton(text = "Capture Lagi", onClick = onReset)
    }
}

@Composable
private fun ParseErrorContent(
    state: CaptureUiState.ParseError,
    onRetry: () -> Unit,
    onManual: () -> Unit,
    onCancel: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Gagal Parsing AI", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(8.dp))
        Text(
            state.message,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(24.dp))
        ParalifPrimaryButton(text = "Coba Lagi", onClick = onRetry, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedButton(onClick = onManual, modifier = Modifier.fillMaxWidth()) {
            Text("Buat Draft Manual")
        }
        Spacer(Modifier.height(8.dp))
        TextButton(onClick = onCancel, modifier = Modifier.fillMaxWidth()) {
            Text("Kembali")
        }
    }
}

@Composable
private fun SaveErrorContent(
    state: CaptureUiState.SaveError,
    onRetry: () -> Unit,
    onCancel: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Gagal Menyimpan", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(8.dp))
        Text(
            state.message,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(24.dp))
        ParalifPrimaryButton(text = "Coba Lagi", onClick = onRetry, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        TextButton(onClick = onCancel, modifier = Modifier.fillMaxWidth()) {
            Text("Batal")
        }
    }
}
