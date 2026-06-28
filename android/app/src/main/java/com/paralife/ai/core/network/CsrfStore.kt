package com.paralife.ai.core.network

import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CsrfStore @Inject constructor() {
    @Volatile private var token: String = ""

    fun set(token: String) { this.token = token }
    fun get(): String = token
    fun clear() { token = "" }
}
