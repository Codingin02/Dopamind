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
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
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
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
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
    private val allowedExternalHosts = setOf(
        "tiktok.com",
        "www.tiktok.com",
        "m.tiktok.com",
        "vm.tiktok.com",
        "vt.tiktok.com",
        "instagram.com",
        "www.instagram.com",
    )

    private lateinit var rootFrame: FrameLayout
    private lateinit var webView: WebView
    private lateinit var connectContainer: ScrollView
    private lateinit var fullscreenContainer: FrameLayout
    private lateinit var urlInput: EditText
    private lateinit var statusText: TextView
    private lateinit var connectBtn: Button
    private lateinit var scanBtn: Button
    private lateinit var spinner: ProgressBar

    private var currentServerUrl: String = ""
    private var showingWeb = false
    private var latestSafeTopDp = 0
    private var latestSafeBottomDp = 0
    private var pendingPermissionRequest: PermissionRequest? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private val bgExecutor = Executors.newSingleThreadExecutor()

    private val audioPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (granted && req != null) {
            req.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
        } else {
            req?.deny()
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cb = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        if (result.resultCode != RESULT_OK || result.data == null) {
            cb.onReceiveValue(null)
            return@registerForActivityResult
        }
        val data = result.data!!
        val uris = mutableListOf<Uri>()
        val clip = data.clipData
        if (clip != null && clip.itemCount > 0) {
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        } else {
            data.data?.let { uris.add(it) }
        }
        cb.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Never expose WebView contents to remote USB/DevTools inspection in release builds
        WebView.setWebContentsDebuggingEnabled(false)
        applyImmersiveSystemBars()

        rootFrame = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0B0D10"))
        }

        fullscreenContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            visibility = View.GONE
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
        rootFrame.addView(
            fullscreenContainer,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootFrame)

        ViewCompat.setOnApplyWindowInsetsListener(rootFrame) { _, insets ->
            val cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout())
            val nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val topPx = cutout.top
            val bottomPx = maxOf(nav.bottom, ime.bottom)
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            latestSafeTopDp = kotlin.math.ceil(topPx / density).toInt()
            latestSafeBottomDp = kotlin.math.ceil(bottomPx / density).toInt()
            connectContainer.setPadding(0, topPx, 0, bottomPx)
            if (showingWeb) pushSafeInsetsToWebView()
            insets
        }
        ViewCompat.requestApplyInsets(rootFrame)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (customView != null) {
                    hideCustomView()
                    return
                }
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
        if (saved.isNotEmpty() && isAllowedServerUrl(saved)) {
            urlInput.setText(saved)
            tryConnect(saved, autoFallbackToScreen = true)
        } else {
            showConnectScreen("Masukkan alamat server Dopamind di laptop (Wi-Fi lokal) atau tekan Pindai LAN.")
        }
    }

    private fun hideCustomView() {
        customView?.let { fullscreenContainer.removeView(it) }
        customView = null
        fullscreenContainer.visibility = View.GONE
        customViewCallback?.onCustomViewHidden()
        customViewCallback = null
    }

    private fun isPrivateLanHost(host: String): Boolean {
        val h = host.lowercase()
        if (h == "localhost" || h == "127.0.0.1" || h.endsWith(".local")) return true
        val parts = h.split(".")
        if (parts.size != 4) return false
        val nums = parts.map { it.toIntOrNull() ?: return false }
        if (nums.any { it < 0 || it > 255 }) return false
        val (a, b) = nums
        return a == 10 || (a == 192 && b == 168) || (a == 172 && b in 16..31)
    }

    private fun isAllowedServerUrl(rawUrl: String): Boolean {
        val uri = runCatching { Uri.parse(rawUrl) }.getOrNull() ?: return false
        val scheme = uri.scheme?.lowercase().orEmpty()
        val host = uri.host?.lowercase().orEmpty()
        if (host.isEmpty()) return false
        // Allow HTTPS for any host (e.g. private tunnel), or HTTP strictly for local RFC-1918 LAN IPs
        return scheme == "https" || (scheme == "http" && isPrivateLanHost(host))
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWebView() {
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#141517"))
            visibility = View.GONE
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = false
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
                setGeolocationEnabled(false)
                safeBrowsingEnabled = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                textZoom = 100
                userAgentString = "$userAgentString DopamindAndroid/1.0"
            }
            isHorizontalScrollBarEnabled = false
            isVerticalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER
            addJavascriptInterface(DopamindBridge(), "DopamindAndroid")

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest?) {
                    if (request == null) return
                    val serverHost = runCatching { Uri.parse(currentServerUrl).host?.lowercase().orEmpty() }.getOrDefault("")
                    val reqHost = request.origin?.host?.lowercase().orEmpty()
                    // Only allow audio capture from our own local Dopamind server, NEVER third-party iframes
                    val fromLocalServer = serverHost.isNotEmpty() && reqHost == serverHost
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (fromLocalServer && wantsAudio) {
                        val has = ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.RECORD_AUDIO
                        ) == PackageManager.PERMISSION_GRANTED
                        if (has) {
                            request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                        } else {
                            pendingPermissionRequest = request
                            audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    } else {
                        request.deny()
                    }
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                    this@MainActivity.filePathCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams?.createIntent()
                            ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "*/*"
                            }
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        this@MainActivity.filePathCallback = null
                        false
                    }
                }

                override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                    if (customView != null) {
                        callback?.onCustomViewHidden()
                        return
                    }
                    customView = view
                    customViewCallback = callback
                    fullscreenContainer.addView(
                        view,
                        FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT,
                            FrameLayout.LayoutParams.MATCH_PARENT
                        )
                    )
                    fullscreenContainer.visibility = View.VISIBLE
                }

                override fun onHideCustomView() {
                    hideCustomView()
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return false
                    val host = uri.host?.lowercase().orEmpty()
                    val serverHost = runCatching { Uri.parse(currentServerUrl).host?.lowercase().orEmpty() }.getOrDefault("")
                    if (host == serverHost) return false
                    val isSocialHost = host.endsWith("tiktok.com") || host.endsWith("instagram.com") ||
                        host.endsWith("tiktokcdn.com") || host.endsWith("cdninstagram.com")
                    if (isSocialHost && request.isForMainFrame == false) return false
                    if ((uri.scheme == "https" || uri.scheme == "http") && allowedExternalHosts.contains(host)) {
                        runCatching {
                            startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        }
                        return true
                    }
                    return true
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    applyImmersiveSystemBars()
                    pushSafeInsetsToWebView()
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
            background = roundedBg("#1B1D20", "#313337", 18)
            setPadding(dp(22), dp(24), dp(22), dp(24))
        }

        val badge = TextView(this).apply {
            text = "DOPAMIND · ANDROID (OPSI B · PRIVAT)"
            setTextColor(Color.parseColor("#E58E26"))
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            letterSpacing = 0.08f
        }

        val title = TextView(this).apply {
            text = "Hubungkan ke Server Laptop"
            setTextColor(Color.parseColor("#F4EDE2"))
            textSize = 22f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(8), 0, dp(8))
        }

        val subtitle = TextView(this).apply {
            text = "Tidak mengumpulkan data pribadi. Versi Android terhubung langsung ke server laptop kamu di Wi-Fi lokal (hanya alamat LAN privat / HTTPS yang diizinkan)."
            setTextColor(Color.parseColor("#A1A1AA"))
            textSize = 13f
            setLineSpacing(dp(4).toFloat(), 1f)
            setPadding(0, 0, 0, dp(18))
        }

        val label = TextView(this).apply {
            text = "Alamat Server Laptop"
            setTextColor(Color.parseColor("#E4E4E7"))
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, 0, 0, dp(6))
        }

        urlInput = EditText(this).apply {
            hint = "http://192.168.1.2:3740"
            setHintTextColor(Color.parseColor("#71717A"))
            setTextColor(Color.parseColor("#F4EDE2"))
            textSize = 14f
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            background = roundedBg("#141517", "#3A3C41", 12)
            setPadding(dp(14), dp(12), dp(14), dp(12))
            isSingleLine = true
        }

        spinner = ProgressBar(this).apply {
            visibility = View.GONE
            setPadding(0, dp(12), 0, dp(4))
        }

        statusText = TextView(this).apply {
            text = ""
            setTextColor(Color.parseColor("#E58E26"))
            textSize = 12f
            setPadding(0, dp(10), 0, dp(14))
        }

        connectBtn = Button(this).apply {
            text = "Sambungkan"
            isAllCaps = false
            setTextColor(Color.parseColor("#F4EDE2"))
            typeface = Typeface.DEFAULT_BOLD
            textSize = 14f
            background = roundedBg("#D92D20", null, 12)
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setOnClickListener {
                val raw = urlInput.text.toString().trim()
                if (raw.isEmpty()) {
                    statusText.setTextColor(Color.parseColor("#FCA5A5"))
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
            setTextColor(Color.parseColor("#FDE68A"))
            typeface = Typeface.DEFAULT_BOLD
            textSize = 13f
            background = roundedBg("#262019", "#E58E26", 12)
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setOnClickListener { scanLanForServer() }
        }

        val tip = TextView(this).apply {
            text = "Tips: Jika tidak ketemu otomatis, pastikan server laptop aktif dan Firewall Windows mengizinkan TCP 3740 pada jaringan Private."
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
            setBackgroundColor(Color.parseColor("#141517"))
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
                instanceFollowRedirects = false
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
        if (!isAllowedServerUrl(baseUrl)) {
            showConnectScreen(
                "Demi keamanan, koneksi HTTP biasa hanya diizinkan ke IP Wi-Fi lokal (192.168.x.x / 10.x.x.x / 172.16–31.x.x). Gunakan HTTPS untuk alamat publik.",
                isError = true
            )
            return
        }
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
                        "Server laptop di $baseUrl belum aktif. Nyalakan server di laptop lalu tekan Sambungkan."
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
                        "Server tidak ditemukan di $prefix.1–254:$defaultPort. Pastikan server menyala dan Firewall port 3740 terbuka.",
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
        statusText.setTextColor(Color.parseColor(if (isError) "#FCA5A5" else "#E58E26"))
        statusText.text = message
    }

    private fun setBusy(busy: Boolean, msg: String) {
        spinner.visibility = if (busy) View.VISIBLE else View.GONE
        connectBtn.isEnabled = !busy
        scanBtn.isEnabled = !busy
        if (msg.isNotEmpty()) {
            statusText.setTextColor(Color.parseColor("#E58E26"))
            statusText.text = msg
        }
    }

    private fun applyImmersiveSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        WindowInsetsControllerCompat(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
            hide(WindowInsetsCompat.Type.statusBars())
        }
    }

    private fun pushSafeInsetsToWebView() {
        val js = "(function(){try{document.documentElement.style.setProperty('--dm-safe-top','${latestSafeTopDp}px');document.documentElement.style.setProperty('--dm-safe-bottom','${latestSafeBottomDp}px');if(document.body){document.body.classList.add('android-native');}}catch(e){}})();"
        runCatching { webView.evaluateJavascript(js, null) }
    }

    inner class DopamindBridge {
        @JavascriptInterface
        fun isAndroid(): Boolean = true

        @JavascriptInterface
        fun getServerUrl(): String = currentServerUrl

        @JavascriptInterface
        fun getSafeInsetsJson(): String = """{"top":$latestSafeTopDp,"bottom":$latestSafeBottomDp}"""

        @JavascriptInterface
        fun openServerSettings() {
            runOnUiThread {
                urlInput.setText(currentServerUrl)
                showConnectScreen("Ubah alamat server laptop atau pindai ulang LAN.")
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
                    val host = uri.host?.lowercase().orEmpty()
                    if ((uri.scheme == "https" || uri.scheme == "http") && allowedExternalHosts.contains(host)) {
                        startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    }
                }
            }
        }
    }

    override fun onPause() {
        super.onPause()
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveSystemBars()
        webView.onResume()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveSystemBars()
            if (showingWeb) pushSafeInsetsToWebView()
        }
    }

    override fun onDestroy() {
        bgExecutor.shutdownNow()
        webView.destroy()
        super.onDestroy()
    }
}
