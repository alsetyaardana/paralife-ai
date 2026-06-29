package com.paralife.ai.feature.tasks

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowBack
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.paralife.ai.core.designsystem.TcError
import com.paralife.ai.core.designsystem.TcOnTertiaryFixedVariant
import com.paralife.ai.core.designsystem.TcOutlineVariant
import com.paralife.ai.core.designsystem.component.ParalifCard
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TasksScreen(
    viewModel: TasksViewModel = hiltViewModel(),
    onNavigateSearch: () -> Unit = {},
) {
    val state by viewModel.uiState.collectAsState()
    LaunchedEffect(Unit) { viewModel.refresh() }
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(
            title = "Tasks",
            actions = {
                IconButton(onClick = onNavigateSearch) {
                    Icon(Icons.Outlined.Search, contentDescription = "Cari")
                }
            },
        )
        when (val value = state) {
            TasksUiState.Loading -> Loading()
            is TasksUiState.Error -> ErrorState(value.message, viewModel::refresh)
            is TasksUiState.Content -> {
                val project = value.selectedProjectId?.let { id -> value.data.projects.firstOrNull { it.id == id } }
                PullToRefreshBox(
                    isRefreshing = value.isRefreshing,
                    onRefresh = viewModel::refresh,
                    modifier = Modifier.fillMaxSize(),
                ) {
                    if (project == null) {
                        TasksList(value, viewModel)
                    } else {
                        ProjectDetail(project, value, viewModel)
                    }
                }
                value.taskForm?.let {
                    val projectName = value.data.projects.firstOrNull { project -> project.id == it.projectId }?.title.orEmpty()
                    TaskDialog(it, projectName, value.saving, viewModel::dismissForms, viewModel::saveTask)
                }
                value.activityForm?.let { ActivityDialog(it, value.saving, viewModel::dismissForms, viewModel::saveActivity) }
                value.deleteCandidate?.let { DeleteDialog(it, viewModel::dismissForms, viewModel::deleteTask) }
            }
        }
    }
}

@Composable private fun Loading() {
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator()
    }
}

@Composable private fun ErrorState(message: String, onRefresh: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        ParalifEmptyPlaceholder(message = message)
        IconButton(onClick = onRefresh) { Icon(Icons.Outlined.Refresh, contentDescription = "Muat ulang") }
    }
}

@Composable private fun TasksList(state: TasksUiState.Content, viewModel: TasksViewModel) {
    val projects = state.data.projects.filter { it.module == state.moduleFilter && (state.statusFilter == "all" || it.status == state.statusFilter) }
    val activities = state.data.activities.filter {
        it.module == state.moduleFilter && when (state.statusFilter) {
            "active" -> it.status in listOf("todo", "doing", "pending")
            "all" -> true
            else -> it.status == state.statusFilter
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        HeaderActions(onRefresh = viewModel::refresh, onNewActivity = viewModel::openNewActivity)
        Segmented(state.moduleFilter, listOf("workspace" to "Kerja", "ardspace" to "Pribadi"), viewModel::setModuleFilter)
        Segmented(state.statusFilter, listOf("active" to "Aktif", "done" to "Selesai", "archived" to "Arsip", "all" to "Semua"), viewModel::setStatusFilter)
        state.message?.let { Message(it) }
        SectionTitle("Projects")
        if (projects.isEmpty()) ParalifEmptyPlaceholder("Belum ada project.") else projects.forEach { ProjectRow(it, onClick = { viewModel.openProject(it.id) }) }
        SectionTitle("Standalone Activities")
        if (activities.isEmpty()) Text("Belum ada activity.", color = MaterialTheme.colorScheme.onSurfaceVariant) else activities.forEach { ActivityRow(it, onEdit = { viewModel.openEditActivity(it) }) }
        Spacer(Modifier.height(80.dp))
    }
}

@Composable private fun ProjectDetail(project: ProjectUi, state: TasksUiState.Content, viewModel: TasksViewModel) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = viewModel::closeProject) { Icon(Icons.Outlined.ArrowBack, contentDescription = "Kembali") }
            Column(Modifier.weight(1f)) {
                Text(project.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text("${project.status} - deadline ${project.deadline.ifBlank { "-" }}", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            IconButton(onClick = viewModel::refresh) { Icon(Icons.Outlined.Refresh, contentDescription = "Muat ulang") }
        }
        ParalifCard {
            Text("Progress ${project.progress}%", fontWeight = FontWeight.SemiBold)
            LinearProgressIndicator(progress = { project.progress / 100f }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        }
        state.message?.let { Message(it) }
        Button(onClick = { viewModel.openNewTask(project.id) }, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Outlined.Add, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("Tambah Task")
        }
        TaskSection("Active Tasks", project.activeTasks, viewModel)
        TaskSection("Overdue Tasks", project.overdueTasks, viewModel, overdue = true)
        TaskSection("Completed Tasks", project.completedTasks, viewModel)
        Spacer(Modifier.height(80.dp))
    }
}

@Composable private fun HeaderActions(onRefresh: () -> Unit, onNewActivity: () -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Projects & Activities", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Row {
            IconButton(onClick = onRefresh) { Icon(Icons.Outlined.Refresh, contentDescription = "Muat ulang") }
            FloatingActionButton(onClick = onNewActivity, modifier = Modifier.height(48.dp).width(48.dp)) { Icon(Icons.Outlined.Add, contentDescription = "Activity baru") }
        }
    }
}

