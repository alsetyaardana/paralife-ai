package com.paralife.ai.feature.search

import com.paralife.ai.core.network.ParalifApiService
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SearchRepository @Inject constructor(private val api: ParalifApiService) {

    suspend fun search(query: String): List<SearchResultItem> {
        val response = api.search(query)
        if (!response.isSuccessful) {
            val code = response.code()
            throw Exception(if (code == 401) "Sesi berakhir." else "Gagal mencari (HTTP $code).")
        }
        return (response.body()?.results ?: emptyList()).map { it.toUiItem() }
    }
}
