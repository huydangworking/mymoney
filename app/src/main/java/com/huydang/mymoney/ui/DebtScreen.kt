package com.huydang.mymoney.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.huydang.mymoney.data.Debt
import com.huydang.mymoney.data.Installment
import com.huydang.mymoney.util.Fmt
import java.time.LocalDate

/** Bảng lịch trả nợ giống bảng tính cũ: hàng = ngày trả, cột = từng khoản nợ, tick = đã trả. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun DebtScreen(vm: AppViewModel) {
    val debts by vm.debts.collectAsStateWithLifecycle()
    val installments by vm.installments.collectAsStateWithLifecycle()
    val accounts by vm.accounts.collectAsStateWithLifecycle()

    var hidePaidRows by rememberSaveable { mutableStateOf(false) }
    var payTarget by remember { mutableStateOf<List<Installment>?>(null) }
    var editIns by remember { mutableStateOf<Installment?>(null) }
    var editDebt by remember { mutableStateOf<Debt?>(null) }
    val hScroll = rememberScrollState()

    val today = Fmt.today()
    val rows = installments.groupBy { it.dueDay }.toSortedMap().entries.toList()
    val shownRows = if (hidePaidRows) {
        rows.filter { e -> e.value.any { !it.paid && it.amount > 0 } }
    } else {
        rows
    }
    val nextDay = installments.filter { !it.paid && it.amount > 0 }.minOfOrNull { it.dueDay }

    val dateW = 96.dp
    val cellW = 136.dp
    val totalW = 128.dp
    val tableW = dateW + cellW * debts.size + totalW

    Column(Modifier.fillMaxSize()) {
        Row(
            Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp, top = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text("Lịch trả nợ", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            FilterChip(
                selected = hidePaidRows,
                onClick = { hidePaidRows = !hidePaidRows },
                label = { Text("Ẩn kỳ đã trả") },
            )
            TextButton(onClick = { editDebt = Debt(name = "") }) { Text("+ Khoản nợ") }
        }

        if (debts.isEmpty()) {
            Text(
                "Chưa có khoản nợ nào. Bấm \"+ Khoản nợ\" để thêm, app sẽ tự sinh lịch trả hằng tháng.\n" +
                    "Hoặc nạp dữ liệu từ bảng cũ ở tab Tổng quan.",
                modifier = Modifier.padding(16.dp),
                style = MaterialTheme.typography.bodyMedium,
            )
        } else {
            Text(
                "Bấm tên cột để sửa/thêm kỳ • bấm số tiền để sửa • tick để đánh dấu đã trả",
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                style = MaterialTheme.typography.bodySmall,
            )
            Box(Modifier.weight(1f).horizontalScroll(hScroll)) {
                LazyColumn(Modifier.width(tableW)) {
                    stickyHeader {
                        Row(
                            Modifier.height(48.dp).background(MaterialTheme.colorScheme.secondaryContainer),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                "Ngày trả",
                                Modifier.width(dateW).padding(horizontal = 8.dp),
                                fontWeight = FontWeight.Bold,
                            )
                            debts.forEach { d ->
                                Text(
                                    d.name,
                                    Modifier.width(cellW).clickable { editDebt = d }.padding(horizontal = 8.dp, vertical = 12.dp),
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                )
                            }
                            Text(
                                "Tổng nợ",
                                Modifier.width(totalW).padding(horizontal = 8.dp),
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                    items(shownRows, key = { it.key }) { entry ->
                        val day = entry.key
                        val byDebt = entry.value.associateBy { it.debtId }
                        val payable = entry.value.filter { it.amount > 0 }
                        val allPaid = payable.isNotEmpty() && payable.all { it.paid }
                        val overdue = day < today && payable.any { !it.paid }
                        val isNext = day == nextDay
                        Row(
                            Modifier
                                .height(52.dp)
                                .background(
                                    if (isNext) MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.5f)
                                    else MaterialTheme.colorScheme.surface,
                                ),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                Fmt.date(day),
                                Modifier.width(dateW).padding(horizontal = 8.dp),
                                color = if (overdue) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
                                fontWeight = if (isNext) FontWeight.Bold else FontWeight.Normal,
                            )
                            debts.forEach { d ->
                                val ins = byDebt[d.id]
                                Row(
                                    Modifier.width(cellW),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    if (ins == null) {
                                        Text("–", Modifier.padding(horizontal = 8.dp))
                                    } else {
                                        Text(
                                            moneyText(ins.amount),
                                            Modifier
                                                .weight(1f)
                                                .clickable { editIns = ins }
                                                .padding(start = 8.dp, top = 12.dp, bottom = 12.dp)
                                                .alpha(if (ins.paid) 0.5f else 1f),
                                            fontSize = 14.sp,
                                            textDecoration = if (ins.paid) TextDecoration.LineThrough else null,
                                        )
                                        if (ins.amount > 0) {
                                            Checkbox(
                                                checked = ins.paid,
                                                onCheckedChange = { checked ->
                                                    if (checked) payTarget = listOf(ins) else vm.undoPaid(listOf(ins.id))
                                                },
                                            )
                                        }
                                    }
                                }
                            }
                            Row(Modifier.width(totalW), verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    moneyText(entry.value.sumOf { it.amount }),
                                    Modifier.weight(1f).padding(start = 8.dp).alpha(if (allPaid) 0.5f else 1f),
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                if (payable.isNotEmpty()) {
                                    Checkbox(
                                        checked = allPaid,
                                        onCheckedChange = { checked ->
                                            if (checked) {
                                                payTarget = payable.filter { !it.paid }
                                            } else {
                                                vm.undoPaid(payable.filter { it.paid }.map { it.id })
                                            }
                                        },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // ---- Dialog ----
    payTarget?.let { list ->
        PayDialog(
            title = "Đánh dấu đã trả",
            amount = list.sumOf { it.amount },
            accounts = accounts,
            onConfirm = { accId ->
                vm.pay(list.map { it.id }, accId, Fmt.today())
                payTarget = null
            },
            onDismiss = { payTarget = null },
        )
    }
    editIns?.let { ins ->
        val debtName = debts.firstOrNull { it.id == ins.debtId }?.name ?: "Nợ"
        InstallmentDialog(
            ins = ins,
            title = "$debtName • ${Fmt.date(ins.dueDay)}",
            accountName = accounts.firstOrNull { it.id == ins.paidAccountId }?.name,
            onSaveAmount = { vm.updateInstallmentAmount(ins, it) },
            onDelete = { vm.deleteInstallment(ins) },
            onUndo = { vm.undoPaid(listOf(ins.id)) },
            onDismiss = { editIns = null },
        )
    }
    editDebt?.let { d ->
        DebtEditorDialog(
            debt = d,
            onSave = { name, startDay, count, amount ->
                vm.saveDebt(if (d.id == 0L) null else d, name, startDay, count, amount)
            },
            onDelete = if (d.id != 0L) ({ vm.deleteDebt(d) }) else null,
            onDismiss = { editDebt = null },
        )
    }
}

@Composable
private fun InstallmentDialog(
    ins: Installment,
    title: String,
    accountName: String?,
    onSaveAmount: (Long) -> Unit,
    onDelete: () -> Unit,
    onUndo: () -> Unit,
    onDismiss: () -> Unit,
) {
    var amount by remember { mutableStateOf(ins.amount.toString()) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (ins.paid) {
                    Text(
                        "Đã trả ngày ${ins.paidDay?.let { Fmt.date(it) } ?: "?"}" +
                            (accountName?.let { ", trừ từ $it" } ?: ", không trừ tài khoản nào") + ".",
                    )
                    Text("Số tiền: ${moneyText(ins.amount)}", fontWeight = FontWeight.Bold)
                    TextButton(onClick = { onUndo(); onDismiss() }) {
                        Text(if (accountName != null) "Hoàn tác (hoàn lại tiền vào tài khoản)" else "Hoàn tác (bỏ đánh dấu đã trả)")
                    }
                } else {
                    MoneyField(amount, { amount = it }, "Số tiền kỳ này")
                    TextButton(onClick = { onDelete(); onDismiss() }) {
                        Text("Xóa kỳ này", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        },
        confirmButton = {
            if (!ins.paid) {
                Button(onClick = { onSaveAmount(amount.toLongOrNull() ?: 0L); onDismiss() }) { Text("Lưu") }
            } else {
                TextButton(onClick = onDismiss) { Text("Đóng") }
            }
        },
        dismissButton = { if (!ins.paid) TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}

/** Thêm khoản nợ mới hoặc sửa tên / thêm các kỳ trả cho khoản nợ có sẵn. */
@Composable
private fun DebtEditorDialog(
    debt: Debt,
    onSave: (name: String, startDay: Long, count: Int, amount: Long) -> Unit,
    onDelete: (() -> Unit)?,
    onDismiss: () -> Unit,
) {
    val isNew = debt.id == 0L
    var name by remember { mutableStateOf(debt.name) }
    var startDay by remember { mutableStateOf(nextMonthFifth()) }
    var count by remember { mutableStateOf(if (isNew) "12" else "") }
    var amount by remember { mutableStateOf("") }
    var confirmDelete by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (isNew) "Thêm khoản nợ" else "Sửa khoản nợ") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Tên (TikTok PayLater, Mcredit...)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Text(
                    if (isNew) "Tự sinh lịch trả hằng tháng:" else "Thêm các kỳ trả (để trống số kỳ nếu chỉ đổi tên):",
                    style = MaterialTheme.typography.labelLarge,
                )
                DateField("Kỳ đầu", startDay, { startDay = it }, Modifier.fillMaxWidth())
                OutlinedTextField(
                    value = count,
                    onValueChange = { count = it.filter { c -> c.isDigit() }.take(3) },
                    label = { Text("Số kỳ (tối đa 120)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth(),
                )
                MoneyField(amount, { amount = it }, "Số tiền mỗi kỳ")
                Text(
                    "Mỗi lần thêm một đợt cùng số tiền. Nếu số tiền thay đổi theo giai đoạn, thêm đợt mới " +
                        "hoặc bấm vào từng ô trong bảng để sửa. Kỳ chưa trả trùng ngày sẽ được ghi đè số tiền.",
                    style = MaterialTheme.typography.bodySmall,
                )
                if (onDelete != null) {
                    TextButton(onClick = { confirmDelete = true }) {
                        Text("Xóa khoản nợ này", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = name.isNotBlank(),
                onClick = {
                    onSave(name.trim(), startDay, count.toIntOrNull() ?: 0, amount.toLongOrNull() ?: 0L)
                    onDismiss()
                },
            ) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )

    if (confirmDelete && onDelete != null) {
        ConfirmDialog(
            title = "Xóa khoản nợ \"${debt.name}\"?",
            text = "Toàn bộ các kỳ trả của khoản này sẽ bị xóa. Lịch sử giao dịch đã ghi vẫn được giữ.",
            confirmLabel = "Xóa",
            onConfirm = { onDelete(); onDismiss() },
            onDismiss = { confirmDelete = false },
        )
    }
}

private fun nextMonthFifth(): Long {
    val now = LocalDate.now()
    return now.plusMonths(1).withDayOfMonth(5).toEpochDay()
}
