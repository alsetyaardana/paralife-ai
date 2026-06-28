package com.paralife.ai.core.network

import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class UnauthorizedInterceptor @Inject constructor() : Interceptor {
    private val _unauthorizedFlow = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val unauthorizedFlow: SharedFlow<Unit> = _unauthorizedFlow.asSharedFlow()

    override fun intercept(chain: Interceptor.Chain): Response {
        val response = chain.proceed(chain.request())
        if (response.code == 401) {
            val path = chain.request().url.encodedPath
            // Do not signal session expiry for the login endpoint itself
            if (!path.endsWith("/api/login")) {
                _unauthorizedFlow.tryEmit(Unit)
            }
        }
        return response
    }
}
