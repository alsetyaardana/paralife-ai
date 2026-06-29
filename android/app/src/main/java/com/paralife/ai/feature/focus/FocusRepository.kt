package com.paralife.ai.feature.focus

import com.paralife.ai.core.network.FocusSessionRequest
import com.paralife.ai.core.network.ParalifApiService
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FocusRepository @Inject constructor(private val api: ParalifApiService) {

    suspend fun loadSessions(): List<FocusSessionUiItem> {
        val resp = api.focusSessions()
        if (!resp.isSuccessful) error("HTTP ${resp.code()}")
        return resp.body()?.sessions?.map { it.toUiItem() } ?: emptyList()
    }

    suspend fun saveSession(request: FocusSessionRequest): FocusSessionUiItem {
        val resp = api.createFocusSession(request)
        if (!resp.isSuccessful) error("HTTP ${resp.code()}")
        return resp.body()?.toUiItem() ?: error("Empty response")
    }
}
