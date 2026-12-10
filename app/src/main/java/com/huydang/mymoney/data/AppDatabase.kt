package com.huydang.mymoney.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        Account::class,
        Debt::class,
        Installment::class,
        Txn::class,
        Subscription::class,
        Fund::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun accounts(): AccountDao
    abstract fun debts(): DebtDao
    abstract fun installments(): InstallmentDao
    abstract fun txns(): TxnDao
    abstract fun subscriptions(): SubscriptionDao
    abstract fun funds(): FundDao

    companion object {
        @Volatile
        private var instance: AppDatabase? = null

        fun get(context: Context): AppDatabase =
            instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "mymoney.db",
                ).build().also { instance = it }
            }
    }
}
