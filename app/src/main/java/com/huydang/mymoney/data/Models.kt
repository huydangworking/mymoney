package com.huydang.mymoney.data

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

/** Tài khoản / ví (MB, MBS, Techcombank, tiền mặt...). */
@Entity(tableName = "accounts")
data class Account(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val balance: Long,
    /** false = không cộng vào "Tổng tiền" (giống ô "tiền mặt (ko tính)"). */
    val includeInTotal: Boolean = true,
    val sortOrder: Int = 0,
)

/** Một khoản nợ / nhà cung cấp (TikTok PayLater, SPayLater, Mcredit, Cake...). */
@Entity(tableName = "debts")
data class Debt(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val sortOrder: Int = 0,
)

/** Một kỳ trả của một khoản nợ. dueDay = LocalDate.toEpochDay(). */
@Entity(
    tableName = "installments",
    foreignKeys = [
        ForeignKey(
            entity = Debt::class,
            parentColumns = ["id"],
            childColumns = ["debtId"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [Index("debtId"), Index("dueDay")],
)
data class Installment(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val debtId: Long,
    val dueDay: Long,
    val amount: Long,
    val paid: Boolean = false,
    val paidDay: Long? = null,
    val paidAccountId: Long? = null,
)

enum class TxnType { INCOME, EXPENSE, TRANSFER, DEBT_PAY }

@Entity(tableName = "transactions", indices = [Index("day")])
data class Txn(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val type: TxnType,
    val amount: Long,
    val accountId: Long?,
    val toAccountId: Long? = null,
    val category: String = "",
    val note: String = "",
    val day: Long,
    val createdAt: Long = System.currentTimeMillis(),
    val installmentId: Long? = null,
)

/** Phần mềm / dịch vụ gia hạn định kỳ (CapCut...). */
@Entity(tableName = "subscriptions")
data class Subscription(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val amount: Long,
    val nextDay: Long,
    val periodMonths: Int = 12,
)

/** Khoản "tiền note": số tiền ghi chú riêng, KHÔNG tính vào tổng tiền. */
@Entity(tableName = "funds")
data class Fund(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val amount: Long,
)
