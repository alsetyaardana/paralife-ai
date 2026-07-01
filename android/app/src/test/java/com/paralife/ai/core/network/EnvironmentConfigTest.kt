package com.paralife.ai.core.network

import com.paralife.ai.BuildConfig
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Runs once per product flavor (testLocalDebugUnitTest, testProductionDebugUnitTest, ...)
 * against the real Gradle-generated BuildConfig for that variant.
 */
class EnvironmentConfigTest {

    @Test
    fun baseUrlEndsWithTrailingSlash() {
        assertTrue(
            "BASE_URL must end with '/' for Retrofit: ${BuildConfig.BASE_URL}",
            BuildConfig.BASE_URL.endsWith("/"),
        )
    }

    @Test
    fun baseUrlMatchesActiveFlavor() {
        when (BuildConfig.FLAVOR) {
            "production" -> assertEquals("https://hub.alindra.my.id/", BuildConfig.BASE_URL)
            "local" -> assertEquals("http://127.0.0.1:8380/", BuildConfig.BASE_URL)
            else -> throw AssertionError("Unexpected flavor: ${BuildConfig.FLAVOR}")
        }
    }

    @Test
    fun productionBaseUrlUsesHttps() {
        if (BuildConfig.FLAVOR == "production") {
            assertTrue(BuildConfig.BASE_URL.startsWith("https://"))
        }
    }

    @Test
    fun localBaseUrlRemainsConfigurableAndDoesNotPointAtProduction() {
        if (BuildConfig.FLAVOR == "local") {
            assertTrue(BuildConfig.BASE_URL.contains("127.0.0.1"))
            assertTrue(!BuildConfig.BASE_URL.contains("hub.alindra.my.id"))
        }
    }
}
