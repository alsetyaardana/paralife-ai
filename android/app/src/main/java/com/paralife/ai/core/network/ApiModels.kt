package com.paralife.ai.core.network

data class LoginRequest(val username: String, val password: String)

data class UserInfo(val id: Int, val username: String)

data class LoginResponse(val csrf_token: String, val user: UserInfo)

// Minimal subset — Gson ignores unknown fields from the full bootstrap payload
data class BootstrapResponse(val csrf_token: String, val user: UserInfo)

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

data class RoutineDto(
    val id: Int?,
    val module: String?,
    val title: String?,
    val description: String?,
    val cadence: String?,
    val days: String?,
    val time_window: String?,
    val estimate_minutes: Int?,
    val status: String?,
    val last_done_date: String?,
)

data class RoutineLogDto(
    val id: Int?,
    val routine_id: Int?,
    val done_date: String?,
    val notes: String?,
)
