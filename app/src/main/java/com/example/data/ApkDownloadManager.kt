package com.example.data

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.StatFs
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

data class InspectedApkInfo(
    val packageName: String,
    val versionName: String,
    val versionCode: Long,
    val minSdk: Long,
    val fileSize: Long,
    val sha256: String,
    val permissions: List<String>,
    val displayName: String,
    val signingCertificateFingerprint: String = "",
)

data class DownloadOutcome(
    val file: File,
    val bytesDownloaded: Long,
    val computedSha256: String,
    val sha256Matched: Boolean,
)

data class StorageSummary(
    val availableBytes: Long,
    val usedByDownloadsBytes: Long,
    val cachedFileCount: Int,
)

class ApkDownloadException(val error: DownloadError, cause: Throwable? = null) :
    Exception(error.userMessage, cause)

class ApkDownloadManager(private val context: Context) {
    private val appContext = context.applicationContext
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    // Active OkHttp calls tracked per appId for instant Pause/Cancel socket abort
    private val activeCalls = ConcurrentHashMap<String, Call>()

    private fun apksDir(): File {
        val dir = File(appContext.filesDir, "apks")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun targetApkFile(appId: String, versionCode: Long): File =
        File(apksDir(), ApkVerifier.sanitizeFileName(appId, versionCode))

    private fun partialApkFile(appId: String, versionCode: Long): File =
        File(apksDir(), "${ApkVerifier.sanitizeFileName(appId, versionCode)}.part")

    fun checkAvailableStorageBytes(): Long = try {
        val stat = StatFs(apksDir().absolutePath)
        stat.availableBytes
    } catch (_: Exception) {
        0L
    }

    fun getStorageSummary(): StorageSummary {
        val dir = apksDir()
        val files = dir.listFiles()?.toList().orEmpty()
        val used = files.sumOf { it.length() }
        val apkCount = files.count { it.extension == "apk" }
        return StorageSummary(
            availableBytes = checkAvailableStorageBytes(),
            usedByDownloadsBytes = used,
            cachedFileCount = apkCount,
        )
    }

    fun getPartialBytes(appId: String, versionCode: Long): Long {
        val part = partialApkFile(appId, versionCode)
        return if (part.exists()) part.length() else 0L
    }

    /**
     * Aborts an in-flight download call. If deletePartial is true, also removes any .part file.
     */
    fun abortDownload(appId: String, versionCode: Long, deletePartial: Boolean) {
        activeCalls.remove(appId)?.cancel()
        if (deletePartial) {
            runCatching { partialApkFile(appId, versionCode).delete() }
        }
    }

    /**
     * Downloads an APK with optional HTTP Range resume, real-time byte progress,
     * pre-flight storage & URL expiry checks, and full-file SHA-256 verification.
     */
    suspend fun downloadAndVerifyApk(
        appId: String,
        versionCode: Long,
        url: String,
        expectedSha256: String,
        expectedFileSize: Long = 0L,
        expiresAtEpochMs: Long = 0L,
        allowResume: Boolean = true,
        onProgress: (bytesRead: Long, totalBytes: Long) -> Unit,
    ): Result<DownloadOutcome> = withContext(Dispatchers.IO) {
        val tempFile = partialApkFile(appId, versionCode)
        val targetFile = targetApkFile(appId, versionCode)
        try {
            val trimmedUrl = url.trim()
            if (!ApkVerifier.isSecureHttpsUrl(trimmedUrl)) {
                return@withContext Result.failure(
                    ApkDownloadException(DownloadError.InsecureUrl())
                )
            }
            if (ApkVerifier.isUrlExpired(expiresAtEpochMs)) {
                return@withContext Result.failure(
                    ApkDownloadException(DownloadError.ExpiredDownloadUrl)
                )
            }

            // Duplicate download guard: if completed file already exists & matches SHA-256, reuse it
            if (targetFile.exists() && targetFile.length() > 0L) {
                val existingSha = computeFileSha256(targetFile)
                val normalizedExpected = ApkVerifier.normalizeHex(expectedSha256)
                if (normalizedExpected.isEmpty() || ApkVerifier.isValidSha256Match(normalizedExpected, existingSha)) {
                    val size = targetFile.length()
                    onProgress(size, size)
                    return@withContext Result.success(
                        DownloadOutcome(
                            file = targetFile,
                            bytesDownloaded = size,
                            computedSha256 = existingSha,
                            sha256Matched = normalizedExpected.isNotEmpty(),
                        )
                    )
                } else {
                    targetFile.delete()
                }
            }

            val existingPartBytes = if (allowResume && tempFile.exists()) tempFile.length() else 0L
            val remainingNeeded = (expectedFileSize - existingPartBytes).coerceAtLeast(0L)
            val available = checkAvailableStorageBytes()
            if (available > 0L && !ApkVerifier.hasEnoughStorage(available, remainingNeeded)) {
                return@withContext Result.failure(
                    ApkDownloadException(DownloadError.StorageFull(remainingNeeded, available))
                )
            }

            val requestBuilder = Request.Builder().url(trimmedUrl)
            if (existingPartBytes > 0L) {
                requestBuilder.header("Range", "bytes=$existingPartBytes-")
            }

            val call = client.newCall(requestBuilder.build())
            activeCalls[appId] = call

            try {
                call.execute().use { response ->
                    val isPartial = response.code == 206
                    if (!response.isSuccessful && response.code != 416) {
                        return@withContext Result.failure(
                            ApkDownloadException(ApkVerifier.classifyHttpError(response.code))
                        )
                    }
                    // If server returned 416 (Range Not Satisfiable), restart cleanly from 0
                    if (response.code == 416) {
                        tempFile.delete()
                        return@withContext Result.failure(
                            ApkDownloadException(
                                DownloadError.NetworkFailure("Resume offset out of range. Tap Retry to restart download.")
                            )
                        )
                    }

                    val body = response.body
                        ?: return@withContext Result.failure(
                            ApkDownloadException(DownloadError.NetworkFailure("Empty download response."))
                        )

                    val appendMode = isPartial && existingPartBytes > 0L
                    val startingBytes = if (appendMode) existingPartBytes else 0L
                    val bodyLength = body.contentLength()
                    val totalLength = when {
                        bodyLength > 0L -> startingBytes + bodyLength
                        expectedFileSize > 0L -> expectedFileSize
                        else -> -1L
                    }

                    if (!appendMode && tempFile.exists()) {
                        tempFile.delete()
                    }

                    var bytesReadTotal = startingBytes
                    var lastEmitBytes = startingBytes

                    body.byteStream().use { input ->
                        FileOutputStream(tempFile, appendMode).use { output ->
                            val buffer = ByteArray(32 * 1024)
                            while (true) {
                                if (call.isCanceled()) {
                                    throw CancellationException("Download paused or cancelled")
                                }
                                val read = input.read(buffer)
                                if (read == -1) break
                                output.write(buffer, 0, read)
                                bytesReadTotal += read
                                if (bytesReadTotal - lastEmitBytes >= 64 * 1024L || (totalLength > 0 && bytesReadTotal >= totalLength)) {
                                    lastEmitBytes = bytesReadTotal
                                    onProgress(bytesReadTotal, totalLength)
                                }
                            }
                            output.flush()
                        }
                    }

                    onProgress(bytesReadTotal, totalLength)

                    // Compute SHA-256 across the complete assembled file (handles paused/resumed files accurately)
                    val computedHash = computeFileSha256(tempFile)
                    val normalizedExpected = ApkVerifier.normalizeHex(expectedSha256)
                    val matched = normalizedExpected.isNotEmpty() &&
                        ApkVerifier.isValidSha256Match(normalizedExpected, computedHash)

                    if (normalizedExpected.isNotEmpty() && !matched) {
                        tempFile.delete()
                        return@withContext Result.failure(
                            ApkDownloadException(DownloadError.ChecksumMismatch)
                        )
                    }

                    if (targetFile.exists()) targetFile.delete()
                    if (!tempFile.renameTo(targetFile)) {
                        tempFile.copyTo(targetFile, overwrite = true)
                        tempFile.delete()
                    }

                    Result.success(
                        DownloadOutcome(
                            file = targetFile,
                            bytesDownloaded = bytesReadTotal,
                            computedSha256 = computedHash,
                            sha256Matched = matched,
                        )
                    )
                }
            } finally {
                activeCalls.remove(appId, call)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            val msg = e.message.orEmpty().lowercase()
            if (msg.contains("enospc") || msg.contains("no space left")) {
                Result.failure(
                    ApkDownloadException(
                        DownloadError.StorageFull(expectedFileSize, checkAvailableStorageBytes()),
                        e,
                    )
                )
            } else {
                Result.failure(
                    ApkDownloadException(
                        DownloadError.NetworkFailure(e.localizedMessage ?: "Network failure"),
                        e,
                    )
                )
            }
        } catch (e: ApkDownloadException) {
            Result.failure(e)
        } catch (e: Exception) {
            Result.failure(
                ApkDownloadException(
                    DownloadError.NetworkFailure(e.localizedMessage ?: "Download failed"),
                    e,
                )
            )
        }
    }

    /**
     * Full pre-installation security check:
     * 1) File exists & non-empty
     * 2) SHA-256 checksum matches expected server checksum (when provided)
     * 3) Valid Android APK archive parseable by PackageManager
     * 4) Package name matches expected app listing
     * 5) minSdk <= device Build.VERSION.SDK_INT
     * 6) Signing certificate fingerprint matches server metadata AND any already-installed app on device
     */
    suspend fun verifyApkForInstall(
        apkFile: File,
        expectedPackageName: String,
        expectedSha256: String,
        expectedSigningCertFingerprint: String,
    ): Result<VerifiedApkReport> = withContext(Dispatchers.IO) {
        try {
            if (!apkFile.exists() || apkFile.length() <= 0L) {
                return@withContext Result.failure(
                    ApkDownloadException(DownloadError.InvalidApk("APK file is missing or empty."))
                )
            }

            // 1. Checksum verification
            val computedSha = computeFileSha256(apkFile)
            val normalizedExpectedSha = ApkVerifier.normalizeHex(expectedSha256)
            val shaMatched = if (normalizedExpectedSha.isNotEmpty()) {
                ApkVerifier.isValidSha256Match(normalizedExpectedSha, computedSha)
            } else false

            if (normalizedExpectedSha.isNotEmpty() && !shaMatched) {
                return@withContext Result.failure(
                    ApkDownloadException(DownloadError.ChecksumMismatch)
                )
            }

            // 2. Parse APK archive including signing certificates
            val pm = appContext.packageManager
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageManager.GET_SIGNING_CERTIFICATES or PackageManager.GET_PERMISSIONS
            } else {
                @Suppress("DEPRECATION")
                PackageManager.GET_SIGNATURES or PackageManager.GET_PERMISSIONS
            }
            val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageArchiveInfo(
                    apkFile.absolutePath,
                    PackageManager.PackageInfoFlags.of(flags.toLong()),
                )
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageArchiveInfo(apkFile.absolutePath, flags)
            } ?: return@withContext Result.failure(
                ApkDownloadException(DownloadError.InvalidApk())
            )

            // 3. Package name match
            val actualPackage = pkgInfo.packageName.orEmpty()
            if (expectedPackageName.isNotBlank() && actualPackage != expectedPackageName) {
                return@withContext Result.failure(
                    ApkDownloadException(DownloadError.PackageMismatch(expectedPackageName, actualPackage))
                )
            }

            // 4. Android SDK compatibility
            val minSdk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                pkgInfo.applicationInfo?.minSdkVersion?.toLong() ?: 24L
            } else 24L
            if (!ApkVerifier.isAndroidVersionCompatible(Build.VERSION.SDK_INT, minSdk)) {
                return@withContext Result.failure(
                    ApkDownloadException(
                        DownloadError.IncompatibleAndroidVersion(minSdk, Build.VERSION.SDK_INT)
                    )
                )
            }

            // 5. Signing certificate verification (server metadata + already-installed app)
            val apkCertFingerprint = extractCertSha256Fingerprint(pkgInfo)
            val expectedNorm = ApkVerifier.normalizeHex(expectedSigningCertFingerprint)
            val effectiveApkFingerprint = if (expectedNorm.length == 40) {
                extractCertFingerprint(pkgInfo, "SHA-1")
            } else {
                apkCertFingerprint
            }
            val installedPkgInfo = getInstalledPackageInfo(actualPackage)
            val installedCertFingerprint = installedPkgInfo?.let {
                if (expectedNorm.length == 40) extractCertFingerprint(it, "SHA-1")
                else extractCertSha256Fingerprint(it)
            }
            val installedVersionCode = installedPkgInfo?.let { getVersionCode(it) }

            val certOk = ApkVerifier.isSigningCertCompatible(
                expectedServerFingerprint = expectedSigningCertFingerprint,
                apkCertFingerprint = effectiveApkFingerprint,
                installedCertFingerprint = installedCertFingerprint,
            )
            if (!certOk) {
                val detail = if (installedCertFingerprint != null) {
                    "Update signature does not match the currently installed version of $actualPackage."
                } else {
                    "APK signing certificate does not match the verified developer certificate."
                }
                return@withContext Result.failure(
                    ApkDownloadException(DownloadError.SignatureMismatch(detail))
                )
            }

            val apkVersionCode = getVersionCode(pkgInfo)
            Result.success(
                VerifiedApkReport(
                    packageName = actualPackage,
                    versionName = pkgInfo.versionName ?: "1.0.0",
                    versionCode = apkVersionCode,
                    minSdk = minSdk,
                    fileSize = apkFile.length(),
                    sha256 = computedSha,
                    sha256Verified = shaMatched,
                    signingCertFingerprint = apkCertFingerprint,
                    signingCertVerified = certOk && apkCertFingerprint.isNotEmpty(),
                    installedVersionCode = installedVersionCode,
                    isUpdate = installedVersionCode != null && ApkVerifier.isUpdateAvailable(installedVersionCode, apkVersionCode),
                    compatible = true,
                    permissions = pkgInfo.requestedPermissions?.toList().orEmpty().take(30),
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(
                ApkDownloadException(DownloadError.InvalidApk(e.localizedMessage ?: "Failed to inspect APK."), e)
            )
        }
    }

    private fun getInstalledPackageInfo(packageName: String): PackageInfo? {
        if (packageName.isBlank()) return null
        return try {
            val pm = appContext.packageManager
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageManager.GET_SIGNING_CERTIFICATES
            } else {
                @Suppress("DEPRECATION")
                PackageManager.GET_SIGNATURES
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(packageName, flags)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun getVersionCode(pkgInfo: PackageInfo): Long =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pkgInfo.longVersionCode
        else {
            @Suppress("DEPRECATION")
            pkgInfo.versionCode.toLong()
        }

    private fun extractCertSha256Fingerprint(pkgInfo: PackageInfo): String =
        extractCertFingerprint(pkgInfo, "SHA-256")

    private fun extractCertFingerprint(pkgInfo: PackageInfo, algorithm: String): String {
        return try {
            val certBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val signingInfo = pkgInfo.signingInfo ?: return ""
                val sigs = if (signingInfo.hasMultipleSigners()) {
                    signingInfo.apkContentsSigners
                } else {
                    signingInfo.signingCertificateHistory
                }
                sigs?.lastOrNull()?.toByteArray() ?: return ""
            } else {
                @Suppress("DEPRECATION")
                pkgInfo.signatures?.firstOrNull()?.toByteArray() ?: return ""
            }
            MessageDigest.getInstance(algorithm).digest(certBytes)
                .joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            ""
        }
    }

    suspend fun inspectLocalApk(uri: Uri): Result<InspectedApkInfo> = withContext(Dispatchers.IO) {
        try {
            val tempFile = File(appContext.cacheDir, "inspect_${System.currentTimeMillis()}.apk")
            val digest = MessageDigest.getInstance("SHA-256")
            var totalBytes = 0L

            appContext.contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(tempFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read)
                        digest.update(buffer, 0, read)
                        totalBytes += read
                    }
                }
            } ?: return@withContext Result.failure(IllegalStateException("Unable to read selected file"))

            val sha256 = digest.digest().joinToString("") { "%02x".format(it) }
            val pm = appContext.packageManager
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageManager.GET_SIGNING_CERTIFICATES or PackageManager.GET_PERMISSIONS
            } else {
                @Suppress("DEPRECATION")
                PackageManager.GET_SIGNATURES or PackageManager.GET_PERMISSIONS
            }
            val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageArchiveInfo(
                    tempFile.absolutePath,
                    PackageManager.PackageInfoFlags.of(flags.toLong()),
                )
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageArchiveInfo(tempFile.absolutePath, flags)
            }

            val label = try {
                pkgInfo?.applicationInfo?.let { appInfo ->
                    appInfo.sourceDir = tempFile.absolutePath
                    appInfo.publicSourceDir = tempFile.absolutePath
                    pm.getApplicationLabel(appInfo).toString()
                } ?: ""
            } catch (_: Exception) {
                ""
            }

            val versionCode = pkgInfo?.let { getVersionCode(it) } ?: 1L
            val minSdk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                pkgInfo?.applicationInfo?.minSdkVersion?.toLong() ?: 24L
            } else 24L

            val permissions = pkgInfo?.requestedPermissions?.take(25)?.toList() ?: emptyList()
            val certSha256 = pkgInfo?.let { extractCertSha256Fingerprint(it) }.orEmpty()
            val result = InspectedApkInfo(
                packageName = pkgInfo?.packageName ?: "",
                versionName = pkgInfo?.versionName ?: "1.0.0",
                versionCode = versionCode.coerceAtLeast(1L),
                minSdk = minSdk.coerceIn(16L, 40L),
                fileSize = totalBytes,
                sha256 = sha256,
                permissions = permissions,
                displayName = label,
                signingCertificateFingerprint = certSha256,
            )
            tempFile.delete()
            Result.success(result)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun getDownloadedApk(appId: String, versionCode: Long): File? {
        val file = targetApkFile(appId, versionCode)
        return if (file.exists() && file.length() > 0L) file else null
    }

    fun computeFileSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buffer = ByteArray(32 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read == -1) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    fun canRequestPackageInstalls(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            appContext.packageManager.canRequestPackageInstalls()
        } else true
    }

    fun createUnknownSourcesIntent(): Intent {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${appContext.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        } else {
            Intent(Settings.ACTION_SECURITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    /**
     * Builds the system Package Installer intent using FileProvider so the caller can launch it
     * via ActivityResultContracts.StartActivityForResult and handle cancellation gracefully.
     */
    fun createPackageInstallerIntent(apkFile: File): Result<Intent> = try {
        val contentUri = FileProvider.getUriForFile(
            appContext,
            "${appContext.packageName}.fileprovider",
            apkFile,
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            putExtra(Intent.EXTRA_RETURN_RESULT, true)
        }
        Result.success(intent)
    } catch (e: Exception) {
        Result.failure(e)
    }

    fun deleteDownloadedApk(appId: String, versionCode: Long): Boolean {
        val deletedApk = targetApkFile(appId, versionCode).delete()
        val deletedPart = partialApkFile(appId, versionCode).delete()
        return deletedApk || deletedPart
    }

    /**
     * Removes partial downloads and returns the number of freed bytes.
     */
    fun cleanupCachedApks(includeCompleted: Boolean = true): Long {
        val dir = apksDir()
        var freed = 0L
        dir.listFiles()?.forEach { file ->
            val shouldDelete = file.extension == "part" || (includeCompleted && file.extension == "apk")
            if (shouldDelete) {
                val len = file.length()
                if (file.delete()) freed += len
            }
        }
        return freed
    }
}
