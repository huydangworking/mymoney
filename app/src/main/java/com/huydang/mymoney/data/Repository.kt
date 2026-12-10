package com.huydang.mymoney.data

import androidx.room.withTransaction
import com.huydang.mymoney.util.Fmt
import java.time.LocalDate

class Repository(private val db: AppDatabase) {
    val accounts = db.accounts().observeAll()
    val debts = db.debts().observeAll()
    val installments = db.installments().observeAll()
    val txns = db.txns().observeAll()
    val subscriptions = db.subscriptions().observeAll()
    val funds = db.funds().observeAll()

    // ---------- Tài khoản ----------

    suspend fun saveAccount(a: Account) {
        if (a.id == 0L) db.accounts().insert(a.copy(sortOrder = db.accounts().count()))
        else db.accounts().update(a)
    }

    suspend fun deleteAccount(a: Account) = db.accounts().delete(a)

    // ---------- Khoản nợ & các kỳ trả ----------

    /**
     * Lưu khoản nợ. Nếu [count] > 0 và [amount] > 0 thì sinh thêm [count] kỳ trả hằng tháng
     * bắt đầu từ [startDay]. Kỳ chưa trả trùng ngày sẽ được cập nhật số tiền, kỳ đã trả giữ nguyên.
     */
    suspend fun saveDebt(existing: Debt?, name: String, startDay: Long, count: Int, amount: Long) =
        db.withTransaction {
            val debtId = if (existing == null) {
                db.debts().insert(Debt(name = name, sortOrder = db.debts().count()))
            } else {
                db.debts().update(existing.copy(name = name))
                existing.id
            }
            if (count > 0 && amount > 0) {
                val start = LocalDate.ofEpochDay(startDay)
                val toInsert = mutableListOf<Installment>()
                for (i in 0 until count.coerceAtMost(120)) {
                    val day = start.plusMonths(i.toLong()).toEpochDay()
                    val old = db.installments().find(debtId, day)
                    when {
                        old == null -> toInsert.add(Installment(debtId = debtId, dueDay = day, amount = amount))
                        !old.paid -> db.installments().update(old.copy(amount = amount))
                    }
                }
                if (toInsert.isNotEmpty()) db.installments().insertAll(toInsert)
            }
        }

    suspend fun deleteDebt(d: Debt) = db.debts().delete(d)

    suspend fun updateInstallmentAmount(i: Installment, amount: Long) {
        if (!i.paid) db.installments().update(i.copy(amount = amount))
    }

    suspend fun deleteInstallment(i: Installment) {
        if (!i.paid) db.installments().delete(i)
    }

    /** Đánh dấu đã trả; nếu có [accountId] thì trừ tiền tài khoản và ghi lịch sử giao dịch. */
    suspend fun payInstallments(ids: List<Long>, accountId: Long?, day: Long) = db.withTransaction {
        for (id in ids) {
            val ins = db.installments().get(id) ?: continue
            if (ins.paid) continue
            db.installments().update(ins.copy(paid = true, paidDay = day, paidAccountId = accountId))
            if (accountId != null) {
                db.accounts().adjust(accountId, -ins.amount)
                val debtName = db.debts().get(ins.debtId)?.name ?: "Nợ"
                db.txns().insert(
                    Txn(
                        type = TxnType.DEBT_PAY,
                        amount = ins.amount,
                        accountId = accountId,
                        category = "Trả nợ",
                        note = "$debtName - kỳ ${Fmt.date(ins.dueDay)}",
                        day = day,
                        installmentId = ins.id,
                    ),
                )
            }
        }
    }

    /** Hoàn tác "đã trả": hoàn lại tiền vào tài khoản và xóa giao dịch tương ứng. */
    suspend fun undoPaid(ids: List<Long>) = db.withTransaction {
        for (id in ids) {
            val ins = db.installments().get(id) ?: continue
            if (!ins.paid) continue
            val t = db.txns().byInstallment(id)
            if (t != null) {
                t.accountId?.let { db.accounts().adjust(it, t.amount) }
                db.txns().delete(t)
            }
            db.installments().update(ins.copy(paid = false, paidDay = null, paidAccountId = null))
        }
    }

    // ---------- Thu / chi ----------

