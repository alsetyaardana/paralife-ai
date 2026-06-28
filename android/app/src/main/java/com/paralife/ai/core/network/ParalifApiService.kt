package com.paralife.ai.core.network

import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface ParalifApiService {

    @POST("api/login")
    suspend fun login(@Body request: LoginRequest): Response<LoginResponse>

    @GET("api/bootstrap")
    suspend fun bootstrap(): Response<BootstrapResponse>

    @POST("api/logout")
    suspend fun logout(): Response<LogoutResponse>

    @GET("api/command-day")
    suspend fun commandDay(): Response<CommandDayResponse>
}
