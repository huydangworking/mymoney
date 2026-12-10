package com.huydang.mymoney.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.huydang.mymoney.data.Account
import com.huydang.mymoney.data.Txn
import com.huydang.mymoney.data.TxnType
import com.huydang.mymoney.util.Fmt
import java.time.LocalDate
import java.time.YearMonth

private val expenseCategories = listOf("Ăn uống", "Đi lại", "Mua sắm", "Hóa đơn", "Giải trí", "Sức khỏe", "Học tập", "Khác")
private val incomeCategories = listOf("Lương", "Thưởng", "Bán hàng", "Được cho", "Khác")

@Composable
fun TransactionsScreen(vm: AppViewModel) {
    val txns by vm.txns.collectAsStateWithLifecycle()
    val accounts by vm.accounts.collectAsStateWithLifecycle()

    var offset by rememberSaveable { mutableIntStateOf(0) }
    val ym = YearMonth.now().plusMonths(offset.toLong())

    var editing by remember { mutableStateOf<Txn?>(null) }
    var creating by remember { mutableStateOf(false) }

    val monthTxns = txns.filter { YearMonth.from(LocalDate.ofEpochDay(it.day)) == ym }
    val income = monthTxns.filter { it.type == TxnType.INCOME }.sumOf { it.amount }
    val expense = monthTxns.filter { it.type == TxnType.EXPENSE }.sumOf { it.amount }
    val debtPaid = monthTxns.filter { it.type == TxnType.DEBT_PAY }.sumOf { it.amount }
    val byCategory = monthTxns.filter { it.type == TxnType.EXPENSE }
        .groupBy { it.category.ifBlank { "Khác" } }
        .mapValues { (_, v) -> v.sumOf { it.amount } }
        .toList().sortedByDescending { it.second }
    val accountNames = accounts.associate { it.id to it.name }
    val grouped = monthTxns.groupBy { it.day }.toList().sortedByDescending { it.first }

    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = { offset-- }) { Text("‹") }
                    Text(
                        "Tháng ${Fmt.month(ym)}",
                        Modifier.weight(1f),
                        style = MaterialTheme.typography.titleLarge,
                    )
                    TextButton(onClick = { offset++ }) { Text("›") }
                }
            }
            item {
                Card {
                    Column(Modifier.padding(16.dp)) {
                        StatLine("Thu", "+" + moneyText(income))
                        StatLine("Chi", "-" + moneyText(expense))
                        StatLine("Trả nợ", "-" + moneyText(debtPaid))
                        StatLine("Chênh lệch", moneyText(income - expense - debtPaid))
                    }
                }
            }
            if (byCategory.isNotEmpty()) {
                item {
                    Card {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            SectionTitle("Chi theo danh mục")
                            val top = byCategory.first().second.coerceAtLeast(1L)
                            byCategory.forEach { (cat, sum) ->
                                Column {
                                    Row {
                                        Text(cat, Modifier.weight(1f))
                                        Text(moneyText(sum))
                                    }
                                    LinearProgressIndicator(
                                        progress = { sum.toFloat() / top },
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            }
                        }
                    }
                }
            }
            if (monthTxns.isEmpty()) {
                item {
                    Text(
                        "Chưa có giao dịch trong tháng này. Bấm + để ghi thu/chi.",
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(vertical = 16.dp),
                    )
                }
            }
            grouped.forEach { (day, list) ->
                item(key = "day$day") {
                    Text(
                        Fmt.date(day),
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                }
                items(list, key = { "txn${it.id}" }) { t ->
                    TxnRow(t, accountNames) { editing = t }
                }
            }
        }
        FloatingActionButton(
            onClick = { creating = true },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        ) { Text("+", style = MaterialTheme.typography.headlineMedium) }
    }

    if (creating) {
        TxnDialog(
            initial = null,
            accounts = accounts,
            onSave = { vm.saveTxn(null, it) },
            onDelete = null,
            onDismiss = { creating = false },
        )
    }
    editing?.let { t ->
        if (t.type == TxnType.DEBT_PAY) {
            AlertDialog(
                onDismissRequest = { editing = null },
                title = { Text("Giao dịch trả nợ") },
                text = {
                    Text(
                        "${t.note}\nSố tiền ${Fmt.money(t.amount)}.\n\n" +
                            "Muốn hủy khoản trả này, vào tab Lịch nợ và bỏ tick ô tương ứng, " +
                            "tiền sẽ được hoàn lại tài khoản.",
                    )
                },
                confirmButton = { TextButton(onClick = { editing = null }) { Text("Đóng") } },
            )
        } else {
            TxnDialog(
                initial = t,
                accounts = accounts,
                onSave = { vm.saveTxn(t, it) },
                onDelete = { vm.deleteTxn(t) },
                onDismiss = { editing = null },
            )
        }
    }
}

