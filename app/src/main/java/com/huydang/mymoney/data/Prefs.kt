package com.huydang.mymoney.data

import android.content.Context
import android.util.Base64
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "settings")

/** Cài đặt cục bộ: ẩn số dư, chặn chụp màn hình, mã PIN (chỉ lưu băm PBKDF2 + salt). */
class Prefs(private val context: Context) {
    private val hideKey = booleanPreferencesKey("hide_amounts")
    private val secureKey = booleanPreferencesKey("secure_screen")
    private val pinHashKey = stringPreferencesKey("pin_hash")
    private val pinSaltKey = stringPreferencesKey("pin_salt")

    val hideAmounts: Flow<Boolean> = context.dataStore.data.map { it[hideKey] ?: false }
    val secureScreen: Flow<Boolean> = context.dataStore.data.map { it[secureKey] ?: true }
    val pinEnabled: Flow<Boolean> = context.dataStore.data.map { it[pinHashKey] != null }

    suspend fun setHide(v: Boolean) {
        context.dataStore.edit { it[hideKey] = v }
    }

    suspend fun setSecure(v: Boolean) {
        context.dataStore.edit { it[secureKey] = v }
    }

    suspend fun setPin(pin: String) {
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val hash = hash(pin, salt)
        context.dataStore.edit {
            it[pinSaltKey] = Base64.encodeToString(salt, Base64.NO_WRAP)
            it[pinHashKey] = hash
        }
    }

    suspend fun clearPin() {
        context.dataStore.edit {
            it.remove(pinHashKey)
            it.remove(pinSaltKey)
        }
    }

    /** true nếu đúng PIN (hoặc chưa đặt PIN). */
    suspend fun verify(pin: String): Boolean {
        val p = context.dataStore.data.first()
        val stored = p[pinHashKey] ?: return true
        val salt = p[pinSaltKey]?.let { Base64.decode(it, Base64.NO_WRAP) } ?: return false
        return MessageDigest.isEqual(stored.toByteArray(), hash(pin, salt).toByteArray())
    }

    private fun hash(pin: String, salt: ByteArray): String {
        val spec = PBEKeySpec(pin.toCharArray(), salt, 120_000, 256)
        val bytes = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return Base64.encodeToString(bytes, Base64.NO_WRAP)
    }
}
