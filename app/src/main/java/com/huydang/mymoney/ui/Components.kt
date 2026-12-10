package com.huydang.mymoney.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.huydang.mymoney.data.Account
import com.huydang.mymoney.data.Fund
import com.huydang.mymoney.util.Fmt

/** true = ẩn số dư (hiện •••••• thay cho số tiền). */
val LocalHide = compositionLocalOf { false }

@Composable
fun moneyText(v: Long): String = if (LocalHide.current) "••••••" else Fmt.money(v)

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = modifier)
}

@Composable
fun MoneyField(value: String, onChange: (String) -> Unit, label: String, modifier: Modifier = Modifier) {
    OutlinedTextField(
        value = value,
        onValueChange = { onChange(it.filter { c -> c.isDigit() }.take(12)) },
        label = { Text(label) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        supportingText = { Text(Fmt.money(value.toLongOrNull() ?: 0L)) },
        modifier = modifier.fillMaxWidth(),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateField(label: String, day: Long, onChange: (Long) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    OutlinedButton(onClick = { open = true }, modifier = modifier) {
        Text("$label: ${Fmt.date(day)}")
    }
    if (open) {
        val state = rememberDatePickerState(initialSelectedDateMillis = day * 86_400_000L)
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { onChange(Math.floorDiv(it, 86_400_000L)) }
                    open = false
                }) { Text("Chọn") }
            },
            dismissButton = { TextButton(onClick = { open = false }) { Text("Hủy") } },
        ) {
            DatePicker(state = state)
        }
    }
}

/** Hàng chip cuộn ngang để chọn một giá trị. */
@Composable
fun <T> ChipRow(items: List<T>, selected: T?, label: (T) -> String, onSelect: (T) -> Unit) {
    Row(
        Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items.forEach { item ->
            FilterChip(
                selected = item == selected,
                onClick = { onSelect(item) },
                label = { Text(label(item)) },
            )
        }
    }
}

@Composable
fun ConfirmDialog(
    title: String,
    text: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = { Button(onClick = { onConfirm(); onDismiss() }) { Text(confirmLabel) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}

/** Chọn tài khoản bị trừ tiền khi đánh dấu đã trả nợ. */
@Composable
fun PayDialog(
    title: String,
    amount: Long,
    accounts: List<Account>,
    onConfirm: (Long?) -> Unit,
    onDismiss: () -> Unit,
) {
    var sel by remember {
        mutableStateOf<Long?>(accounts.firstOrNull { it.includeInTotal }?.id ?: accounts.firstOrNull()?.id)
    }
    val selected = accounts.firstOrNull { it.id == sel }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text("Số tiền: ${Fmt.money(amount)}", fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                Text("Trừ từ tài khoản:", style = MaterialTheme.typography.labelLarge)
                accounts.forEach { a ->
                    Row(
                        Modifier.fillMaxWidth().clickable { sel = a.id },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(selected = sel == a.id, onClick = { sel = a.id })
                        Column {
                            Text(a.name)
                            Text("Số dư ${moneyText(a.balance)}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                Row(
                    Modifier.fillMaxWidth().clickable { sel = null },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RadioButton(selected = sel == null, onClick = { sel = null })
                    Text("Không trừ vào tài khoản nào")
                }
                if (selected != null && selected.balance < amount) {
                    Text(
                        "Số dư tài khoản này không đủ, sau khi trả sẽ bị âm.",
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        },
        confirmButton = { Button(onClick = { onConfirm(sel) }) { Text("Xác nhận đã trả") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}

@Composable
fun AccountDialog(
    initial: Account,
    onSave: (Account) -> Unit,
    onDelete: (() -> Unit)?,
    onDismiss: () -> Unit,
) {
    var name by remember { mutableStateOf(initial.name) }
    var neg by remember { mutableStateOf(initial.balance < 0) }
    var bal by remember {
        mutableStateOf(if (initial.id == 0L) "" else kotlin.math.abs(initial.balance).toString())
    }
    var include by remember { mutableStateOf(initial.includeInTotal) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial.id == 0L) "Thêm tài khoản" else "Sửa tài khoản") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Tên (MBS, tiền mặt...)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                MoneyField(bal, { bal = it }, "Số dư")
                Row(Modifier.clickable { neg = !neg }, verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = neg, onCheckedChange = { neg = it })
                    Text("Số dư âm")
                }
                Row(Modifier.clickable { include = !include }, verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = include, onCheckedChange = { include = it })
                    Text("Tính vào tổng tiền")
                }
                if (onDelete != null) {
                    TextButton(onClick = { onDelete(); onDismiss() }) {
                        Text("Xóa tài khoản", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = name.isNotBlank(),
                onClick = {
                    val v = (bal.toLongOrNull() ?: 0L) * (if (neg) -1 else 1)
                    onSave(initial.copy(name = name.trim(), balance = v, includeInTotal = include))
                    onDismiss()
                },
            ) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}

@Composable
fun FundDialog(initial: Fund, onSave: (Fund) -> Unit, onDelete: (() -> Unit)?, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf(initial.name) }
    var amount by remember { mutableStateOf(if (initial.id == 0L) "" else initial.amount.toString()) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial.id == 0L) "Thêm tiền note" else "Sửa tiền note") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Khoản này chỉ để ghi nhớ, không cộng vào tổng tiền.",
                    style = MaterialTheme.typography.bodySmall,
                )
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Tên / ghi chú") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                MoneyField(amount, { amount = it }, "Số tiền")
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
                    onSave(initial.copy(name = name.trim(), amount = amount.toLongOrNull() ?: 0L))
                    onDismiss()
                },
            ) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}

@Composable
fun StatLine(label: String, value: String, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(value, fontWeight = FontWeight.SemiBold)
    }
}
