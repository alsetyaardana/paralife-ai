package com.paralife.ai.feature.capture

import com.paralife.ai.core.network.AiApplyItemPayload
import com.paralife.ai.core.network.AiCapturedItemDto
import java.time.LocalDate

data class DraftItem(
    val entityType: String,
    val title: String,
    val notes: String,
    val module: String,
    val projectId: Int?,
    val categoryId: Int?,
    val estimateMinutes: Int,
    val activityType: String,
    val entryType: String,
    val content: String,
    val noteDate: String,
    val timebox_date: String?,
    val deadline: String?,
)

fun AiCapturedItemDto.toDraftItem(): DraftItem {
    val type = entity_type ?: "activity"
    val displayTitle = title ?: name ?: ""
    val displayNotes = notes ?: description ?: ""
    return DraftItem(
        entityType = type,
        title = displayTitle,
        notes = displayNotes,
        module = module ?: "workspace",
        projectId = project_id,
        categoryId = category_id,
        estimateMinutes = estimate_minutes ?: 0,
        activityType = activity_type ?: "general_task",
        entryType = entry_type ?: "journal",
        content = content ?: displayNotes,
        noteDate = note_date ?: LocalDate.now().toString(),
        timebox_date = timebox_date,
        deadline = deadline,
    )
}

fun DraftItem.toApplyPayload(): AiApplyItemPayload = when (entityType) {
    "task" -> AiApplyItemPayload(
        entity_type = "task",
        project_id = projectId,
        title = title.ifBlank { "Tanpa Judul" },
        notes = notes,
        quadrant = "Q2",
        status = "todo",
        estimate_minutes = estimateMinutes,
        actual_minutes = 0,
        progress = 0,
    )
    "note" -> AiApplyItemPayload(
        entity_type = "note",
        title = title.ifBlank { "Tanpa Judul" },
        content = content.ifBlank { notes }.ifBlank { title },
        entry_type = entryType,
        slug = "",
        status = "draft",
        visibility = "internal",
        note_date = noteDate,
    )
    else -> AiApplyItemPayload(
        entity_type = "activity",
        module = module,
        category_id = categoryId,
        activity_type = activityType,
        title = title.ifBlank { "Tanpa Judul" },
        notes = notes,
        outcome = "",
        quadrant = "Q2",
        status = "todo",
        estimate_minutes = estimateMinutes,
        actual_minutes = 0,
    )
}

fun DraftItem.displayEntityType(): String = when (entityType) {
    "task" -> "Tugas"
    "note" -> "Catatan"
    else -> "Aktivitas"
}

fun nextEntityType(current: String, hasProjectId: Boolean): String = when (current) {
    "activity" -> "note"
    "note" -> if (hasProjectId) "task" else "activity"
    "task" -> "activity"
    else -> "activity"
}

data class SavedCaptureItem(val entityType: String, val id: Int, val title: String)

sealed interface CaptureUiState {
    object Idle : CaptureUiState
    object Parsing : CaptureUiState
    data class Review(
        val items: List<DraftItem>,
        val summary: String,
        val confidence: String,
        val questions: List<String>,
        val originalText: String,
        val module: String,
    ) : CaptureUiState
    object Saving : CaptureUiState
    data class Done(val saved: List<SavedCaptureItem>) : CaptureUiState
    data class ParseError(val message: String, val originalText: String, val module: String) : CaptureUiState
    data class SaveError(val message: String, val items: List<DraftItem>) : CaptureUiState
}