@Composable private fun Segmented(selected: String, options: List<Pair<String, String>>, onSelect: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerLow, RoundedCornerShape(12.dp)).padding(4.dp)) {
        options.forEach { (value, label) ->
            val active = selected == value
            Text(
                label,
                modifier = Modifier.weight(1f).background(if (active) MaterialTheme.colorScheme.surfaceContainerLowest else Color.Transparent, RoundedCornerShape(8.dp)).clickable { onSelect(value) }.padding(vertical = 10.dp),
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
            )
        }
    }
}

@Composable private fun ProjectRow(project: ProjectUi, onClick: () -> Unit) {
    ParalifCard(onClick = onClick) {
        Text(project.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text("${project.status} - ${project.activeTasks.size} aktif - ${project.overdueTasks.size} overdue", color = MaterialTheme.colorScheme.onSurfaceVariant)
        LinearProgressIndicator(progress = { project.progress / 100f }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
    }
}

@Composable private fun TaskSection(title: String, tasks: List<TaskUi>, viewModel: TasksViewModel, overdue: Boolean = false) {
    SectionTitle(title)
    if (tasks.isEmpty()) {
        Text("Kosong", color = MaterialTheme.colorScheme.onSurfaceVariant)
    } else {
        tasks.forEach { TaskRow(it, viewModel, overdue) }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable private fun TaskRow(task: TaskUi, viewModel: TasksViewModel, overdue: Boolean) {
    var showMenu by remember { mutableStateOf(false) }
    ParalifCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.weight(1f)) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .combinedClickable(onClick = {}, onLongClick = { showMenu = true })
                        .padding(vertical = 4.dp),
                ) {
                    Text(task.title, fontWeight = FontWeight.SemiBold, color = if (overdue) TcError else MaterialTheme.colorScheme.primary)
                    Text("${task.quadrant} - ${task.status} - deadline ${task.deadline.ifBlank { "-" }}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Timebox ${task.timeboxDate.ifBlank { "-" }} ${task.timeboxStart}${if (task.timeboxEnd.isNotBlank()) "-${task.timeboxEnd}" else ""}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                DropdownMenu(expanded = showMenu, onDismissRequest = { showMenu = false }) {
                    DropdownMenuItem(
                        text = { Text("Edit") },
                        leadingIcon = { Icon(Icons.Outlined.Edit, contentDescription = null) },
                        onClick = { showMenu = false; viewModel.openEditTask(task) },
                    )
                    DropdownMenuItem(
                        text = { Text(if (task.status == "done") "Aktifkan Kembali" else "Tandai Selesai") },
                        onClick = { showMenu = false; viewModel.updateTaskStatus(task, if (task.status == "done") "todo" else "done") },
                    )
                }
            }
            IconButton(onClick = { viewModel.updateTaskStatus(task, if (task.status == "done") "todo" else "done") }) { Text(if (task.status == "done") "Undo" else "Done") }
            IconButton(onClick = { viewModel.openEditTask(task) }) { Icon(Icons.Outlined.Edit, contentDescription = "Edit") }
            IconButton(onClick = { viewModel.confirmDelete(task) }) { Icon(Icons.Outlined.Delete, contentDescription = "Hapus") }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable private fun ActivityRow(activity: ActivityUi, onEdit: () -> Unit) {
    var showMenu by remember { mutableStateOf(false) }
    ParalifCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.weight(1f)) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .combinedClickable(onClick = {}, onLongClick = { showMenu = true })
                        .padding(vertical = 4.dp),
                ) {
                    Text(activity.title, fontWeight = FontWeight.SemiBold, color = TcOnTertiaryFixedVariant)
                    Text("Activity - ${activity.quadrant} - ${activity.status} - deadline ${activity.deadline.ifBlank { "-" }}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Timebox ${activity.timeboxDate.ifBlank { "-" }} ${activity.timeboxStart}${if (activity.timeboxEnd.isNotBlank()) "-${activity.timeboxEnd}" else ""}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                DropdownMenu(expanded = showMenu, onDismissRequest = { showMenu = false }) {
                    DropdownMenuItem(
                        text = { Text("Edit") },
                        leadingIcon = { Icon(Icons.Outlined.Edit, contentDescription = null) },
                        onClick = { showMenu = false; onEdit() },
                    )
                }
            }
            IconButton(onClick = onEdit) { Icon(Icons.Outlined.Edit, contentDescription = "Edit") }
        }
    }
}

