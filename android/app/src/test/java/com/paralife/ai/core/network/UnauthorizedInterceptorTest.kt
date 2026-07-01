package com.paralife.ai.core.network

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class UnauthorizedInterceptorTest {

    private lateinit var server: MockWebServer
    private lateinit var interceptor: UnauthorizedInterceptor
    private lateinit var client: OkHttpClient

    @Before
    fun setUp() {
        server = MockWebServer().apply { start() }
        interceptor = UnauthorizedInterceptor()
        client = OkHttpClient.Builder().addInterceptor(interceptor).build()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun emitsUnauthorizedOn401ForNonLoginEndpoint() = runTest(UnconfinedTestDispatcher()) {
        // Subscribe before the request fires, mirroring AuthRepository, which collects
        // unauthorizedFlow from its init block before any network call is ever made.
        var emitted = false
        val job = launch { interceptor.unauthorizedFlow.first(); emitted = true }

        server.enqueue(MockResponse().setResponseCode(401))
        val request = Request.Builder().url(server.url("/api/today")).build()
        client.newCall(request).execute().close()

        withTimeout(1000) { job.join() }
        assertTrue(emitted)
    }

    @Test
    fun doesNotEmitUnauthorizedForLoginEndpoint401() = runTest(UnconfinedTestDispatcher()) {
        server.enqueue(MockResponse().setResponseCode(401))
        val request = Request.Builder().url(server.url("/api/login")).build()

        client.newCall(request).execute().close()

        // A failed login itself must not trigger the global "session expired" signal.
        val emitted = withTimeoutOrNull(300) { interceptor.unauthorizedFlow.first() }
        assertNull(emitted)
    }
}
