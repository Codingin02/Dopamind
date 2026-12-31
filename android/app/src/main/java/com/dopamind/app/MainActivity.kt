package com.dopamind.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference

class MainActivity : AppCompatActivity() {

    private val prefs by lazy { getSharedPreferences("dopamind_prefs", Context.MODE_PRIVATE) }
    private val keyServerUrl = "server_url"
    private val defaultPort = 3740

    private lateinit var rootFrame: FrameLayout
    private lateinit var webView: WebView
    private lateinit var connectContainer: ScrollView
    private lateinit var urlInput: EditText
    private lateinit var statusText: TextView
    private lateinit var connectBtn: Button
    private lateinit var scanBtn: Button
    private lateinit var spinner: ProgressBar

    private var currentServerUrl: String = ""
    private var showingWeb = false
    private var pendingPermissionRequest: PermissionRequest? = null
    private val bgExecutor = Executors.newSingleThreadExecutor()

    private val audioPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (granted && req != null) {
            req.grant(req.resources)
        } else {
            req?.deny()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        rootFrame = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0B0D10"))
        }

        buildWebView()
        buildConnectScreen()

        rootFrame.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        rootFrame.addView(
            connectContainer,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootFrame)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (showingWeb) {
                    webView.evaluateJavascript(
                        "(function(){var e=new Event('dopamind:back',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;})()"
                    ) { result ->
                        if (result == "false") {
                            moveTaskToBack(true)
                        }
                    }
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        val saved = prefs.getString(keyServerUrl, "")?.trim().orEmpty()
        if (saved.isNotEmpty()) {
            urlInput.setText(saved)
            tryConnect(saved, autoFallbackToScreen = true)
        } else {
            showConnectScreen("Masukkan alamat server Dopamind di laptop atau tekan Pindai LAN.")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWebView() {
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B0D10"))
            visibility = View.GONE
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                useWideViewPort = true
                loadWithOverviewMode = true
                userAgentString = "$userAgentString DopamindAndroid/1.0"
            }
            addJavascriptInterface(DopamindBridge(), "DopamindAndroid")

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest?) {
                    if (request == null) return
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (wantsAudio) {
                        val has = ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.RECORD_AUDIO
                        ) == PackageManager.PERMISSION_GRANTED
                        if (has) {
                            request.grant(request.resources)
                        } else {
                            pendingPermissionRequest = request
                            audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    } else {
                        request.deny()
                    }
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return false
                    val host = uri.host?.lowercase().orEmpty()
                    val serverHost = runCatching { Uri.parse(currentServerUrl).host?.lowercase().orEmpty() }.getOrDefault("")
                    // Always allow server LAN host inside WebView
                    if (host == serverHost) return false
                    val isSocialHost = host.endsWith("tiktok.com") || host.endsWith("instagram.com") || host.endsWith("tiktokcdn.com") || host.endsWith("cdninstagram.com")
                    // Allow embedded iframes inside WebView, but open direct main-frame taps in the REAL native TikTok/Instagram app!
                    if (isSocialHost && request.isForMainFrame == false) return false
                    if (uri.scheme == "http" || uri.scheme == "https") {
                        runCatching {
                            startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        }
                        return true
                    }
                    return false
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame == true) {
                        runOnUiThread {
                            showConnectScreen("Koneksi ke server laptop terputus. Pastikan server laptop masih menyala di Wi-Fi yang sama.")
                        }
                    }
                }
            }
        }
    }

    private fun dp(v: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP,
        v.toFloat(),
        resources.displayMetrics
    ).toInt()

    private fun roundedBg(fillHex: String, strokeHex: String? = null, radiusDp: Int = 14): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radiusDp).toFloat()
            setColor(Color.parseColor(fillHex))
            if (strokeHex != null) setStroke(dp(1), Color.parseColor(strokeHex))
        }

    private fun buildConnectScreen() {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = roundedBg("#13161C", "#262B35", 20)
            setPadding(dp(22), dp(24), dp(22), dp(24))
        }

        val badge = TextView(this).apply {
            text = "DOPAMIND · ANDROID (OPSI B)"
            setTextColor(Color.parseColor("#25F4EE"))
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            letterSpacing = 0.08f
        }

        val title = TextView(this).apply {
            text = "Hubungkan ke Server Laptop"
            setTextColor(Color.WHITE)
            textSize = 22f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(8), 0, dp(8))
        }

        val subtitle = TextView(this).apply {
            text = "Versi Android hanya memakai Opsi B (embed resmi TikTok/IG + teks) dan membutuhkan server laptop menyala terlebih dahulu (jalankan Dopamind.bat atau npm start) di Wi-Fi yang sama."
            setTextColor(Color.parseColor("#A1A1AA"))
            textSize = 13f
            setLineSpacing(dp(4).toFloat(), 1f)
            setPadding(0, 0, 0, dp(18))
        }

        val label = TextView(this).apply {
            text = "Alamat Server Laptop"
            setTextColor(Color.parseColor("#D4D4D8"))
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, 0, 0, dp(6))
        }

        urlInput = EditText(this).apply {
            hint = "http://192.168.1.2:3740"
            setHintTextColor(Color.parseColor("#71717A"))
            setTextColor(Color.WHITE)
            textSize = 14f
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            background = roundedBg("#0B0D10", "#333945", 12)
            setPadding(dp(14), dp(12), dp(14), dp(12))
            isSingleLine = true
        }

        spinner = ProgressBar(this).apply {
            visibility = View.GONE
            setPadding(0, dp(12), 0, dp(4))
        }

        statusText = TextView(this).apply {
            text = ""
            setTextColor(Color.parseColor("#FBBF24"))
            textSize = 12f
            setPadding(0, dp(10), 0, dp(14))
        }

        connectBtn = Button(this).apply {
            text = "Sambungkan"
            isAllCaps = false
            setTextColor(Color.BLACK)
            typeface = Typeface.DEFAULT_BOLD
            textSize = 14f
            background = roundedBg("#21C063", null, 12)
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setOnClickListener {
                val raw = urlInput.text.toString().trim()
                if (raw.isEmpty()) {
                    statusText.setTextColor(Color.parseColor("#FB7185"))
                    statusText.text = "Isi alamat IP laptop terlebih dahulu (contoh: http://192.168.1.2:3740)."
                } else {
                    tryConnect(raw, autoFallbackToScreen = false)
                }
            }
        }

        val btnSpacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(10)
            )
        }

        scanBtn = Button(this).apply {
            text = "Pindai Wi-Fi / LAN Otomatis"
            isAllCaps = false
            setTextColor(Color.parseColor("#25F4EE"))
            typeface = Typeface.DEFAULT_BOLD
            textSize = 13f
            background = roundedBg("#0F2429", "#25F4EE", 12)
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setOnClickListener { scanLanForServer() }
        }

        val tip = TextView(this).apply {
            text = "Tips: Jika tidak ketemu otomatis, pastikan Firewall Windows mengizinkan port TCP 3740 pada profil jaringan Private (bisa diaktifkan lewat Setup.bat)."
            setTextColor(Color.parseColor("#71717A"))
            textSize = 11f
            setLineSpacing(dp(3).toFloat(), 1f)
            setPadding(0, dp(16), 0, 0)
        }

        card.addView(badge)
        card.addView(title)
        card.addView(subtitle)
        card.addView(label)
        card.addView(urlInput)
        card.addView(spinner)
        card.addView(statusText)
        card.addView(connectBtn)
        card.addView(btnSpacer)
        card.addView(scanBtn)
        card.addView(tip)

        val outer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(36), dp(20), dp(36))
            addView(
                card,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
        }

        connectContainer = ScrollView(this).apply {
            isFillViewport = true
            setBackgroundColor(Color.parseColor("#0B0D10"))
            addView(outer)
        }
    }

    private fun normalizeServerUrl(raw: String): String {
        var s = raw.trim().trimEnd('/')
        if (!s.startsWith("http://") && !s.startsWith("https://")) {
            s = "http://$s"
        }
        val uri = Uri.parse(s)
        val hasPort = uri.port != -1
        return if (!hasPort && uri.scheme == "http" && !uri.host.isNullOrBlank()) {
            "http://${uri.host}:$defaultPort"
        } else {
            s
        }
    }

    private fun probeHealth(baseUrl: String, timeoutMs: Int = 2000): Boolean {
        return try {
            val conn = (URL("$baseUrl/api/health").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
            }
            if (conn.responseCode != 200) return false
            val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
            val json = JSONObject(body)
            json.optBoolean("ok", false) && json.optString("app") == "dopamind"
        } catch (_: Exception) {
            false
        }
    }

    private fun tryConnect(rawUrl: String, autoFallbackToScreen: Boolean) {
        val baseUrl = normalizeServerUrl(rawUrl)
        setBusy(true, "Mengecek server di $baseUrl ...")
        bgExecutor.execute {
            val ok = probeHealth(baseUrl, 2500)
            runOnUiThread {
                setBusy(false, "")
                if (ok) {
                    currentServerUrl = baseUrl
                    prefs.edit().putString(keyServerUrl, baseUrl).apply()
                    openWebClient(baseUrl)
                } else {
                    val msg = if (autoFallbackToScreen) {
                        "Server laptop di $baseUrl belum aktif. Nyalakan Dopamind.bat lalu tekan Sambungkan."
                    } else {
                        "Tidak bisa terhubung ke $baseUrl. Pastikan server Dopamind nyala di laptop dan HP di Wi-Fi sama."
                    }
                    showConnectScreen(msg, isError = true)
                }
            }
        }
    }

    private fun scanLanForServer() {
        setBusy(true, "Memindai Wi-Fi / LAN untuk port $defaultPort ...")
        bgExecutor.execute {
            val prefix = findLocalSubnetPrefix()
            if (prefix == null) {
                runOnUiThread {
                    setBusy(false, "")
                    showConnectScreen("Tidak menemukan jaringan Wi-Fi lokal. Pastikan HP terhubung ke Wi-Fi yang sama dengan laptop.", isError = true)
                }
                return@execute
            }

            val found = AtomicReference<String?>(null)
            val pool = Executors.newFixedThreadPool(32)
            for (i in 1..254) {
                val candidate = "http://$prefix.$i:$defaultPort"
                pool.submit {
                    if (found.get() == null && probeHealth(candidate, 450)) {
                        found.compareAndSet(null, candidate)
                    }
                }
            }
            pool.shutdown()
            pool.awaitTermination(8, java.util.concurrent.TimeUnit.SECONDS)

            val hit = found.get()
            runOnUiThread {
                setBusy(false, "")
                if (hit != null) {
                    urlInput.setText(hit)
                    currentServerUrl = hit
                    prefs.edit().putString(keyServerUrl, hit).apply()
                    openWebClient(hit)
                } else {
                    showConnectScreen(
                        "Server tidak ditemukan di $prefix.1–254:$defaultPort. Pastikan Dopamind.bat menyala dan Firewall port 3740 terbuka.",
                        isError = true
                    )
                }
            }
        }
    }

    private fun findLocalSubnetPrefix(): String? {
        return try {
            val ifaces = NetworkInterface.getNetworkInterfaces()
            while (ifaces.hasMoreElements()) {
                val ni = ifaces.nextElement()
                if (!ni.isUp || ni.isLoopback) continue
                val addrs = ni.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress ?: continue
                        if (ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172.")) {
                            val parts = ip.split(".")
                            if (parts.size == 4) return "${parts[0]}.${parts[1]}.${parts[2]}"
                        }
                    }
                }
            }
            null
        } catch (_: Exception) {
            null
        }
    }

    private fun openWebClient(baseUrl: String) {
        showingWeb = true
        connectContainer.visibility = View.GONE
        webView.visibility = View.VISIBLE
        webView.loadUrl("$baseUrl/?platform=android")
    }

    private fun showConnectScreen(message: String, isError: Boolean = false) {
        showingWeb = false
        webView.visibility = View.GONE
        connectContainer.visibility = View.VISIBLE
        statusText.setTextColor(Color.parseColor(if (isError) "#FB7185" else "#25F4EE"))
        statusText.text = message
    }

    private fun setBusy(busy: Boolean, msg: String) {
        spinner.visibility = if (busy) View.VISIBLE else View.GONE
        connectBtn.isEnabled = !busy
        scanBtn.isEnabled = !busy
        if (msg.isNotEmpty()) {
            statusText.setTextColor(Color.parseColor("#25F4EE"))
            statusText.text = msg
        }
    }

    inner class DopamindBridge {
        @JavascriptInterface
        fun isAndroid(): Boolean = true

        @JavascriptInterface
        fun getServerUrl(): String = currentServerUrl

        @JavascriptInterface
        fun openServerSettings() {
            runOnUiThread {
                urlInput.setText(currentServerUrl)
                showConnectScreen("Ubah alamat server laptop atau pindai ulang LAN.")
            }
        }

        @JavascriptInterface
        fun readClipboard(): String {
            return try {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                val clip = cm.primaryClip
                if (clip != null && clip.itemCount > 0) {
                    clip.getItemAt(0).coerceToText(this@MainActivity).toString()
                } else ""
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Dopamind", text))
            }
        }

        @JavascriptInterface
        fun openExternalApp(url: String) {
            runOnUiThread {
                runCatching {
                    val uri = Uri.parse(url.trim())
                    if (uri.scheme == "http" || uri.scheme == "https") {
                        startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        bgExecutor.shutdownNow()
        webView.destroy()
        super.onDestroy()
    }
}
