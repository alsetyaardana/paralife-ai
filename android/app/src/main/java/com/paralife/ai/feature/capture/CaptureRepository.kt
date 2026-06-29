package com.paralife.ai.feature.capture

import com.paralife.ai.core.network.AiApplyRequest
import com.paralife.ai.core.network.AiCaptureRequest
import com.paralife.ai.core.network.ParalifApiService
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CaptureRepository @Inject constructor(private val api: ParalifApiService) {

    data class CaptureResult(
        val items: List<DraftItem>,
        val summary: String,
        val confidence: String,
        val questions: List<String>,
    )

    suspend fun parseCapture(text: String, module: String): CaptureResult {
        val response = api.aiCapture(AiCaptureRequest(text = text, module = module))
        if (!response.isSuccessful) {
            val code = response.code()
            val msg = when (code) {
                401 -> "Sesi berakhir. Silakan login ulang."
                409 -> "AI belum dikonfigurasi di server. Gunakan draft manual."
                422 -> "Input tidak valid."
                504 -> "AI timeout. Coba lagi atau buat manual."
                else -> "Gagal parsing (HTTP $code). Coba lagi atau buat manual."
            }
            throw Exception(msg)
        }
        val body = response.body() ?: throw Exception("Respons AI kosong. Coba lagi.")
        val items = (body.items ?: emptyList()).map { it.toDraftItem() }
        return CaptureResult(
            items = items,
            summary = body.summary ?: "",
            confidence = body.confidence ?: "medium",
            questions = body.questions ?: emptyList(),
        )
    }

    suspend fun applyItems(items: List<DraftItem>): List<SavedCaptureItem> {
        val payloads = items.map { it.toApplyPayload() }
        val response = api.aiApply(AiApplyRequest(items = payloads))
        if (!response.isSuccessful) {
            val code = response.code()
            val msg = when (code) {
                401 -> "Sesi berakhir. Silakan login ulang."
                else -> "Gagal menyimpan (HTTP $code). Coba lagi."
            }
            throw Exception(msg)
        }
        val body = response.body() ?: throw Exception("Respons simpan kosong.")
        return (body.created ?: emptyList()).map {
            SavedCaptureItem(
                entityType = it.entity_type ?: "activity",
                id = it.id ?: 0,
                title = it.title ?: "",
            )
        }
    }
}