@Composable
private fun TxnRow(t: Txn, accountNames: Map<Long, String>, onClick: () -> Unit) {
    val from = t.accountId?.let { accountNames[it] } ?: "(đã xóa)"
    val to = t.toAccountId?.let { accountNames[it] } ?: "(đã xóa)"
    val title = when (t.type) {
        TxnType.TRANSFER -> "Chuyển $from → $to"
        else -> t.category.ifBlank { "Khác" }
    }
    val sub = buildString {
        if (t.type != TxnType.TRANSFER) append(from)
        if (t.note.isNotBlank()) {
            if (isNotEmpty()) append(" • ")
            append(t.note)
        }
    }
    val sign = when (t.type) {
        TxnType.INCOME -> "+"
        TxnType.TRANSFER -> ""
        else -> "-"
    }
    val color = when (t.type) {
        TxnType.INCOME -> Color(0xFF2E7D32)
        TxnType.TRANSFER -> MaterialTheme.colorScheme.onSurface
        else -> MaterialTheme.colorScheme.error
    }
    Card(Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.bodyLarge)
                if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodySmall)
            }
            Text(sign + moneyText(t.amount), color = color, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun TxnDialog(
    initial: Txn?,
    accounts: List<Account>,
    onSave: (Txn) -> Unit,
    onDelete: (() -> Unit)?,
    onDismiss: () -> Unit,
) {
    var type by remember { mutableStateOf(initial?.type ?: TxnType.EXPENSE) }
    var amount by remember { mutableStateOf(initial?.amount?.toString() ?: "") }
    var accountId by remember { mutableStateOf(initial?.accountId ?: accounts.firstOrNull()?.id) }
    var toAccountId by remember {
        mutableStateOf(initial?.toAccountId ?: accounts.firstOrNull { it.id != accountId }?.id)
    }
    var category by remember { mutableStateOf(initial?.category ?: "") }
    var note by remember { mutableStateOf(initial?.note ?: "") }
    var day by remember { mutableStateOf(initial?.day ?: Fmt.today()) }

    val value = amount.toLongOrNull() ?: 0L
    val valid = value > 0 && accountId != null &&
        (type != TxnType.TRANSFER || (toAccountId != null && toAccountId != accountId))

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Thêm giao dịch" else "Sửa giao dịch") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (accounts.isEmpty()) {
                    Text(
                        "Hãy tạo ít nhất một tài khoản ở tab Tổng quan trước.",
                        color = MaterialTheme.colorScheme.error,
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(TxnType.EXPENSE to "Chi", TxnType.INCOME to "Thu", TxnType.TRANSFER to "Chuyển").forEach { (tp, label) ->
                        FilterChip(
                            selected = type == tp,
                            onClick = { type = tp; category = "" },
                            label = { Text(label) },
                        )
                    }
                }
                MoneyField(amount, { amount = it }, "Số tiền")
                Text(if (type == TxnType.TRANSFER) "Từ tài khoản" else "Tài khoản", style = MaterialTheme.typography.labelLarge)
                ChipRow(accounts.map { it.id }, accountId, { id -> accounts.first { it.id == id }.name }) { accountId = it }
                if (type == TxnType.TRANSFER) {
                    Text("Đến tài khoản", style = MaterialTheme.typography.labelLarge)
                    ChipRow(accounts.map { it.id }, toAccountId, { id -> accounts.first { it.id == id }.name }) { toAccountId = it }
                } else {
                    Text("Danh mục", style = MaterialTheme.typography.labelLarge)
                    ChipRow(
                        if (type == TxnType.INCOME) incomeCategories else expenseCategories,
                        category.ifBlank { null },
                        { it },
                    ) { category = it }
                }
                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text("Ghi chú") },
                    modifier = Modifier.fillMaxWidth(),
                )
                DateField("Ngày", day, { day = it }, Modifier.fillMaxWidth())
                if (onDelete != null) {
                    TextButton(onClick = { onDelete(); onDismiss() }) {
                        Text("Xóa giao dịch (hoàn lại số dư)", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = valid,
                onClick = {
                    onSave(
                        Txn(
                            id = initial?.id ?: 0,
                            type = type,
                            amount = value,
                            accountId = accountId,
                            toAccountId = if (type == TxnType.TRANSFER) toAccountId else null,
                            category = if (type == TxnType.TRANSFER) "Chuyển tiền" else category,
                            note = note.trim(),
                            day = day,
                            createdAt = initial?.createdAt ?: System.currentTimeMillis(),
                        ),
                    )
                    onDismiss()
                },
            ) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}
