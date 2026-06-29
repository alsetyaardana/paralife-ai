package com.paralife.ai.feature.focus

import com.paralife.ai.core.network.FocusSessionDto

data class FocusSessionUiItem(
    val id: Int,
    val entityType: String?,
    val entityId: Int?,
    val durationSeconds: Int,
    val note: String,
    val startedAt: String,
)

fun FocusSessionDto.toUiItem(): FocusSessionUiItem = FocusSessionUiItem(
    id = id ?: 0,
    entityType = entity_type,
    entityId = entity_id,
    durationSeconds = duration_seconds ?: 0,
    note = note ?: "",
    startedAt = started_at ?: "",
)

fun formatDuration(totalSeconds: Long): String {
    val h = totalSeconds / 3600
    val m = (totalSeconds % 3600) / 60
    val s = totalSeconds % 60
    return if (h > 0) {
        "%d:%02d:%02d".format(h, m, s)
    } else {
        "%02d:%02d".format(m, s)
    }
}

sealed interface FocusUiState {
    data class Idle(
        val history: List<FocusSessionUiItem> = emptyList(),
        val isLoadingHistory: Boolean = false,
    ) : FocusUiState

    data class Running(
        val entityType: String?,
        val entityId: Int?,
        val entityTitle: String,
        val elapsedSeconds: Long,
        val isPaused: Boolean,
    ) : FocusUiState

    object Saving : FocusUiState

    data class Done(
        val session: FocusSessionUiItem,
        val history: List<FocusSessionUiItem>,
    ) : FocusUiState

    data class Error(val message: String) : FocusUiState
}

sealed interface FocusPickerSheet {
    object None : FocusPickerSheet
    data class Open(
        val tasks: List<FocusPickItem>,
        val activities: List<FocusPickItem>,
        val isLoading: Boolean,
    ) : FocusPickerSheet
}

data class FocusPickItem(
    val id: Int,
    val entityType: String,
    val title: String,
    val subtitle: String,
)
