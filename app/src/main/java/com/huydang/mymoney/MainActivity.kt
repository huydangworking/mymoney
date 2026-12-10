package com.huydang.mymoney

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import com.huydang.mymoney.ui.AppRoot
import com.huydang.mymoney.ui.AppViewModel
import com.huydang.mymoney.ui.MyMoneyTheme

class MainActivity : ComponentActivity() {
    private val vm: AppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Bật sẵn từ đầu để không lộ nội dung trong màn hình đa nhiệm; có thể tắt trong "Khác".
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        enableEdgeToEdge()
        setContent {
            MyMoneyTheme { AppRoot(vm) }
        }
    }

    override fun onStop() {
        super.onStop()
        // Thoát ra / tắt màn hình thì khóa lại (trừ khi chỉ xoay màn hình).
        if (!isChangingConfigurations) vm.lock()
    }
}
