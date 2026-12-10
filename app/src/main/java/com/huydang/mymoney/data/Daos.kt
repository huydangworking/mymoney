package com.huydang.mymoney.data

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface AccountDao {
    @Query("SELECT * FROM accounts ORDER BY sortOrder, id")
    fun observeAll(): Flow<List<Account>>

    @Query("SELECT COUNT(*) FROM accounts")
    suspend fun count(): Int

    @Insert
    suspend fun insert(a: Account): Long

    @Update
    suspend fun update(a: Account)

    @Delete
    suspend fun delete(a: Account)

    @Query("UPDATE accounts SET balance = balance + :delta WHERE id = :id")
    suspend fun adjust(id: Long, delta: Long)
}

@Dao
interface DebtDao {
    @Query("SELECT * FROM debts ORDER BY sortOrder, id")
    fun observeAll(): Flow<List<Debt>>

    @Query("SELECT COUNT(*) FROM debts")
    suspend fun count(): Int

    @Query("SELECT * FROM debts WHERE id = :id")
    suspend fun get(id: Long): Debt?

    @Insert
    suspend fun insert(d: Debt): Long

    @Update
    suspend fun update(d: Debt)

    @Delete
    suspend fun delete(d: Debt)
}

@Dao
interface InstallmentDao {
    @Query("SELECT * FROM installments ORDER BY dueDay, debtId")
    fun observeAll(): Flow<List<Installment>>

    @Query("SELECT * FROM installments WHERE id = :id")
    suspend fun get(id: Long): Installment?

    @Query("SELECT * FROM installments WHERE debtId = :debtId AND dueDay = :day LIMIT 1")
    suspend fun find(debtId: Long, day: Long): Installment?

    @Insert
    suspend fun insertAll(list: List<Installment>)

    @Update
    suspend fun update(i: Installment)

    @Delete
    suspend fun delete(i: Installment)
}

@Dao
interface TxnDao {
    @Query("SELECT * FROM transactions ORDER BY day DESC, createdAt DESC")
    fun observeAll(): Flow<List<Txn>>

    @Query("SELECT * FROM transactions WHERE installmentId = :installmentId LIMIT 1")
    suspend fun byInstallment(installmentId: Long): Txn?

    @Insert
    suspend fun insert(t: Txn): Long

    @Update
    suspend fun update(t: Txn)

    @Delete
    suspend fun delete(t: Txn)
}

@Dao
interface SubscriptionDao {
    @Query("SELECT * FROM subscriptions ORDER BY nextDay, id")
    fun observeAll(): Flow<List<Subscription>>

    @Insert
    suspend fun insert(s: Subscription): Long

    @Update
    suspend fun update(s: Subscription)

    @Delete
    suspend fun delete(s: Subscription)
}

@Dao
interface FundDao {
    @Query("SELECT * FROM funds ORDER BY id")
    fun observeAll(): Flow<List<Fund>>

    @Insert
    suspend fun insert(f: Fund): Long

    @Update
    suspend fun update(f: Fund)

    @Delete
    suspend fun delete(f: Fund)
}
