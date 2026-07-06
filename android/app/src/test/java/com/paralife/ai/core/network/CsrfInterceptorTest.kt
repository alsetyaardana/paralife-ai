package com.paralife.ai.core.network

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

class CsrfInterceptorTest {

    private lateinit var server: MockWebServer
    private lateinit var csrfStore: CsrfStore
    private lateinit var client: OkHttpClient

    @Before
    fun setUp() {
        server = MockWebServer().apply { start() }
        csrfStore = CsrfStore()
        client = OkHttpClient.Builder().addInterceptor(CsrfInterceptor(csrfStore)).build()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun attachesCsrfHeaderToMutatingRequestsWhenTokenPresent() {
        csrfStore.set("test-token-123")
        server.enqueue(MockResponse().setResponseCode(200))
        val request = Request.Builder()
            .url(server.url("/api/tasks"))
            .post("{}".toRequestBody())
            .build()

        client.newCall(request).execute().close()

        val recorded = server.takeRequest()
        assertEquals("test-token-123", recorded.getHeader("X-CSRF-Token"))
    }

    @Test
    fun omitsCsrfHeaderOnMutatingRequestWhenTokenMissing() {
        // Simulates a stale/expired CSRF state — the backend is expected to reject this with 403.
        server.enqueue(MockResponse().setResponseCode(403))
        val request = Request.Builder()
            .url(server.url("/api/tasks"))
            .post("{}".toRequestBody())
            .build()

        val response = client.newCall(request).execute()
        response.close()

        val recorded = server.takeRequest()
        assertNull(recorded.getHeader("X-CSRF-Token"))
        assertEquals(403, response.code)
    }

    @Test
    fun doesNotAttachCsrfHeaderToGetRequests() {
        csrfStore.set("test-token-123")
        server.enqueue(MockResponse().setResponseCode(200))
        val request = Request.Builder().url(server.url("/api/today")).get().build()

        client.newCall(request).execute().close()

        val recorded = server.takeRequest()
        assertNull(recorded.getHeader("X-CSRF-Token"))
    }
}