    private suspend fun applyTxn(t: Txn, sign: Int) {
        val a = t.amount * sign
        when (t.type) {
            TxnType.INCOME -> t.accountId?.let { db.accounts().adjust(it, a) }
            TxnType.EXPENSE, TxnType.DEBT_PAY -> t.accountId?.let { db.accounts().adjust(it, -a) }
            TxnType.TRANSFER -> {
                t.accountId?.let { db.accounts().adjust(it, -a) }
                t.toAccountId?.let { db.accounts().adjust(it, a) }
            }
        }
    }

    suspend fun saveTxn(old: Txn?, new: Txn) = db.withTransaction {
        if (old == null) {
            db.txns().insert(new)
        } else {
            applyTxn(old, -1)
            db.txns().update(new)
        }
        applyTxn(new, 1)
    }

    suspend fun deleteTxn(t: Txn) = db.withTransaction {
        applyTxn(t, -1)
        db.txns().delete(t)
    }

    // ---------- Gia hạn phần mềm ----------

    suspend fun saveSubscription(s: Subscription) {
        if (s.id == 0L) db.subscriptions().insert(s) else db.subscriptions().update(s)
    }

    suspend fun deleteSubscription(s: Subscription) = db.subscriptions().delete(s)

    suspend fun renewSubscription(s: Subscription) {
        val next = LocalDate.ofEpochDay(s.nextDay).plusMonths(s.periodMonths.toLong()).toEpochDay()
        db.subscriptions().update(s.copy(nextDay = next))
    }

    // ---------- Tiền note ----------

    suspend fun saveFund(f: Fund) {
        if (f.id == 0L) db.funds().insert(f) else db.funds().update(f)
    }

    suspend fun deleteFund(f: Fund) = db.funds().delete(f)

    // ---------- Dữ liệu mẫu từ bảng cũ ----------

    suspend fun seedFromSheet() = db.withTransaction {
        val accDao = db.accounts()
        var order = accDao.count()
        accDao.insert(Account(name = "MB Bank", balance = 0, sortOrder = order++))
        accDao.insert(Account(name = "MBS", balance = 15_564_000, sortOrder = order++))
        accDao.insert(Account(name = "Techcombank", balance = 0, sortOrder = order++))
        accDao.insert(Account(name = "Tiền mặt", balance = 0, sortOrder = order++))
        accDao.insert(
            Account(name = "Tiền mặt (không tính)", balance = 300_000, includeInTotal = false, sortOrder = order++),
        )

        // 14 kỳ: 5/12/2026, 5/1/2027 ... 5/1/2028 (đúng như bảng cũ)
        val tiktok = listOf(406_000L) + List(7) { 335_000L } + List(3) { 102_000L } + List(3) { 0L }
        val spay = listOf(2_016_000L) + List(3) { 2_000_000L } + List(6) { 1_003_000L } +
            listOf(894_000L, 198_000L, 30_000L, 0L)
        val mcredit = List(14) { 1_485_000L }
        val cake = List(12) { 1_342_000L } + List(2) { 0L }

        val start = LocalDate.of(2026, 12, 5)
        val plans = listOf(
            "TikTok PayLater" to tiktok,
            "SPayLater" to spay,
            "Mcredit" to mcredit,
            "Cake" to cake,
        )
        var debtOrder = db.debts().count()
        for ((name, amounts) in plans) {
            val id = db.debts().insert(Debt(name = name, sortOrder = debtOrder++))
            val list = amounts.mapIndexedNotNull { i, amt ->
                if (amt <= 0L) {
                    null
                } else {
                    Installment(
                        debtId = id,
                        dueDay = start.plusMonths(i.toLong()).toEpochDay(),
                        amount = amt,
                        // Kỳ đầu (5/12/2026) trong bảng đã được tick: số dư hiện tại đã phản ánh việc này.
                        paid = i == 0,
                        paidDay = if (i == 0) start.toEpochDay() else null,
                    )
                }
            }
            db.installments().insertAll(list)
        }
        db.funds().insert(Fund(name = "Tiền note", amount = 15_600_000))
        db.subscriptions().insert(
            Subscription(
                name = "CapCut",
                amount = 622_000,
                nextDay = LocalDate.of(2027, 12, 1).toEpochDay(),
                periodMonths = 12,
            ),
        )
    }

    suspend fun wipeAll() = db.clearAllTables()
}