@Composable private fun SectionTitle(text: String) {
    Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
}

@Composable private fun Message(text: String) {
    Text(text, modifier = Modifier.fillMaxWidth().background(TcOutlineVariant, RoundedCornerShape(8.dp)).padding(10.dp), color = MaterialTheme.colorScheme.primary)
}

@Composable private fun TaskDialog(initial: TaskForm, projectName: String, saving: Boolean, onDismiss: () -> Unit, onSave: (TaskForm) -> Unit) {
    var form by remember(initial) { mutableStateOf(initial) }
    var showErrors by remember(initial) { mutableStateOf(false) }
    FormDialog(
        onDismissRequest = onDismiss,
        title = if (form.id == null) "Tambah Task" else "Edit Task",
        saving = saving,
        onCancel = onDismiss,
        onSave = {
            showErrors = true
            if (form.title.trim().isNotBlank()) onSave(form)
        },
    ) {
        TaskFormFields(form, projectName, showErrors, onChange = { form = it })
    }
}

@Composable private fun ActivityDialog(initial: ActivityForm, saving: Boolean, onDismiss: () -> Unit, onSave: (ActivityForm) -> Unit) {
    var form by remember(initial) { mutableStateOf(initial) }
    var showErrors by remember(initial) { mutableStateOf(false) }
    FormDialog(
        onDismissRequest = onDismiss,
        title = if (form.id == null) "Tambah Activity" else "Edit Activity",
        saving = saving,
        onCancel = onDismiss,
        onSave = {
            showErrors = true
            if (form.title.trim().isNotBlank()) onSave(form)
        },
    ) {
        ActivityFormFields(form, showErrors, onChange = { form = it })
    }
}

@Composable private fun FormDialog(
    onDismissRequest: () -> Unit,
    title: String,
    saving: Boolean,
    onCancel: () -> Unit,
    onSave: () -> Unit,
    content: @Composable () -> Unit,
) {
    AlertDialog(
        modifier = Modifier.imePadding().navigationBarsPadding(),
        onDismissRequest = onDismissRequest,
        title = { Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .fillMaxHeight(0.72f)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                content()
            }
        },
        dismissButton = { TextButton(enabled = !saving, onClick = onCancel) { Text("Batal") } },
        confirmButton = {
            Button(
                enabled = !saving,
                onClick = onSave,
                contentPadding = PaddingValues(horizontal = 22.dp, vertical = 12.dp),
            ) {
                if (saving) {
                    CircularProgressIndicator(modifier = Modifier.height(18.dp).width(18.dp), strokeWidth = 2.dp)
                } else {
                    Text("Simpan")
                }
            }
        },
    )
}

@Composable private fun TaskFormFields(form: TaskForm, projectName: String, showErrors: Boolean, onChange: (TaskForm) -> Unit) {
    Field("Judul task", form.title, required = true, isError = showErrors && form.title.trim().isBlank(), errorText = "Judul wajib diisi.") { onChange(form.copy(title = it)) }
    Field("Project", projectName.ifBlank { "Project #${form.projectId}" }, enabled = false) {}
    SelectorField("Status", form.status, listOf("todo", "doing", "pending", "done")) { onChange(form.copy(status = it)) }
    DateField("Deadline", form.deadline) { onChange(form.copy(deadline = it)) }
    SelectorField("Quadrant", form.quadrant, listOf("Q1", "Q2", "Q3", "Q4")) { onChange(form.copy(quadrant = it)) }
    Field("Progress", form.progress, keyboardType = KeyboardType.Number, supportingText = "0-100") { onChange(form.copy(progress = it.filter(Char::isDigit).take(3))) }
    FormSection("Timebox") {
        DateField("Tanggal timebox", form.timeboxDate) { onChange(form.copy(timeboxDate = it)) }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Field("Mulai", form.timeboxStart, Modifier.weight(1f), supportingText = "HH:MM") { onChange(form.copy(timeboxStart = it)) }
            Field("Selesai", form.timeboxEnd, Modifier.weight(1f), supportingText = "HH:MM") { onChange(form.copy(timeboxEnd = it)) }
        }
        Field("Estimasi menit", form.estimateMinutes, keyboardType = KeyboardType.Number) { onChange(form.copy(estimateMinutes = it.filter(Char::isDigit))) }
    }
    FormSection("Detail tambahan") {
        Field("Notes", form.notes, singleLine = false) { onChange(form.copy(notes = it)) }
    }
}

