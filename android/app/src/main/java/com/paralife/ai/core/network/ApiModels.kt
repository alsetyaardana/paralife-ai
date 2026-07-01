package com.paralife.ai.core.network

data class LoginRequest(val username: String, val password: String)

data class UserInfo(val id: Int, val username: String)

data class LoginResponse(val csrf_token: String, val user: UserInfo)

// Minimal subset — Gson ignores unknown fields from the full bootstrap payload
data class BootstrapResponse(
    val csrf_token: String,
    val user: UserInfo,
    val categories: List<CategoryDto>? = null,
)

data class CategoryDto(
    val id: Int?,
    val module: String?,
    val name: String?,
)

data class LogoutResponse(val ok: Boolean)

data class CommandDayResponse(
    val date: String?,
    val today: String?,
    val timeboxes: List<CommandDayItemDto>?,
    val overdue: List<CommandDayItemDto>?,
    val routines: List<RoutineDto>?,
    val routine_logs: List<RoutineLogDto>?,
)

data class CommandDayItemDto(
    val id: Int?,
    val entity_type: String?,
    val module: String?,
    val project_name: String?,
    val activity_type: String?,
    val title: String?,
    val notes: String?,
    val outcome: String?,
    val quadrant: String?,
    val status: String?,
    val progress: Int?,
    val timebox_date: String?,
    val timebox_start: String?,
    val timebox_end: String?,
    val estimate_minutes: Int?,
    val actual_minutes: Int?,
)

data class AreaDto(
    val id: Int?,
    val module: String?,
    val name: String?,
    val purpose: String?,
    val color: String?,
    val status: String?,
    val sort_order: Int?,
)

data class RoutineDto(
    val id: Int?,
    val area_id: Int?,
    val module: String?,
    val title: String?,
    val description: String?,
    val cadence: String?,
    val days: String?,
    val time_window: String?,
    val estimate_minutes: Int?,
    val checklist: String?,
    val status: String?,
    val last_done_date: String?,
    val sort_order: Int?,
)

data class RoutineLogDto(
    val id: Int?,
    val routine_id: Int?,
    val done_date: String?,
    val notes: String?,
)

data class AreasResponse(val areas: List<AreaDto>?)
data class RoutinesResponse(val routines: List<RoutineDto>?)
data class RoutineLogsResponse(val logs: List<RoutineLogDto>?)
data class RoutineCompleteRequest(val done_date: String, val notes: String = "")

data class ProjectsResponse(val projects: List<ProjectDto>?)
data class TasksResponse(val tasks: List<TaskDto>?)
data class ActivitiesResponse(val activities: List<ActivityDto>?)
data class DeleteResponse(val ok: Boolean?)

data class ProjectDto(
    val id: Int?,
    val module: String?,
    val category_id: Int?,
    val name: String?,
    val description: String?,
    val deadline: String?,
    val status: String?,
    val sort_order: Int?,
    val tasks: List<TaskDto>?,
)

data class TaskDto(
    val id: Int?,
    val project_id: Int?,
    val activity_type: String?,
    val title: String?,
    val notes: String?,
    val quadrant: String?,
    val status: String?,
    val progress: Int?,
    val deadline: String?,
    val timebox_date: String?,
    val timebox_start: String?,
    val timebox_end: String?,
    val estimate_minutes: Int?,
    val actual_minutes: Int?,
    val project_name: String?,
    val module: String?,
)

data class ActivityDto(
    val id: Int?,
    val module: String?,
    val category_id: Int?,
    val activity_type: String?,
    val title: String?,
    val notes: String?,
    val outcome: String?,
    val quadrant: String?,
    val status: String?,
    val deadline: String?,
    val timebox_date: String?,
    val timebox_start: String?,
    val timebox_end: String?,
    val estimate_minutes: Int?,
    val actual_minutes: Int?,
)

data class TimeboxesResponse(
    val date: String?,
    val items: List<CommandDayItemDto>?,
)

data class TimeboxPatchRequest(
    val timebox_date: String? = null,
    val timebox_start: String? = null,
    val timebox_end: String? = null,
)

data class TimeboxPatchResponse(val ok: Boolean?)

data class ProjectRequest(
    val module: String,
    val category_id: Int? = null,
    val name: String,
    val description: String = "",
    val deadline: String? = null,
    val status: String = "active",
)

data class TaskRequest(
    val project_id: Int,
    val activity_type: String = "android_task",
    val title: String,
    val notes: String = "",
    val quadrant: String = "Q2",
    val status: String = "todo",
    val progress: Int = 0,
    val deadline: String? = null,
    val timebox_date: String? = null,
    val timebox_start: String? = null,
    val timebox_end: String? = null,
    val estimate_minutes: Int = 0,
    val actual_minutes: Int = 0,
)

data class ActivityRequest(
    val module: String = "workspace",
    val category_id: Int? = null,
    val activity_type: String = "android_activity",
    val title: String,
    val notes: String = "",
    val outcome: String = "",
    val quadrant: String = "Q2",
    val status: String = "todo",
    val deadline: String? = null,
    val timebox_date: String? = null,
    val timebox_start: String? = null,
    val timebox_end: String? = null,
    val estimate_minutes: Int = 0,
    val actual_minutes: Int = 0,
)

data class FocusSessionDto(
    val id: Int?,
    val entity_type: String?,
    val entity_id: Int?,
    val started_at: String?,
    val ended_at: String?,
    val duration_seconds: Int?,
    val note: String?,
    val created_at: String?,
)

