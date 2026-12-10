package com.huydang.mymoney.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.huydang.mymoney.data.Subscription
import com.huydang.mymoney.util.Fmt

@Composable
fun MoreScreen(vm: AppViewModel) {
    val subs by vm.subscriptions.collectAsStateWithLifecycle()
    val hide by vm.hideAmounts.collectAsStateWithLifecycle()
    val secure by vm.secureScreen.collectAsStateWithLifecycle()
    val pinEnabled by vm.pinEnabled.collectAsStateWithLifecycle()

    var editSub by remember { mutableStateOf<Subscription?>(null) }
    var pinMode by remember { mutableStateOf<PinMode?>(null) }
    var confirmSeed by remember { mutableStateOf(false) }
    var confirmWipe by remember { mutableStateOf(false) }

    val perMonth = subs.sumOf { it.amount / it.periodMonths.coerceAtLeast(1) }
    val perYear = subs.sumOf { it.amount * 12 / it.periodMonths.coerceAtLeast(1) }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // ---- Gia hạn phần mềm ----
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SectionTitle("Gia hạn phần mềm sử dụng", Modifier.weight(1f))
                TextButton(onClick = {
                    editSub = Subscription(name = "", amount = 0, nextDay = Fmt.today() + 30)
                }) { Text("+ Thêm") }
            }
        }
        if (subs.isNotEmpty()) {
            item {
                Card {
                    Column(Modifier.padding(16.dp)) {
                        StatLine("Chi phí quy ra mỗi tháng", moneyText(perMonth))
                        StatLine("Chi phí mỗi năm", moneyText(perYear))
                    }
                }
            }
        }
        items(subs, key = { "sub${it.id}" }) { s ->
            val days = Fmt.daysUntil(s.nextDay)
            Card(Modifier.fillMaxWidth().clickable { editSub = s }) {
                Column(Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(s.name, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold)
                            Text(
                                "Gia hạn ${Fmt.date(s.nextDay)} • ${Fmt.dueLabel(s.nextDay)} • mỗi ${s.periodMonths} tháng",
                                style = MaterialTheme.typography.bodySmall,
                                color = if (days <= 30) MaterialTheme.colorScheme.error
                                else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                        Text(moneyText(s.amount), fontWeight = FontWeight.SemiBold)
                    }
                    if (days <= 30) {
                        TextButton(onClick = { vm.renewSubscription(s) }) { Text("Đã gia hạn, dời sang kỳ sau") }
                    }
                }
            }
        }
        if (subs.isEmpty()) {
            item { Text("Chưa có mục nào.", style = MaterialTheme.typography.bodyMedium) }
        }

        // ---- Bảo mật ----
        item { SectionTitle("Bảo mật") }
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Ẩn số dư")
                            Text("Hiện •••••• thay cho số tiền trong toàn app", style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = hide, onCheckedChange = { vm.setHide(it) })
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Chặn chụp màn hình")
                            Text(
                                "Ẩn nội dung app trong màn hình đa nhiệm và không cho chụp ảnh màn hình",
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                        Switch(checked = secure, onCheckedChange = { vm.setSecure(it) })
                    }
                    if (pinEnabled == true) {
                        Text("Mã PIN: đang bật. App tự khóa mỗi khi bạn thoát ra.", style = MaterialTheme.typography.bodyMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { pinMode = PinMode.CHANGE }) { Text("Đổi PIN") }
                            OutlinedButton(onClick = { pinMode = PinMode.DISABLE }) { Text("Tắt PIN") }
                        }
                    } else {
                        Text("Mã PIN: chưa bật.", style = MaterialTheme.typography.bodyMedium)
                        Button(onClick = { pinMode = PinMode.SETUP }) { Text("Đặt mã PIN") }
                    }
                    Text(
                        "Lưu ý: PIN khóa việc mở app, dữ liệu vẫn lưu trên máy bạn và không gửi đi đâu. " +
                            "Nếu quên PIN, cách duy nhất là xóa dữ liệu app trong Cài đặt Android (mất hết dữ liệu).",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }

        // ---- Dữ liệu ----
        item { SectionTitle("Dữ liệu") }
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { confirmSeed = true }) { Text("Nạp dữ liệu từ bảng cũ") }
                    TextButton(onClick = { confirmWipe = true }) {
                        Text("Xóa toàn bộ dữ liệu", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }

    editSub?.let { s ->
        SubscriptionDialog(
            initial = s,
            onSave = { vm.saveSubscription(it) },
            onDelete = if (s.id != 0L) ({ vm.deleteSubscription(s) }) else null,
            onDismiss = { editSub = null },
        )
    }
    pinMode?.let { mode -> PinFlowDialog(mode, vm) { pinMode = null } }
    if (confirmSeed) {
        ConfirmDialog(
            title = "Nạp dữ liệu từ bảng cũ?",
            text = "Dữ liệu sẽ được THÊM vào dữ liệu hiện có. Nếu đã nạp rồi, bạn sẽ có bản trùng lặp.",
            confirmLabel = "Nạp dữ liệu",
            onConfirm = { vm.seedFromSheet() },
            onDismiss = { confirmSeed = false },
        )
    }
    if (confirmWipe) {
        ConfirmDialog(
            title = "Xóa toàn bộ dữ liệu?",
            text = "Tất cả tài khoản, khoản nợ, giao dịch, gia hạn và tiền note sẽ bị xóa vĩnh viễn, không thể khôi phục.",
            confirmLabel = "Xóa hết",
            onConfirm = { vm.wipeAll() },
            onDismiss = { confirmWipe = false },
        )
    }
}

@Composable
private fun SubscriptionDialog(
    initial: Subscription,
    onSave: (Subscription) -> Unit,
    onDelete: (() -> Unit)?,
    onDismiss: () -> Unit,
) {
    var name by remember { mutableStateOf(initial.name) }
    var amount by remember { mutableStateOf(if (initial.id == 0L) "" else initial.amount.toString()) }
    var period by remember { mutableStateOf(initial.periodMonths) }
    var day by remember { mutableStateOf(initial.nextDay) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial.id == 0L) "Thêm gia hạn" else "Sửa gia hạn") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Tên phần mềm (CapCut...)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                MoneyField(amount, { amount = it }, "Số tiền mỗi kỳ")
                Text("Chu kỳ gia hạn", style = MaterialTheme.typography.labelLarge)
                ChipRow(listOf(1, 3, 6, 12), period, { "$it tháng" }) { period = it }
                DateField("Ngày gia hạn tới", day, { day = it }, Modifier.fillMaxWidth())
                if (onDelete != null) {
                    TextButton(onClick = { onDelete(); onDismiss() }) {
                        Text("Xóa", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = name.isNotBlank(),
                onClick = {
                    onSave(
                        initial.copy(
                            name = name.trim(),
                            amount = amount.toLongOrNull() ?: 0L,
                            periodMonths = period,
                            nextDay = day,
                        ),
                    )
                    onDismiss()
                },
            ) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}
