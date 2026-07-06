package com.paralife.ai.core.network

import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Query

interface ParalifApiService {

    @POST("api/login")
    suspend fun login(@Body request: LoginRequest): Response<LoginResponse>

    @GET("api/bootstrap")
    suspend fun bootstrap(): Response<BootstrapResponse>

    @POST("api/logout")
    suspend fun logout(): Response<LogoutResponse>

    @GET("api/command-day")
    suspend fun commandDay(): Response<CommandDayResponse>

    @GET("api/timeboxes")
    suspend fun timeboxes(@Query("date") date: String): Response<TimeboxesResponse>

    @PATCH("api/timeboxes/{entityType}/{itemId}")
    suspend fun patchTimebox(
        @Path("entityType") entityType: String,
        @Path("itemId") itemId: Int,
        @Body request: TimeboxPatchRequest,
    ): Response<TimeboxPatchResponse>

    @GET("api/workspace/projects")
    suspend fun workspaceProjects(): Response<ProjectsResponse>

    @GET("api/workspace/tasks")
    suspend fun workspaceTasks(): Response<TasksResponse>

    @GET("api/workspace/activities")
    suspend fun workspaceActivities(): Response<ActivitiesResponse>

    @POST("api/tasks")
    suspend fun createTask(@Body request: TaskRequest): Response<TaskDto>

    @PUT("api/tasks/{id}")
    suspend fun updateTask(@Path("id") id: Int, @Body request: TaskRequest): Response<TaskDto>

    @DELETE("api/tasks/{id}")
    suspend fun deleteTask(@Path("id") id: Int): Response<DeleteResponse>

    @POST("api/activities")
    suspend fun createActivity(@Body request: ActivityRequest): Response<ActivityDto>

    @PUT("api/activities/{id}")
    suspend fun updateActivity(@Path("id") id: Int, @Body request: ActivityRequest): Response<ActivityDto>

    @GET("api/ardspace/areas")
    suspend fun ardspaceAreas(): Response<AreasResponse>

    @GET("api/ardspace/routines")
    suspend fun ardspaceRoutines(): Response<RoutinesResponse>

    @GET("api/routines/{id}/logs")
    suspend fun routineLogs(@Path("id") id: Int): Response<RoutineLogsResponse>

    @POST("api/routines/{id}/complete")
    suspend fun completeRoutine(@Path("id") id: Int, @Body request: RoutineCompleteRequest): Response<RoutineDto>

    @DELETE("api/routines/{id}/complete")
    suspend fun uncompleteRoutine(@Path("id") id: Int, @Query("date") date: String): Response<RoutineDto>

    @GET("api/focus/sessions")
    suspend fun focusSessions(): Response<FocusSessionsResponse>

    @POST("api/focus/sessions")
    suspend fun createFocusSession(@Body request: FocusSessionRequest): Response<FocusSessionDto>

    @GET("api/search")
    suspend fun search(@Query("q") query: String, @Query("limit") limit: Int = 20): Response<SearchResponse>

    @GET("api/ai/settings")
    suspend fun aiSettings(): Response<AiSettingsResponse>

    @POST("api/ai/capture")
    suspend fun aiCapture(@Body request: AiCaptureRequest): Response<AiCaptureResponse>

    @POST("api/ai/apply")
    suspend fun aiApply(@Body request: AiApplyRequest): Response<AiApplyResponse>

    @GET("api/ardfinance/accounts/")
    suspend fun financeAccounts(): Response<List<FinanceAccountDto>>

    @GET("api/ardfinance/categories/")
    suspend fun financeCategories(@Query("direction") direction: String? = null): Response<List<FinanceCategoryDto>>

    @GET("api/ardfinance/transactions/")
    suspend fun financeTransactions(
        @Query("date_from") dateFrom: String? = null,
        @Query("date_to") dateTo: String? = null,
        @Query("account_id") accountId: Int? = null,
        @Query("page") page: Int = 1,
        @Query("page_size") pageSize: Int = 20,
    ): Response<FinanceTransactionsPageDto>

    @GET("api/ardfinance/summary/")
    suspend fun financeSummary(
        @Query("month") month: String,
        @Query("account_id") accountId: Int? = null,
    ): Response<FinanceSummaryDto>

    @POST("api/ardfinance/transactions/")
    suspend fun createFinanceTransaction(@Body request: CreateExpenseApiRequest): Response<FinanceTransactionDto>
}
