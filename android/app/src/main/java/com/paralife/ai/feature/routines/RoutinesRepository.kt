package com.paralife.ai.feature.routines

import com.paralife.ai.core.network.ParalifApiService
import com.paralife.ai.core.network.RoutineCompleteRequest
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class RoutinesRepository @Inject constructor(private val api: ParalifApiService) {

    suspend fun loadAreas(): List<AreaUiItem> {
        val resp = api.ardspaceAreas()
        if (!resp.isSuccessful) throw RuntimeException("HTTP ${resp.code()}")
        return resp.body()?.areas?.map { it.toUiItem() } ?: emptyList()
    }

    suspend fun loadRoutines(): List<RoutineUiItem> {
        val resp = api.ardspaceRoutines()
        if (!resp.isSuccessful) throw RuntimeException("HTTP ${resp.code()}")
        return resp.body()?.routines?.map { it.toUiItem() } ?: emptyList()
    }

    suspend fun loadLogs(routineId: Int): List<RoutineLogUiItem> {
        val resp = api.routineLogs(routineId)
        if (!resp.isSuccessful) throw RuntimeException("HTTP ${resp.code()}")
        return resp.body()?.logs?.map { it.toUiItem() } ?: emptyList()
    }

    suspend fun completeRoutine(routineId: Int, doneDate: String): RoutineUiItem {
        val resp = api.completeRoutine(routineId, RoutineCompleteRequest(done_date = doneDate))
        if (!resp.isSuccessful) throw RuntimeException("HTTP ${resp.code()}")
        return resp.body()!!.toUiItem()
    }

    suspend fun uncompleteRoutine(routineId: Int, doneDate: String): RoutineUiItem {
        val resp = api.uncompleteRoutine(routineId, doneDate)
        if (!resp.isSuccessful) throw RuntimeException("HTTP ${resp.code()}")
        return resp.body()!!.toUiItem()
    }
}