data class FocusSessionsResponse(val sessions: List<FocusSessionDto>?)

data class FocusSessionRequest(
    val entity_type: String? = null,
    val entity_id: Int? = null,
    val started_at: String,
    val ended_at: String,
    val duration_seconds: Int,
    val note: String = "",
)

data class AiCaptureRequest(
    val text: String,
    val module: String = "workspace",
)

data class AiCapturedItemDto(
    val entity_type: String?,
    val title: String?,
    val name: String?,
    val notes: String?,
    val description: String?,
    val status: String?,
    val module: String?,
    val category_id: Int?,
    val project_id: Int?,
    val quadrant: String?,
    val estimate_minutes: Int?,
    val timebox_date: String?,
    val timebox_start: String?,
    val timebox_end: String?,
    val activity_type: String?,
    val outcome: String?,
    val entry_type: String?,
    val content: String?,
    val slug: String?,
    val visibility: String?,
    val note_date: String?,
    val actual_minutes: Int?,
    val progress: Int?,
    val deadline: String?,
)

data class AiCaptureResponse(
    val provider: String?,
    val mode: String?,
    val capture_title: String?,
    val summary: String?,
    val confidence: String?,
    val questions: List<String>?,
    val items: List<AiCapturedItemDto>?,
)

// Flat payload for /api/ai/apply — Gson omits null fields automatically
data class AiApplyItemPayload(
    val entity_type: String,
    val title: String? = null,
    val name: String? = null,
    val module: String? = null,
    val category_id: Int? = null,
    val project_id: Int? = null,
    val notes: String? = null,
    val description: String? = null,
    val status: String? = null,
    val quadrant: String? = null,
    val estimate_minutes: Int? = null,
    val actual_minutes: Int? = null,
    val progress: Int? = null,
    val timebox_date: String? = null,
    val timebox_start: String? = null,
    val timebox_end: String? = null,
    val activity_type: String? = null,
    val outcome: String? = null,
    val entry_type: String? = null,
    val content: String? = null,
    val slug: String? = null,
    val visibility: String? = null,
    val note_date: String? = null,
    val deadline: String? = null,
)

data class AiApplyRequest(val items: List<AiApplyItemPayload>)

data class AiApplySavedItemDto(
    val entity_type: String?,
    val id: Int?,
    val title: String?,
)

data class AiApplyResponse(val ok: Boolean?, val created: List<AiApplySavedItemDto>?)

data class SearchResultDto(
    val entity_type: String?,
    val id: Int?,
    val title: String?,
    val subtitle: String?,
    val module: String?,
    val status: String?,
    val project_id: Int?,
    val content: String?,
)

data class SearchResponse(
    val query: String?,
    val total: Int?,
    val results: List<SearchResultDto>?,
)

data class AiSettingsResponse(
    val token_configured: Boolean?,
    val deepseek_configured: Boolean?,
    val gemini_configured: Boolean?,
    val chatgpt_configured: Boolean?,
    val custom_configured: Boolean?,
    val ai_capture_mode: String?,
)

// ---------------------------------------------------------------------------
// Finance (Ardfinance) — /api/ardfinance/*
// amount is always a positive whole-rupiah Long; sign is conveyed by `direction`.
// ---------------------------------------------------------------------------

data class FinanceAccountDto(
    val id: Int?,
    val name: String?,
    val account_type: String?,
    val currency: String?,
    val initial_balance: Long?,
    val balance: Long?,
    val color: String?,
    val is_active: Boolean?,
    val sort_order: Int?,
)

data class FinanceCategoryDto(
    val id: Int?,
    val name: String?,
    val direction: String?,
    val color: String?,
    val is_active: Boolean?,
)

data class FinanceLinkedTransactionDto(
    val id: Int?,
    val direction: String?,
    val account_id: Int?,
    val account_name: String?,
    val amount: Long?,
)

data class FinanceTransactionDto(
    val id: Int?,
    val account_id: Int?,
    val account_name: String?,
    val category_id: Int?,
    val category_name: String?,
    val linked_transaction_id: Int?,
    val linked_transaction: FinanceLinkedTransactionDto?,
    val direction: String?,
    val purpose: String?,
    val status: String?,
    val amount: Long?,
    val description: String?,
    val transaction_date: String?,
    val external_id: String?,
    val is_deleted: Boolean?,
)

data class FinanceTransactionsPageDto(
    val items: List<FinanceTransactionDto>?,
    val total: Int?,
    val page: Int?,
    val page_size: Int?,
    val total_pages: Int?,
)

data class FinanceCategorySummaryDto(
    val category_id: Int?,
    val category_name: String?,
    val direction: String?,
    val total: Long?,
)

data class FinanceSummaryDto(
    val month: String?,
    val account_id: Int?,
    val total_income: Long?,
    val total_expense: Long?,
    val net: Long?,
    val outstanding_receivables: Long?,
    val by_category: List<FinanceCategorySummaryDto>?,
)

// Mirrors backend TransactionCreate — only the fields Quick Expense needs are
// exposed by the domain layer; purpose/status keep the backend's own defaults.
data class CreateExpenseApiRequest(
    val account_id: Int,
    val category_id: Int?,
    val direction: String = "expense",
    val purpose: String = "personal",
    val status: String = "settled",
    val amount: Long,
    val description: String = "",
    val transaction_date: String,
)
