package com.cameronamer.telegramdrive

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Bundle
import android.os.Environment
import android.os.StatFs
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.util.Log
import android.webkit.WebView
import android.view.WindowManager

class MainActivity : TauriActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        appContext = applicationContext
        activityRef = this
        applyPrivacy()
        WebView.setWebContentsDebuggingEnabled(true)
    }

    companion object {
        @Volatile private var appContext: Context? = null
        @Volatile private var activityRef: MainActivity? = null
        @Volatile private var hideScreen: Boolean = false

        private fun prefs() = appContext
            ?.getSharedPreferences("td_secure_prefs", Context.MODE_PRIVATE)

        private fun applyPrivacy() {
            activityRef?.window?.let { w ->
                if (hideScreen) w.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
                else w.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
        }

        @JvmStatic fun getSupporterSecret(key: String?): String? {
            Log.i("TDNative", "getSupporterSecret called, ctx=" + (appContext != null))
            return key?.let { prefs()?.getString(it, null) }
        }

        @JvmStatic fun putSupporterSecret(key: String?, value: String?): Boolean {
            Log.i("TDNative", "putSupporterSecret called, ctx=" + (appContext != null))
            if (key == null || value == null) return false
            return prefs()?.edit()?.putString(key, value)?.commit() ?: false
        }

        @JvmStatic fun deleteSupporterSecret(key: String?): Boolean {
            if (key == null) return false
            return prefs()?.edit()?.remove(key)?.commit() ?: false
        }

        @JvmStatic fun isDeviceAuthenticationAvailable(): Boolean = false

        @JvmStatic fun authenticateForSensitiveAction(reason: String?): Boolean = true

        @JvmStatic fun configurePrivacy(hideScreen: Boolean, hideThumbnails: Boolean, mode: Int): Boolean {
            this.hideScreen = hideScreen
            applyPrivacy()
            return true
        }

        @JvmStatic fun configureTransferRecovery(a: Boolean, b: Boolean, c: Boolean, d: Boolean) = Unit

        @JvmStatic fun getAndClearPendingTransferAction(): String? = null

        @JvmStatic fun getAndClearShareCount(): Int = 0

        @JvmStatic fun getCachedPath(uri: String?): String? = null

        @JvmStatic fun getLocalFileFromUri(uri: String?): String? = null

        @JvmStatic fun removeCachedPath(path: String?) = Unit

        @JvmStatic fun listCachedFiles(): String = "[]"

        @JvmStatic fun getDeviceDownloadsJson(): String =
            """{"bytes":0,"fileCount":0,"measured":false}"""

        @JvmStatic fun getSystemDiagnosticsJson(): String = "{}"

        @JvmStatic fun getPlaybackHistory(): String = "[]"

        @JvmStatic fun getTransferEnvironmentJson(): String {
            val ctx = appContext
            var connected = true; var wifi = false; var metered = false
            var powerSave = false; var backgroundRestricted = false
            var freeBytes = 0L
            if (ctx != null) {
                try {
                    val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                    val net = cm.activeNetwork
                    if (net != null) {
                        val caps = cm.getNetworkCapabilities(net)
                        connected = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                        wifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
                        metered = cm.isActiveNetworkMetered
                    } else { connected = false }
                } catch (_: Exception) {}
                try { powerSave = (ctx.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isPowerSaveMode } catch (_: Exception) {}
                try {
                    val app = ctx.packageName
                    val pm = ctx.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
                    backgroundRestricted = false
                } catch (_: Exception) {}
                try {
                    val dir = Environment.getExternalStorageDirectory()
                    freeBytes = StatFs(dir.path).availableBytes
                } catch (_: Exception) {}
            }
            var charging = false; var batteryLow = false; var storageLow = false
            if (ctx != null) {
                try {
                    val bat = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                    if (bat != null) {
                        val status = bat.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
                        charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
                        val level = bat.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
                        val scale = bat.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
                        val pct = if (level >= 0 && scale > 0) level * 100 / scale else 100
                        batteryLow = pct <= 15 && !charging
                    }
                } catch (_: Exception) {}
                storageLow = freeBytes in 1 until 512L * 1024 * 1024
            }
            return """{"connected":$connected,"wifi":$wifi,"metered":$metered,"roaming":false,"charging":$charging,"batteryLow":$batteryLow,"storageLow":$storageLow,"freeBytes":$freeBytes,"powerSaveMode":$powerSave,"backgroundRestricted":$backgroundRestricted,"isTelevision":false}"""
        }

        @JvmStatic fun isNetworkAvailable(): Boolean {
            val ctx = appContext ?: return true
            return try {
                val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                val net = cm.activeNetwork
                net != null && cm.getNetworkCapabilities(net)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
            } catch (_: Exception) { true }
        }

        @JvmStatic fun saveFileToPublicDownloads(path: String?, fileName: String?, mimeType: String?): Boolean = false

        @JvmStatic fun openFileExternally(path: String?, mimeType: String?): Boolean = false

        @JvmStatic fun openMediaStream(a: String?, b: String?, c: String?, d: String?, e: String?): Boolean = false

        @JvmStatic fun startService(ctx: Context?) = Unit

        @JvmStatic fun stopService(ctx: Context?) = Unit

        @JvmStatic fun updateService(ctx: Context?, a: Int, b: Int, c: Long, d: Boolean) = Unit
    }
}
