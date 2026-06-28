package com.paralife.ai.core.network

data class LoginRequest(val username: String, val password: String)

data class UserInfo(val id: Int, val username: String)

data class LoginResponse(val csrf_token: String, val user: UserInfo)

// Minimal subset — Gson ignores unknown fields from the full bootstrap payload
data class BootstrapResponse(val csrf_token: String, val user: UserInfo)

data class LogoutResponse(val ok: Boolean)
