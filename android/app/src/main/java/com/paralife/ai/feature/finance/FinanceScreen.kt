package com.paralife.ai.feature.finance

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.paralife.ai.core.designsystem.component.ParalifEmptyPlaceholder
import com.paralife.ai.core.designsystem.component.ParalifTopBar

// Stitch reference: design/stitch/android/keuangan_paralife/
// Ardfinance domain — isolated from workspace/ardspace data.
@Composable
fun FinanceScreen() {
    Column(modifier = Modifier.fillMaxSize()) {
        ParalifTopBar(title = "Finance")
        ParalifEmptyPlaceholder(
            message = "Ringkasan keuangan, transaksi, dan Quick Expense.",
            modifier = Modifier.padding(top = 24.dp),
        )
    }
}
