package com.huydang.mymoney.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.huydang.mymoney.logic.Calc
import com.huydang.mymoney.util.Fmt

@Composable
fun ForecastScreen(vm: AppViewModel) {
    val accounts by vm.accounts.collectAsStateWithLifecycle()
    val debts by vm.debts.collectAsStateWithLifecycle()
    val installments by vm.installments.collectAsStateWithLifecycle()

    val money = Calc.totalMoney(accounts)
    val monthly = Calc.monthly(installments)
    val leftAfter = Calc.remainingAfterEachMonth(installments)
    val byDebt = Calc.remainingByDebt(installments)
    val totalRemaining = Calc.remaining(installments)
    val peak = monthly.maxByOrNull { it.second }
    val debtNames = debts.associate { it.id to it.name }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item { Text("Dự báo & phân tích nợ", style = MaterialTheme.typography.titleLarge) }

        if (monthly.isEmpty()) {
            item {
                Text(
                    "Chưa có kỳ nợ nào chưa trả để dự báo.",
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        } else {
            // ---- Biểu đồ ----
            item {
                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        SectionTitle("Phải trả mỗi tháng")
                        BarChart(monthly.map { Fmt.month(it.first) to it.second })
                        peak?.let {
                            Text(
                                "Tháng căng nhất: ${Fmt.month(it.first)} (${moneyText(it.second)})",
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            }
            item {
                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        SectionTitle("Nợ còn lại sau mỗi tháng")
                        BarChart(
                            leftAfter.map { Fmt.month(it.first) to it.second },
                            color = MaterialTheme.colorScheme.tertiary,
                        )
                    }
                }
            }

            // ---- Tỷ trọng theo khoản nợ ----
            item {
                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        SectionTitle("Nợ còn lại theo khoản")
                        byDebt.entries.sortedByDescending { it.value.second }.forEach { (id, v) ->
                            Column {
                                Row {
                                    Text(debtNames[id] ?: "Nợ", Modifier.weight(1f))
                                    Text("${v.first} kỳ • ${moneyText(v.second)}")
                                }
                                LinearProgressIndicator(
                                    progress = { v.second.toFloat() / totalRemaining.coerceAtLeast(1L) },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                    }
                }
            }

            // ---- Dòng tiền ----
            item {
                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        SectionTitle("Dòng tiền nếu không có thu nhập mới")
                        Text(
                            "Tiền hiện có ${moneyText(money)}. Cột cuối là số tiền còn lại sau khi trả hết tháng đó.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Row {
                            Text("Tháng", Modifier.weight(0.8f), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("Phải trả", Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("Còn lại", Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                        var cumulative = 0L
                        monthly.forEach { (ym, due) ->
                            cumulative += due
                            val left = money - cumulative
                            Row {
                                Text(Fmt.month(ym), Modifier.weight(0.8f), fontSize = 13.sp)
                                Text(moneyText(due), Modifier.weight(1f), fontSize = 13.sp)
                                Text(
                                    moneyText(left),
                                    Modifier.weight(1f),
                                    fontSize = 13.sp,
                                    color = if (left < 0) MaterialTheme.colorScheme.error
                                    else MaterialTheme.colorScheme.onSurface,
                                    fontWeight = if (left < 0) FontWeight.Bold else FontWeight.Normal,
                                )
                            }
                        }
                    }
                }
            }

            // ---- Mô phỏng tất toán sớm ----
            item { PayoffSimulator(vm) }
        }
    }
}

@Composable
private fun BarChart(
    data: List<Pair<String, Long>>,
    color: Color = MaterialTheme.colorScheme.primary,
) {
    val hide = LocalHide.current
    val max = (data.maxOfOrNull { it.second } ?: 0L).coerceAtLeast(1L)
    Row(
        Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        data.forEach { (label, value) ->
            Column(Modifier.width(54.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(if (hide) "•" else Fmt.short(value), fontSize = 10.sp)
                Spacer(Modifier.height(2.dp))
                Box(
                    Modifier
                        .width(28.dp)
                        .height((110f * value / max).coerceAtLeast(2f).dp)
                        .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                        .background(color),
                )
                Spacer(Modifier.height(2.dp))
                Text(label, fontSize = 10.sp, maxLines = 1)
            }
        }
    }
}

@Composable
private fun PayoffSimulator(vm: AppViewModel) {
    val accounts by vm.accounts.collectAsStateWithLifecycle()
    val debts by vm.debts.collectAsStateWithLifecycle()
    val installments by vm.installments.collectAsStateWithLifecycle()

    val money = Calc.totalMoney(accounts)
    val byDebt = Calc.remainingByDebt(installments)
    val candidates = debts.filter { byDebt.containsKey(it.id) }

    var selected by remember { mutableStateOf(setOf<Long>()) }
    var payoffText by remember { mutableStateOf("") }

    Card {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionTitle("Mô phỏng tất toán sớm")
            Text(
                "Chọn khoản muốn tất toán ngay để xem tiền còn lại và tháng nào nhẹ đi. " +
                    "Chưa có dữ liệu lãi/phí nên mặc định số tiền tất toán = tổng các kỳ còn lại.",
                style = MaterialTheme.typography.bodySmall,
            )
            candidates.forEach { d ->
                val (count, sum) = byDebt[d.id] ?: (0 to 0L)
                Row(
                    Modifier.fillMaxWidth().clickable {
                        selected = if (d.id in selected) selected - d.id else selected + d.id
                    },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Checkbox(
                        checked = d.id in selected,
                        onCheckedChange = { selected = if (it) selected + d.id else selected - d.id },
                    )
                    Column(Modifier.weight(1f)) {
                        Text(d.name)
                        Text("còn $count kỳ", style = MaterialTheme.typography.bodySmall)
                    }
                    Text(moneyText(sum))
                }
            }

            if (selected.isNotEmpty()) {
                MoneyField(
                    payoffText,
                    { payoffText = it },
                    "Số tiền tất toán thực tế (để trống nếu bằng tổng còn lại)",
                )
                val r = Calc.simulate(money, installments, selected, payoffText.toLongOrNull())
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .padding(12.dp),
                ) {
                    StatLine("Tổng các kỳ còn lại", moneyText(r.remainingOfSelected))
                    StatLine("Cần trả ngay", moneyText(r.payoff))
                    if (r.saved != 0L) {
                        StatLine(if (r.saved > 0) "Tiết kiệm được" else "Phát sinh thêm", moneyText(kotlin.math.abs(r.saved)))
                    }
                    StatLine("Tiền còn lại sau khi trả", moneyText(r.moneyAfter))
                    StatLine("Tháng nặng nhất", "${moneyText(r.peakBefore)} → ${moneyText(r.peakAfter)}")
                    StatLine(
                        "Ngày hết nợ",
                        "${r.freeDayBefore?.let { Fmt.date(it) } ?: "—"} → ${r.freeDayAfter?.let { Fmt.date(it) } ?: "hết nợ"}",
                    )
                    Spacer(Modifier.height(6.dp))
                    when {
                        !r.canAfford -> Text(
                            "Chưa đủ tiền để tất toán ngay (thiếu ${moneyText(-r.moneyAfter)}).",
                            color = MaterialTheme.colorScheme.error,
                            fontWeight = FontWeight.SemiBold,
                        )
                        r.shortfallAfter != null -> Text(
                            "Đủ tiền tất toán, nhưng đến ${Fmt.date(r.shortfallAfter.day)} các khoản còn lại " +
                                "sẽ thiếu ${moneyText(r.shortfallAfter.short)} nếu chưa có thu nhập mới.",
                            color = MaterialTheme.colorScheme.error,
                        )
                        else -> Text("Đủ tiền để tất toán và vẫn đủ trả các khoản còn lại.", fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            if (candidates.size > 1) {
                Spacer(Modifier.height(4.dp))
                Text("Gợi ý thứ tự trả (nợ còn lại nhỏ nhất trước)", style = MaterialTheme.typography.labelLarge)
                candidates.sortedBy { byDebt[it.id]?.second ?: 0L }.forEachIndexed { i, d ->
                    Text(
                        "${i + 1}. ${d.name} — ${moneyText(byDebt[d.id]?.second ?: 0L)}",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
                Text(
                    "Chỉ mang tính tham khảo: nếu khoản nào có lãi/phí cao thì nên cân nhắc trả trước.",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }
}
