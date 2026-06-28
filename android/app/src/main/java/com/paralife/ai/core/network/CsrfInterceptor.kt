package com.paralife.ai.core.network

import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CsrfInterceptor @Inject constructor(
    private val csrfStore: CsrfStore,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (request.method == "GET" || request.method == "HEAD") {
            return chain.proceed(request)
        }
        val token = csrfStore.get()
        val outgoing = if (token.isNotEmpty()) {
            request.newBuilder().header("X-CSRF-Token", token).build()
        } else {
            request
        }
        return chain.proceed(outgoing)
    }
}
