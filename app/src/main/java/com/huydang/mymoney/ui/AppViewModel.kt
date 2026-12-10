package com.huydang.mymoney.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.huydang.mymoney.data.Account
import com.huydang.mymoney.data.AppDatabase
import com.huydang.mymoney.data.Debt
import com.huydang.mymoney.data.Fund
import com.huydang.mymoney.data.Installment
import com.huydang.mymoney.data.Prefs
import com.huydang.mymoney.data.Repository
import com.huydang.mymoney.data.Subscription
import com.huydang.mymoney.data.Txn
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = Repository(AppDatabase.get(app))
    private val prefs = Prefs(app)

    private fun <T> kotlinx.coroutines.flow.Flow<List<T>>.state(): StateFlow<List<T>> =
        stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val accounts = repo.accounts.state()
    val debts = repo.debts.state()
    val installments = repo.installments.state()
    val txns = repo.txns.state()
    val subscriptions = repo.subscriptions.state()
    val funds = repo.funds.state()

    // ---------- Cài đặt / PIN ----------

    val hideAmounts: StateFlow<Boolean> = prefs.hideAmounts.stateIn(viewModelScope, SharingStarted.Eagerly, false)
    val secureScreen: StateFlow<Boolean> = prefs.secureScreen.stateIn(viewModelScope, SharingStarted.Eagerly, true)

    /** null = chưa đọc xong cài đặt. */
    val pinEnabled: StateFlow<Boolean?> =
        prefs.pinEnabled.map<Boolean, Boolean?> { it }.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    private val _unlocked = MutableStateFlow(false)
    val unlocked: StateFlow<Boolean> = _unlocked.asStateFlow()

    private val _wrongCount = MutableStateFlow(0)
    val wrongCount: StateFlow<Int> = _wrongCount.asStateFlow()

    private val _lockoutUntil = MutableStateFlow(0L)
    val lockoutUntil: StateFlow<Long> = _lockoutUntil.asStateFlow()

    private var fails = 0

    fun lock() {
        _unlocked.value = false
    }

    fun unlock(pin: String) {
        if (System.currentTimeMillis() < _lockoutUntil.value) return
        viewModelScope.launch {
            val ok = verifyPin(pin)
            if (ok) {
                fails = 0
                _wrongCount.value = 0
                _unlocked.value = true
            } else {
                fails++
                _wrongCount.value = fails
                if (fails % 5 == 0) {
                    // Sai 5 lần: khóa 30 giây, mỗi 5 lần tiếp theo khóa lâu hơn.
                    _lockoutUntil.value = System.currentTimeMillis() + 30_000L * (fails / 5)
                }
            }
        }
    }

    suspend fun verifyPin(pin: String): Boolean = withContext(Dispatchers.Default) { prefs.verify(pin) }

    fun setPin(pin: String) {
        viewModelScope.launch {
            withContext(Dispatchers.Default) { prefs.setPin(pin) }
            _unlocked.value = true
        }
    }

    fun clearPin() {
        viewModelScope.launch { prefs.clearPin() }
    }

    fun setHide(v: Boolean) {
        viewModelScope.launch { prefs.setHide(v) }
    }

    fun setSecure(v: Boolean) {
        viewModelScope.launch { prefs.setSecure(v) }
    }

    // ---------- Dữ liệu ----------

    fun saveAccount(a: Account) = viewModelScope.launch { repo.saveAccount(a) }
    fun deleteAccount(a: Account) = viewModelScope.launch { repo.deleteAccount(a) }

    fun saveFund(f: Fund) = viewModelScope.launch { repo.saveFund(f) }
    fun deleteFund(f: Fund) = viewModelScope.launch { repo.deleteFund(f) }

    fun saveDebt(existing: Debt?, name: String, startDay: Long, count: Int, amount: Long) =
        viewModelScope.launch { repo.saveDebt(existing, name, startDay, count, amount) }

    fun deleteDebt(d: Debt) = viewModelScope.launch { repo.deleteDebt(d) }

    fun updateInstallmentAmount(i: Installment, amount: Long) =
        viewModelScope.launch { repo.updateInstallmentAmount(i, amount) }

    fun deleteInstallment(i: Installment) = viewModelScope.launch { repo.deleteInstallment(i) }

    fun pay(ids: List<Long>, accountId: Long?, day: Long) =
        viewModelScope.launch { repo.payInstallments(ids, accountId, day) }

    fun undoPaid(ids: List<Long>) = viewModelScope.launch { repo.undoPaid(ids) }

    fun saveTxn(old: Txn?, new: Txn) = viewModelScope.launch { repo.saveTxn(old, new) }
    fun deleteTxn(t: Txn) = viewModelScope.launch { repo.deleteTxn(t) }

    fun saveSubscription(s: Subscription) = viewModelScope.launch { repo.saveSubscription(s) }
    fun deleteSubscription(s: Subscription) = viewModelScope.launch { repo.deleteSubscription(s) }
    fun renewSubscription(s: Subscription) = viewModelScope.launch { repo.renewSubscription(s) }

    fun seedFromSheet() = viewModelScope.launch { repo.seedFromSheet() }

    fun wipeAll() = viewModelScope.launch(Dispatchers.IO) { repo.wipeAll() }
}
