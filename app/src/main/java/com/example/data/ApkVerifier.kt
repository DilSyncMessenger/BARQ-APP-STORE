package com.example.data

import java.security.MessageDigest

/**
 * Standard download lifecycle states synchronized with Firestore rules.
 */
enum class DownloadStatus(val wireValue: String) {
    WAITING("waiting"),
    DOWNLOADING("downloading"),
    PAUSED("paused"),
    COMPLETED("completed"),
    FAILED("failed"),
    CANCELLED("cancelled"),
    INSTALLED("installed");

    companion object {
        fun fromWire(raw: String): DownloadStatus = when (raw.lowercase()) {
            "waiting", "started" -> WAITING
            "downloading" -> DOWNLOADING
            "paused" -> PAUSED
            "completed" -> COMPLETED
            "failed" -> FAILED
            "cancelled" -> CANCELLED
            "installed" -> INSTALLED
            else -> FAILED
        }
    }
}

/**
 * Typed failure reasons covering all Phase 6 security, network, storage, and install cases.
 */
sealed class DownloadError(val code: String, val userMessage: String) {
    data object UnpublishedApp : DownloadError(
        "unpublished_app",
        "This app is not currently published and cannot be downloaded.",
    )
    data object DownloadsDisabled : DownloadError(
        "downloads_disabled",
        "Downloads are temporarily disabled by the store administrator.",
    )
    data class InsecureUrl(val detail: String = "") : DownloadError(
        "insecure_url",
        detail.ifBlank { "APK download URL must use secure HTTPS." },
    )
    data object ExpiredDownloadUrl : DownloadError(
        "expired_url",
        "The temporary download link expired. Tap Retry to request a fresh link.",
    )
    data class StorageFull(val requiredBytes: Long, val availableBytes: Long) : DownloadError(
        "storage_full",
        "Not enough storage space available to download this APK.",
    )
    data class NetworkFailure(val detail: String) : DownloadError(
        "network_failure",
        detail.ifBlank { "Network connection failed. Check your internet and tap Retry." },
    )
    data object ChecksumMismatch : DownloadError(
        "checksum_mismatch",
        "SHA-256 verification failed. The file was discarded for your safety.",
    )
    data class InvalidApk(val detail: String = "") : DownloadError(
        "invalid_apk",
        detail.ifBlank { "The downloaded file is not a valid Android APK package." },
    )
    data class PackageMismatch(val expected: String, val actual: String) : DownloadError(
        "package_mismatch",
        "APK package name ($actual) does not match listing ($expected).",
    )
    data class SignatureMismatch(val detail: String = "") : DownloadError(
        "signature_mismatch",
        detail.ifBlank { "APK signing certificate does not match the verified developer signature." },
    )
    data class IncompatibleAndroidVersion(val requiredSdk: Long, val deviceSdk: Int) : DownloadError(
        "incompatible_sdk",
        "This app requires Android API $requiredSdk or higher (your device is API $deviceSdk).",
    )
    data object Cancelled : DownloadError(
        "cancelled",
        "Download cancelled.",
    )
    data object PermissionRequired : DownloadError(
        "permission_required",
        "Enable \"Install unknown apps\" for Barq App Store to open the installer.",
    )
    data object InstallerCancelled : DownloadError(
        "installer_cancelled",
        "Installation was cancelled. The verified APK remains ready in Downloads.",
    )
    data class InstallerFailed(val detail: String) : DownloadError(
        "installer_failed",
        detail.ifBlank { "Could not open the Android Package Installer." },
    )
}

/**
 * Result of full pre-install APK inspection and security verification.
 */
data class VerifiedApkReport(
    val packageName: String,
    val versionName: String,
    val versionCode: Long,
    val minSdk: Long,
    val fileSize: Long,
    val sha256: String,
    val sha256Verified: Boolean,
    val signingCertFingerprint: String,
    val signingCertVerified: Boolean,
    val installedVersionCode: Long?,
    val isUpdate: Boolean,
    val compatible: Boolean,
    val permissions: List<String>,
)

/**
 * Pure, unit-testable security and integrity verification helpers for APK downloads and updates.
 */
object ApkVerifier {
    const val STORAGE_SAFETY_BUFFER_BYTES: Long = 10L * 1024L * 1024L // 10 MB