@Composable private fun ActivityFormFields(form: ActivityForm, showErrors: Boolean, onChange: (ActivityForm) -> Unit) {
    Field("Judul activity", form.title, required = true, isError = showErrors && form.title.trim().isBlank(), errorText = "Judul wajib diisi.") { onChange(form.copy(title = it)) }
    SelectorField("Status", form.status, listOf("todo", "doing", "pending", "done")) { onChange(form.copy(status = it)) }
    SelectorField("Quadrant", form.quadrant, listOf("Q1", "Q2", "Q3", "Q4")) { onChange(form.copy(quadrant = it)) }
    DateField("Deadline", form.deadline) { onChange(form.copy(deadline = it)) }
    FormSection("Detail tambahan") {
        Field("Notes", form.notes, singleLine = false) { onChange(form.copy(notes = it)) }
        Field("Outcome", form.outcome, singleLine = false) { onChange(form.copy(outcome = it)) }
    }
    FormSection("Timebox") {
        DateField("Tanggal timebox", form.timeboxDate) { onChange(form.copy(timeboxDate = it)) }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Field("Mulai", form.timeboxStart, Modifier.weight(1f), supportingText = "HH:MM") { onChange(form.copy(timeboxStart = it)) }
            Field("Selesai", form.timeboxEnd, Modifier.weight(1f), supportingText = "HH:MM") { onChange(form.copy(timeboxEnd = it)) }
        }
        Field("Estimasi menit", form.estimateMinutes, keyboardType = KeyboardType.Number) { onChange(form.copy(estimateMinutes = it.filter(Char::isDigit))) }
    }
}

@Composable private fun FormSection(title: String, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
        content()
    }
}

@Composable private fun Field(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    required: Boolean = false,
    isError: Boolean = false,
    errorText: String? = null,
    supportingText: String? = null,
    singleLine: Boolean = true,
    keyboardType: KeyboardType = KeyboardType.Text,
    onChange: (String) -> Unit,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(if (required) "$label *" else label) },
        modifier = modifier.fillMaxWidth().sizeIn(minHeight = 56.dp),
        enabled = enabled,
        isError = isError,
        supportingText = {
            when {
                isError && errorText != null -> Text(errorText)
                supportingText != null -> Text(supportingText)
            }
        },
        singleLine = singleLine,
        minLines = if (singleLine) 1 else 3,
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun SelectorField(label: String, selected: String, options: List<String>, onSelect: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = selected,
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier.menuAnchor().fillMaxWidth(),
            singleLine = true,
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(option) },
                    onClick = {
                        onSelect(option)
                        expanded = false
                    },
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun DateField(label: String, value: String, onChange: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val selectedDate = remember(value) { value.toLocalDateOrNull() }
    val datePickerState = rememberDatePickerState(initialSelectedDateMillis = selectedDate?.toEpochMillis())
    OutlinedTextField(
        value = value,
        onValueChange = {},
        readOnly = true,
        label = { Text(label) },
        modifier = Modifier.fillMaxWidth().clickable { open = true },
        trailingIcon = {
            IconButton(onClick = { open = true }) {
                Icon(Icons.Outlined.CalendarMonth, contentDescription = "Pilih tanggal")
            }
        },
        supportingText = { Text("YYYY-MM-DD") },
        singleLine = true,
    )
    if (open) {
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = {
                TextButton(onClick = {
                    datePickerState.selectedDateMillis?.let { millis -> onChange(millis.toLocalDateString()) }
                    open = false
                }) { Text("Pilih") }
            },
            dismissButton = {
                Row {
                    TextButton(onClick = {
                        onChange("")
                        open = false
                    }) { Text("Kosongkan") }
                    TextButton(onClick = { open = false }) { Text("Batal") }
                }
            },
        ) {
            DatePicker(state = datePickerState)
        }
    }
}

@Composable private fun DeleteDialog(task: TaskUi, onDismiss: () -> Unit, onDelete: (TaskUi) -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Hapus task?") },
        text = { Text("Task \"${task.title}\" akan dihapus permanen.") },
        confirmButton = {
            Button(
                onClick = { onDelete(task) },
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
            ) { Text("Hapus") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Batal") } },
    )
}

private fun String.toLocalDateOrNull(): LocalDate? = runCatching { LocalDate.parse(this) }.getOrNull()
private fun LocalDate.toEpochMillis(): Long = atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli()
private fun Long.toLocalDateString(): String = Instant.ofEpochMilli(this).atZone(ZoneOffset.UTC).toLocalDate().toString()
