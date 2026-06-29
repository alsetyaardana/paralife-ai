package com.paralife.ai.core.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.paralife.ai.core.auth.AuthState
import com.paralife.ai.core.auth.AuthViewModel
import com.paralife.ai.core.designsystem.component.ParalifBottomNav
import com.paralife.ai.core.designsystem.component.ParalifLoadingPlaceholder
import com.paralife.ai.feature.auth.LoginScreen
import com.paralife.ai.feature.capture.CaptureScreen
import com.paralife.ai.feature.finance.FinanceScreen
import com.paralife.ai.feature.focus.FocusScreen
import com.paralife.ai.feature.more.MoreScreen
import com.paralife.ai.feature.planner.PlannerScreen
import com.paralife.ai.feature.routines.RoutinesScreen
import com.paralife.ai.feature.search.SearchScreen
import com.paralife.ai.feature.tasks.TasksScreen
import com.paralife.ai.feature.today.TodayScreen

@Composable
fun ParalifNavGraph() {
    val authViewModel: AuthViewModel = hiltViewModel()
    val authState by authViewModel.authState.collectAsState()

    when (val state = authState) {
        is AuthState.Loading -> ParalifLoadingPlaceholder()

        is AuthState.Unauthenticated,
        is AuthState.Error -> LoginScreen(
            authState = authState,
            onLogin = authViewModel::login,
        )

        is AuthState.Authenticated -> MainGraph(
            username = state.username,
            onLogout = authViewModel::logout,
        )
    }
}

@Composable
private fun MainGraph(username: String, onLogout: () -> Unit) {
    val navController = rememberNavController()
    val currentBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = currentBackStackEntry?.destination?.route

    val navigateTo: (String) -> Unit = { route ->
        navController.navigate(route)
    }

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        bottomBar = {
            ParalifBottomNav(
                destinations = TopLevelDestination.entries,
                currentRoute = currentRoute,
                onNavigate = { destination ->
                    navController.navigate(destination.route) {
                        popUpTo(navController.graph.findStartDestination().id) {
                            saveState = true
                        }
                        launchSingleTop = true
                        restoreState = true
                    }
                },
            )
        },
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = TopLevelDestination.TODAY.route,
            modifier = Modifier.padding(innerPadding),
        ) {
            composable(TopLevelDestination.TODAY.route) {
                TodayScreen(onNavigateSearch = { navigateTo("search") })
            }
            composable(TopLevelDestination.CAPTURE.route) { CaptureScreen() }
            composable(TopLevelDestination.TASKS.route) {
                TasksScreen(onNavigateSearch = { navigateTo("search") })
            }
            composable(TopLevelDestination.FINANCE.route) { FinanceScreen() }
            composable(TopLevelDestination.MORE.route) {
                MoreScreen(
                    username = username,
                    onLogout = onLogout,
                    onNavigatePlanner = { navigateTo("planner") },
                    onNavigateRoutines = { navigateTo("routines") },
                    onNavigateFocus = { navigateTo("focus") },
                    onNavigateSearch = { navigateTo("search") },
                )
            }
            composable("planner") {
                PlannerScreen(onBack = { navController.popBackStack() })
            }
            composable("routines") {
                RoutinesScreen(onBack = { navController.popBackStack() })
            }
            composable("focus") {
                FocusScreen(onBack = { navController.popBackStack() })
            }
            composable("search") {
                SearchScreen(
                    onBack = { navController.popBackStack() },
                    onNavigateTasks = {
                        navController.popBackStack()
                        navController.navigate(TopLevelDestination.TASKS.route) {
                            popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                            launchSingleTop = true
                            restoreState = false
                        }
                    },
                    onNavigateRoutines = {
                        navController.popBackStack()
                        navigateTo("routines")
                    },
                )
            }
        }
    }
}
