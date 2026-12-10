package com.huydang.mymoney.logic

import com.huydang.mymoney.data.Account
import com.huydang.mymoney.data.Installment
import java.time.LocalDate
import java.time.YearMonth

data class NextDue(val day: Long, val total: Long, val items: List<Pair<Long, Long>>)

/** Đến ngày [day], tổng nợ cộng dồn [cumulative] vượt tiền hiện có, thiếu [short]. */
data class Shortfall(val day: Long, val cumulative: Long, val short: Long)

data class SimResult(
    val remainingOfSelected: Long,
    val payoff: Long,
    val saved: Long,
    val moneyAfter: Long,
    val canAfford: Boolean,
    val peakBefore: Long,
    val peakAfter: Long,
    val freeDayBefore: Long?,
    val freeDayAfter: Long?,
    val shortfallAfter: Shortfall?,
)

/** Toàn bộ phép tính thuần (không phụ thuộc Android) để dễ kiểm tra. */
object Calc {
    fun totalMoney(accounts: List<Account>): Long =
        accounts.filter { it.includeInTotal }.sumOf { it.balance }

    /** Các kỳ chưa trả và có số tiền > 0. */
    fun unpaid(list: List<Installment>): List<Installment> =
        list.filter { !it.paid && it.amount > 0 }

    fun remaining(list: List<Installment>): Long = unpaid(list).sumOf { it.amount }

    fun nextDue(list: List<Installment>): NextDue? {
        val u = unpaid(list)
        if (u.isEmpty()) return null
        val day = u.minOf { it.dueDay }
        val items = u.filter { it.dueDay == day }
        return NextDue(day, items.sumOf { it.amount }, items.map { it.debtId to it.amount })
    }

    fun debtFreeDay(list: List<Installment>): Long? = unpaid(list).maxOfOrNull { it.dueDay }

    /** Ngày đầu tiên mà nợ cộng dồn vượt quá [money] (chưa tính thu nhập tương lai). */
    fun shortfall(money: Long, list: List<Installment>): Shortfall? {
        var cumulative = 0L
        val byDay = unpaid(list).groupBy { it.dueDay }.toSortedMap()
        for ((day, group) in byDay) {
            cumulative += group.sumOf { it.amount }
            if (cumulative > money) return Shortfall(day, cumulative, cumulative - money)
        }
        return null
    }

    /** Tổng phải trả theo từng tháng, tăng dần theo thời gian. */
    fun monthly(list: List<Installment>): List<Pair<YearMonth, Long>> =
        unpaid(list)
            .groupBy { YearMonth.from(LocalDate.ofEpochDay(it.dueDay)) }
            .toSortedMap()
            .map { (ym, items) -> ym to items.sumOf { it.amount } }

    /** Nợ còn lại sau khi trả xong từng tháng. */
    fun remainingAfterEachMonth(list: List<Installment>): List<Pair<YearMonth, Long>> {
        val months = monthly(list)
        var left = months.sumOf { it.second }
        return months.map { (ym, amount) ->
            left -= amount
            ym to left
        }
    }

    /** Tổng còn lại theo từng khoản nợ: debtId -> (số kỳ còn lại, tổng tiền). */
    fun remainingByDebt(list: List<Installment>): Map<Long, Pair<Int, Long>> =
        unpaid(list).groupBy { it.debtId }.mapValues { (_, v) -> v.size to v.sumOf { it.amount } }

    /**
     * Mô phỏng tất toán sớm các khoản nợ trong [selected].
     * [payoffOverride] = số tiền tất toán thực tế nếu khác tổng các kỳ còn lại (ví dụ được giảm phí).
     */
    fun simulate(
        money: Long,
        list: List<Installment>,
        selected: Set<Long>,
        payoffOverride: Long?,
    ): SimResult {
        val selectedUnpaid = unpaid(list).filter { it.debtId in selected }
        val remainingSelected = selectedUnpaid.sumOf { it.amount }
        val payoff = payoffOverride ?: remainingSelected
        val rest = list.filter { it.debtId !in selected }
        val moneyAfter = money - payoff
        return SimResult(
            remainingOfSelected = remainingSelected,
            payoff = payoff,
            saved = remainingSelected - payoff,
            moneyAfter = moneyAfter,
            canAfford = moneyAfter >= 0,
            peakBefore = monthly(list).maxOfOrNull { it.second } ?: 0L,
            peakAfter = monthly(rest).maxOfOrNull { it.second } ?: 0L,
            freeDayBefore = debtFreeDay(list),
            freeDayAfter = debtFreeDay(rest),
            shortfallAfter = shortfall(moneyAfter, rest),
        )
    }
}