    fun normalizeHex(raw: String): String =
        raw.trim().lowercase().replace(":", "").replace(" ", "")

    fun isValidSha256Match(expectedHex: String, actualHex: String): Boolean {
        val exp = normalizeHex(expectedHex)
        val act = normalizeHex(actualHex)
        if (exp.length != 64 || act.length != 64) return false
        return MessageDigest.isEqual(exp.toByteArray(Charsets.US_ASCII), act.toByteArray(Charsets.US_ASCII))
    }

    fun isPublishedForDownload(approvalStatus: String, publicationStatus: String): Boolean =
        approvalStatus.equals("published", ignoreCase = true) &&
            publicationStatus.equals("published", ignoreCase = true)

    fun isSecureHttpsUrl(url: String): Boolean {
        val trimmed = url.trim()
        return trimmed.startsWith("https://") && trimmed.length > 10 && !trimmed.contains(" ")
    }

    fun isUrlExpired(expiresAtEpochMs: Long, nowEpochMs: Long = System.currentTimeMillis()): Boolean {
        if (expiresAtEpochMs <= 0L) return false
        return nowEpochMs >= expiresAtEpochMs
    }

    fun hasEnoughStorage(
        availableBytes: Long,
        requiredBytes: Long,
        safetyBufferBytes: Long = STORAGE_SAFETY_BUFFER_BYTES,
    ): Boolean {
        if (availableBytes <= 0L) return false
        val needed = requiredBytes.coerceAtLeast(0L) + safetyBufferBytes.coerceAtLeast(0L)
        return availableBytes >= needed
    }

    fun isAndroidVersionCompatible(deviceSdk: Int, apkMinSdk: Long): Boolean =
        deviceSdk.toLong() >= apkMinSdk

    fun isUpdateAvailable(currentVersionCode: Long, latestVersionCode: Long): Boolean =
        latestVersionCode > currentVersionCode

    /**
     * Checks signing certificate compatibility against both:
     * 1) The expected server-verified fingerprint (if provided), and
     * 2) Any currently installed version of the same package on the device (for updates).
     */
    fun isSigningCertCompatible(
        expectedServerFingerprint: String,
        apkCertFingerprint: String,
        installedCertFingerprint: String?,
    ): Boolean {
        val apkNorm = normalizeHex(apkCertFingerprint)
        val expectedNorm = normalizeHex(expectedServerFingerprint)
        val installedNorm = installedCertFingerprint?.let { normalizeHex(it) }.orEmpty()

        // If the server specifies a fingerprint, the APK must match it
        if (expectedNorm.isNotEmpty()) {
            if (apkNorm.isEmpty()) return false
            if (!MessageDigest.isEqual(
                    expectedNorm.toByteArray(Charsets.US_ASCII),
                    apkNorm.toByteArray(Charsets.US_ASCII),
                )
            ) {
                return false
            }
        }

        // If an older version is installed on this device, signature MUST match to permit update
        if (installedNorm.isNotEmpty()) {
            if (apkNorm.isEmpty()) return false
            if (!MessageDigest.isEqual(
                    installedNorm.toByteArray(Charsets.US_ASCII),
                    apkNorm.toByteArray(Charsets.US_ASCII),
                )
            ) {
                return false
            }
        }

        return true
    }

    /**
     * Maps HTTP status codes to typed DownloadError states (expired signed URL vs network vs invalid APK).
     */
    fun classifyHttpError(statusCode: Int): DownloadError = when (statusCode) {
        403, 410 -> DownloadError.ExpiredDownloadUrl
        404 -> DownloadError.InvalidApk("The requested APK file was not found on the server.")
        in 500..599 -> DownloadError.NetworkFailure("Server temporarily unavailable (HTTP $statusCode). Please retry.")
        else -> DownloadError.NetworkFailure("Download failed with HTTP $statusCode.")
    }

    /**
     * Builds a path-traversal-safe local filename inside filesDir/apks/.
     */
    fun sanitizeFileName(appId: String, versionCode: Long): String {
        val cleanId = appId.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(80).ifBlank { "app" }
        val safeVersion = versionCode.coerceAtLeast(1L)
        return "${cleanId}_v${safeVersion}.apk"
    }
}
