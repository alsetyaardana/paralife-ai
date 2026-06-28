package com.paralife.ai.core.auth

sealed class AuthState {
    data object Loading : AuthState()
    data class Authenticated(val username: String) : AuthState()
    data object Unauthenticated : AuthState()
    data class Error(val message: String) : AuthState()
}
