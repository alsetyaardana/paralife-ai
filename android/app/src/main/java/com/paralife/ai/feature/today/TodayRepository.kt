package com.paralife.ai.feature.today

import com.paralife.ai.core.network.ParalifApiService
import javax.inject.Inject

class TodayRepository @Inject constructor(
    private val api: ParalifApiService,
) {
    suspend fun loadToday(): Result<TodayUiModel> = runCatching {
        val response = api.commandDay()
        if (!response.isSuccessful) {
            throw TodayLoadException(response.code())
        }
        response.body()?.toTodayUiModel() ?: throw TodayLoadException(response.code())
    }
}

class TodayLoadException(val statusCode: Int) : Exception()
