package com.paralife.ai.core.auth

import com.paralife.ai.core.network.CsrfStore
import com.paralife.ai.core.network.LoginRequest
import com.paralife.ai.core.network.ParalifApiService
import com.paralife.ai.core.network.PersistentCookieJar
import com.paralife.ai.core.network.UnauthorizedInterceptor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthRepository @Inject constructor(
    private val api: ParalifApiService,
    private val cookieJar: PersistentCookieJar,
    private val csrfStore: CsrfStore,
    unauthorizedInterceptor: UnauthorizedInterceptor,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val _authState = MutableStateFlow<AuthState>(AuthState.Loading)
    val authState: StateFlow<AuthState> = _authState.asStateFlow()

    init {
        scope.launch {
            unauthorizedInterceptor.unauthorizedFlow.collect {
                handleSessionExpired()
            }
        }
    }

    suspend fun checkSession() {
        _authState.value = AuthState.Loading
        try {
            val response = api.bootstrap()
            if (response.isSuccessful) {
                val body = response.body()!!
                csrfStore.set(body.csrf_token)
                _authState.value = AuthState.Authenticated(body.user.username)
            } else {
                _authState.value = AuthState.Unauthenticated
            }
        } catch (_: Exception) {
            _authState.value = AuthState.Unauthenticated
        }
    }

    suspend fun login(username: String, password: String) {
        _authState.value = AuthState.Loading
        try {
            val response = api.login(LoginRequest(username, password))
            if (response.isSuccessful) {
                val body = response.body()!!
                csrfStore.set(body.csrf_token)
                _authState.value = AuthState.Authenticated(body.user.username)
            } else {
                val message = when (response.code()) {
                    401 -> "Username atau password salah."
                    429 -> "Terlalu banyak percobaan. Coba lagi nanti."
                    else -> "Login gagal. Coba lagi."
                }
                _authState.value = AuthState.Error(message)
            }
        } catch (_: Exception) {
            _authState.value = AuthState.Error("Tidak dapat terhubung ke server.")
        }
    }

    suspend fun logout() {
        try { api.logout() } catch (_: Exception) { /* best effort */ }
        cookieJar.clearAll()
        csrfStore.clear()
        _authState.value = AuthState.Unauthenticated
    }

    private fun handleSessionExpired() {
        cookieJar.clearAll()
        csrfStore.clear()
        _authState.value = AuthState.Unauthenticated
    }
}
