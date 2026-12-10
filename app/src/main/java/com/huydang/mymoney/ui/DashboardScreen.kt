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
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import com.huydang.mymoney.data.Account
import com.huydang.mymoney.data.Fund
import com.huydang.mymoney.logic.Calc
import com.huydang.mymoney.util.Fmt
import java.time.LocalDate
import java.time.temporal.ChronoUnit

@Composable
fun DashboardScreen(vm: AppViewModel) {
    val accounts by vm.accounts.collectAsStateWithLifecycle()
    val debts by vm.debts.collectAsStateWithLifecycle()
    val installments by vm.installments.collectAsStateWithLifecycle()
    val funds by vm.funds.collectAsStateWithLifecycle()
    val hide by vm.hideAmounts.collectAsStateWithLifecycle()

    val money = Calc.totalMoney(accounts)
    val remaining = Calc.remaining(installments)
    val next = Calc.nextDue(installments)
    val shortfall = Calc.shortfall(money, installments)
    val freeDay = Calc.debtFreeDay(installments)
    val debtNames = debts.associate { it.id to it.name }

    var payIds by remember { mutableStateOf<List<Long>?>(null) }
    var editAccount by remember { mutableStateOf<Account?>(null) }
    var editFund by remember { mutableStateOf<Fund?>(null) }
    var confirmSeed by remember { mutableStateOf(false) }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // ---- Tổng tiền / nợ / ròng ----
        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
                Column(Modifier.padding(20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Tổng tiền", style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
                        TextButton(onClick = { vm.setHide(!hide) }) {
                            Text(if (hide) "Hiện số dư" else "Ẩn số dư")
                        }
                    }
                    Text(
                        moneyText(money),
                        style = MaterialTheme.typography.headlineLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    Spacer(Modifier.height(12.dp))
                    Row {
                        Column(Modifier.weight(1f)) {
                            Text("Nợ còn lại", style = MaterialTheme.typography.labelMedium)
                            Text(
                                moneyText(remaining),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        Column(Modifier.weight(1f)) {
                            Text("Tiền ròng (tiền − nợ)", style = MaterialTheme.typography.labelMedium)
                            Text(
                                moneyText(money - remaining),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = if (money - remaining < 0) MaterialTheme.colorScheme.error
                                else MaterialTheme.colorScheme.onPrimaryContainer,
                            )
                        }
                    }
                }
            }
        }

        // ---- Dữ liệu trống ----
        if (accounts.isEmpty() && debts.isEmpty()) {
            item {
                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Chưa có dữ liệu", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "Bạn có thể nạp sẵn dữ liệu từ bảng tính cũ (4 tài khoản, 4 khoản nợ, CapCut, tiền note) " +
                                "rồi chỉnh lại số dư cho đúng, hoặc tự thêm từng mục.",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Button(onClick = { confirmSeed = true }) { Text("Nạp dữ liệu từ bảng cũ") }
                    }
                }
            }
        }

        // ---- Cảnh báo thiếu tiền ----
        if (shortfall != null) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)) {
                    Column(Modifier.padding(16.dp)) {
                        Text(
                            "⚠️ Có nguy cơ thiếu tiền",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "Đến ngày ${Fmt.date(shortfall.day)}, tổng nợ cộng dồn ${moneyText(shortfall.cumulative)} " +
                                "vượt tiền đang có ${moneyText(money)}, thiếu ${moneyText(shortfall.short)} " +
                                "(chưa tính thu nhập sắp tới).",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }
        }

        // ---- Kỳ trả tiếp theo ----
        if (next != null) {
            item {
                Card {
                    Column(Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Kỳ trả tiếp theo", style = MaterialTheme.typography.labelLarge)
                                Text(
                                    "${Fmt.date(next.day)} • ${Fmt.dueLabel(next.day)}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = if (Fmt.daysUntil(next.day) < 0) MaterialTheme.colorScheme.error
                                    else MaterialTheme.colorScheme.onSurface,
                                )
                            }
                            Text(
                                moneyText(next.total),
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        next.items.forEach { (debtId, amount) ->
                            StatLine(debtNames[debtId] ?: "Nợ", moneyText(amount))
                        }
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(onClick = {
                            payIds = installments
                                .filter { !it.paid && it.amount > 0 && it.dueDay == next.day }
                                .map { it.id }
                        }) { Text("Đánh dấu đã trả kỳ này") }
                    }
                }
            }
        }

        // ---- Ngày hết nợ ----
        if (freeDay != null) {
            item {
                val months = ChronoUnit.MONTHS.between(LocalDate.now(), LocalDate.ofEpochDay(freeDay))
                Card {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Dự kiến hết nợ", style = MaterialTheme.typography.labelLarge)
                            Text(Fmt.date(freeDay), style = MaterialTheme.typography.titleMedium)
                        }
                        Text(
                            if (months <= 0L) "trong tháng này" else "còn khoảng $months tháng",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }
        }

        // ---- Tài khoản ----
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SectionTitle("Tài khoản", Modifier.weight(1f))
                TextButton(onClick = { editAccount = Account(name = "", balance = 0) }) { Text("+ Thêm") }
            }
        }
        items(accounts, key = { "acc${it.id}" }) { a ->
            Card(Modifier.fillMaxWidth().clickable { editAccount = a }) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(a.name, style = MaterialTheme.typography.bodyLarge)
                        if (!a.includeInTotal) {
                            Text("Không tính vào tổng", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    Text(moneyText(a.balance), fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // ---- Tiền note ----
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SectionTitle("Tiền note (không tính vào tổng)", Modifier.weight(1f))
                TextButton(onClick = { editFund = Fund(name = "", amount = 0) }) { Text("+ Thêm") }
            }
        }
        items(funds, key = { "fund${it.id}" }) { f ->
            Card(Modifier.fillMaxWidth().clickable { editFund = f }) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(f.name, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                    Text(moneyText(f.amount), fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }

    // ---- Dialog ----
    payIds?.let { ids ->
        val amount = installments.filter { it.id in ids }.sumOf { it.amount }
        PayDialog(
            title = "Đã trả kỳ ${Fmt.date(next?.day ?: Fmt.today())}",
            amount = amount,
            accounts = accounts,
            onConfirm = { accId ->
                vm.pay(ids, accId, Fmt.today())
                payIds = null
            },
            onDismiss = { payIds = null },
        )
    }
    editAccount?.let { a ->
        AccountDialog(
            initial = a,
            onSave = { vm.saveAccount(it) },
            onDelete = if (a.id != 0L) ({ vm.deleteAccount(a) }) else null,
            onDismiss = { editAccount = null },
        )
    }
    editFund?.let { f ->
        FundDialog(
            initial = f,
            onSave = { vm.saveFund(it) },
            onDelete = if (f.id != 0L) ({ vm.deleteFund(f) }) else null,
            onDismiss = { editFund = null },
        )
    }
    if (confirmSeed) {
        ConfirmDialog(
            title = "Nạp dữ liệu từ bảng cũ?",
            text = "Sẽ thêm tài khoản (MBS 15.564.000đ...), lịch trả nợ 14 kỳ của TikTok PayLater, SPayLater, " +
                "Mcredit, Cake, CapCut và tiền note 15.600.000đ đúng như bảng bạn gửi.",
            confirmLabel = "Nạp dữ liệu",
            onConfirm = { vm.seedFromSheet() },
            onDismiss = { confirmSeed = false },
        )
    }
}
