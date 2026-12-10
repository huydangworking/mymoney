package com.huydang.mymoney.ui

import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle

private val tabs = listOf(
    "Tổng quan" to "🏠",
    "Lịch nợ" to "🗓️",
    "Thu chi" to "💸",
    "Dự báo" to "📈",
    "Khác" to "⚙️",
)

@Composable
fun AppRoot(vm: AppViewModel) {
    val pinEnabled by vm.pinEnabled.collectAsStateWithLifecycle()
    val unlocked by vm.unlocked.collectAsStateWithLifecycle()
    val hide by vm.hideAmounts.collectAsStateWithLifecycle()
    val secure by vm.secureScreen.collectAsStateWithLifecycle()

    // Activity luôn bật FLAG_SECURE khi mở; chỉ gỡ nếu người dùng tắt "Chặn chụp màn hình".
    val activity = LocalContext.current as? Activity
    LaunchedEffect(secure) {
        if (secure) {
            activity?.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        } else {
            activity?.window?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        when {
            pinEnabled == null -> Box(Modifier.fillMaxSize())
            pinEnabled == true && !unlocked -> LockScreen(vm)
            else -> CompositionLocalProvider(LocalHide provides hide) { MainScaffold(vm) }
        }
    }
}

@Composable
private fun MainScaffold(vm: AppViewModel) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    Scaffold(
        bottomBar = {
            NavigationBar {
                tabs.forEachIndexed { i, (label, icon) ->
                    NavigationBarItem(
                        selected = tab == i,
                        onClick = { tab = i },
                        icon = { Text(icon, fontSize = 20.sp) },
                        label = { Text(label, maxLines = 1, fontSize = 11.sp) },
                    )
                }
            }
        },
    ) { inner ->
        Box(Modifier.padding(inner).fillMaxSize()) {
            when (tab) {
                0 -> DashboardScreen(vm)
                1 -> DebtScreen(vm)
                2 -> TransactionsScreen(vm)
                3 -> ForecastScreen(vm)
                else -> MoreScreen(vm)
            }
        }
    }
}
