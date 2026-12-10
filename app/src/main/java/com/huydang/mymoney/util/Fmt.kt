package com.huydang.mymoney.util

import java.time.LocalDate
import java.time.YearMonth
import kotlin.math.abs

object Fmt {
    /** 15564000 -> "15.564.000đ" */
    fun money(v: Long): String {
        val s = abs(v).toString()
        val sb = StringBuilder()
        for ((i, c) in s.withIndex()) {
            if (i > 0 && (s.length - i) % 3 == 0) sb.append('.')
            sb.append(c)
        }
        return (if (v < 0) "-" else "") + sb.toString() + "đ"
    }

    /** Rút gọn cho biểu đồ: 5162000 -> "5,2tr". */
    fun short(v: Long): String = when {
        abs(v) >= 1_000_000 -> String.format(java.util.Locale.US, "%.1f", v / 1_000_000.0).replace('.', ',') + "tr"
        abs(v) >= 1_000 -> (v / 1_000).toString() + "k"
        else -> v.toString()
    }

    fun date(day: Long): String {
        val d = LocalDate.ofEpochDay(day)
        return "${d.dayOfMonth}/${d.monthValue}/${d.year}"
    }

    fun month(ym: YearMonth): String = "${ym.monthValue}/${ym.year}"

    fun today(): Long = LocalDate.now().toEpochDay()

    /** Số ngày từ hôm nay đến day (âm = đã quá). */
    fun daysUntil(day: Long): Long = day - today()

    fun dueLabel(day: Long): String {
        val d = daysUntil(day)
        return when {
            d == 0L -> "Hôm nay"
            d > 0 -> "Còn $d ngày"
            else -> "Quá hạn ${-d} ngày"
        }
    }
}
