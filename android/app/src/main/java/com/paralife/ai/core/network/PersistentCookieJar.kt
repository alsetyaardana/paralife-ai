package com.paralife.ai.core.network

import android.content.Context
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import dagger.hilt.android.qualifiers.ApplicationContext
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PersistentCookieJar @Inject constructor(
    @ApplicationContext context: Context,
) : CookieJar {

    private val prefs = context.getSharedPreferences("paralife_cookies", Context.MODE_PRIVATE)
    private val gson = Gson()
    private val cache = mutableMapOf<String, MutableList<Cookie>>()
    private val listType = object : TypeToken<List<SerializableCookie>>() {}.type

    init {
        prefs.all.forEach { (host, json) ->
            if (json is String) {
                runCatching {
                    val list: List<SerializableCookie> = gson.fromJson(json, listType)
                    cache[host] = list.map { it.toCookie() }.toMutableList()
                }
            }
        }
    }

    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val host = url.host
        val current = cache.getOrPut(host) { mutableListOf() }
        cookies.forEach { incoming ->
            current.removeAll { it.name == incoming.name && it.path == incoming.path }
            current.add(incoming)
        }
        persist(host, current)
    }

    // Native app: Secure attribute is not enforced for HTTP — this is intentional.
    // The backend issues Secure cookies; OkHttp's default CookieJar would drop them
    // over HTTP. We preserve them here for local dev (HTTP) and prod (HTTPS) alike.
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val host = url.host
        val cookies = cache[host] ?: return emptyList()
        val now = System.currentTimeMillis()
        val valid = cookies.filter { !it.persistent || it.expiresAt > now }
        if (valid.size != cookies.size) {
            cache[host] = valid.toMutableList()
            persist(host, valid)
        }
        return valid
    }

    fun clearAll() {
        cache.clear()
        prefs.edit().clear().apply()
    }

    private fun persist(host: String, cookies: List<Cookie>) {
        val serialized = cookies.map { SerializableCookie.from(it) }
        prefs.edit().putString(host, gson.toJson(serialized)).apply()
    }
}
