package com.paralife.ai.feature.search

import com.paralife.ai.core.network.SearchResultDto

data class SearchResultItem(
    val entityType: String,
    val id: Int,
    val title: String,
    val subtitle: String,
    val module: String,
    val status: String,
    val projectId: Int?,
    val noteContent: String?,
)

fun SearchResultDto.toUiItem() = SearchResultItem(
    entityType = entity_type ?: "activity",
    id = id ?: 0,
    title = title ?: "",
    subtitle = subtitle ?: "",
    module = module ?: "",
    status = status ?: "",
    projectId = project_id,
    noteContent = content,
)

fun SearchResultItem.typeLabel(): String = when (entityType) {
    "project" -> "Proyek"
    "task" -> "Tugas"
    "activity" -> "Aktivitas"
    "routine" -> "Rutinitas"
    "note" -> "Catatan"
    else -> entityType
}

fun SearchResultItem.navTarget(): SearchNavTarget = when (entityType) {
    "routine" -> SearchNavTarget.Routines
    "note" -> SearchNavTarget.NoteDetail(id, title, noteContent ?: "")
    else -> SearchNavTarget.Tasks
}

sealed interface SearchNavTarget {
    object Tasks : SearchNavTarget
    object Routines : SearchNavTarget
    data class NoteDetail(val id: Int, val title: String, val content: String) : SearchNavTarget
}

sealed interface SearchUiState {
    object Idle : SearchUiState
    object Loading : SearchUiState
    data class Results(val items: List<SearchResultItem>, val query: String) : SearchUiState
    data class Empty(val query: String) : SearchUiState
    data class Error(val message: String, val query: String) : SearchUiState
}
