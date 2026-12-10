package com.huydang.mymoney.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

enum class PinMode { SETUP, CHANGE, DISABLE }

/** Bàn phím số nhập PIN (4-8 số), bấm OK để xác nhận. */
@Composable
fun PinPad(
    title: String,
    error: String?,
    enabled: Boolean = true,
    onCancel: (() -> Unit)? = null,
    onSubmit: (String) -> Unit,
) {
    var pin by remember { mutableStateOf("") }
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(title, style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(16.dp))
        Text(
            if (pin.isEmpty()) "· · · ·" else "● ".repeat(pin.length).trim(),
            style = MaterialTheme.typography.headlineMedium,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            error ?: " ",
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
        Spacer(Modifier.height(16.dp))
        val keys = listOf(
            listOf("1", "2", "3"),
            listOf("4", "5", "6"),
            listOf("7", "8", "9"),
            listOf("⌫", "0", "OK"),
        )
        keys.forEach { rowKeys ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                rowKeys.forEach { k ->
                    FilledTonalButton(
                        enabled = enabled,
                        onClick = {
                            when (k) {
                                "⌫" -> pin = pin.dropLast(1)
                                "OK" -> if (pin.length >= 4) {
                                    val p = pin
                                    pin = ""
                                    onSubmit(p)
                                }
                                else -> if (pin.length < 8) pin += k
                            }
                        },
                        modifier = Modifier.size(width = 88.dp, height = 60.dp),
                    ) { Text(k, style = MaterialTheme.typography.titleLarge) }
                }
            }
            Spacer(Modifier.height(12.dp))
        }
        if (onCancel != null) {
            TextButton(onClick = onCancel) { Text("Hủy") }
        }
    }
}

@Composable
fun LockScreen(vm: AppViewModel) {
    val wrong by vm.wrongCount.collectAsStateWithLifecycle()
    val until by vm.lockoutUntil.collectAsStateWithLifecycle()
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }

    LaunchedEffect(until) {
        while (System.currentTimeMillis() < until) {
            now = System.currentTimeMillis()
            delay(500)
        }
        now = System.currentTimeMillis()
    }

    val lockedOut = now < until
    val seconds = ((until - now) / 1000 + 1).coerceAtLeast(0)
    val error = when {
        lockedOut -> "Sai nhiều lần, thử lại sau $seconds giây"
        wrong > 0 -> "Sai mã PIN"
        else -> null
    }
    PinPad(
        title = "Nhập mã PIN",
        error = error,
        enabled = !lockedOut,
        onSubmit = { vm.unlock(it) },
    )
}

/** Quy trình đặt / đổi / tắt PIN trong một hộp thoại toàn màn hình. */
@Composable
fun PinFlowDialog(mode: PinMode, vm: AppViewModel, onClose: () -> Unit) {
    // step 0 = nhập PIN hiện tại, 1 = nhập PIN mới, 2 = nhập lại PIN mới
    var step by remember { mutableIntStateOf(if (mode == PinMode.SETUP) 1 else 0) }
    var first by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            key(step) {
                PinPad(
                    title = when (step) {
                        0 -> "Nhập mã PIN hiện tại"
                        1 -> "Nhập mã PIN mới (4-8 số)"
                        else -> "Nhập lại mã PIN mới"
                    },
                    error = error,
                    onCancel = onClose,
                    onSubmit = { pin ->
                        when (step) {
                            0 -> scope.launch {
                                if (vm.verifyPin(pin)) {
                                    error = null
                                    if (mode == PinMode.DISABLE) {
                                        vm.clearPin()
                                        onClose()
                                    } else {
                                        step = 1
                                    }
                                } else {
                                    error = "Sai mã PIN"
                                }
                            }
                            1 -> {
                                first = pin
                                error = null
                                step = 2
                            }
                            else -> {
                                if (pin == first) {
                                    vm.setPin(pin)
                                    onClose()
                                } else {
                                    error = "Mã nhập lại không khớp, thử lại"
                                    step = 1
                                }
                            }
                        }
                    },
                )
            }
        }
    }
}
