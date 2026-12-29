package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.data.ApkDownloadManager
import com.example.data.ApkVerifier
import com.example.data.DownloadError
import com.example.data.DownloadStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.security.MessageDigest

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ApkDownloadSecurityTest {

    @Test
    fun `publication gate strictly allows only published approval and publication status`() {
        assertTrue(ApkVerifier.isPublishedForDownload("published", "published"))
        assertFalse(ApkVerifier.isPublishedForDownload("pending", "unpublished"))
        assertFalse(ApkVerifier.isPublishedForDownload("approved", "unpublished"))
        assertFalse(ApkVerifier.isPublishedForDownload("rejected", "unpublished"))
        assertFalse(ApkVerifier.isPublishedForDownload("suspended", "suspended"))
        assertFalse(ApkVerifier.isPublishedForDownload("published", "suspended"))
    }

    @Test
    fun `sha256 verification uses normalized constant-time match`() {
        val valid = "a".repeat(64)
        val upperWithColons = (0 until 32).joinToString(":") { "AA" }
        assertTrue(ApkVerifier.isValidSha256Match(valid, upperWithColons))
        assertFalse(ApkVerifier.isValidSha256Match(valid, "b".repeat(64)))
        assertFalse(ApkVerifier.isValidSha256Match("short", "short"))
    }

    @Test
    fun `signing cert verification enforces both server metadata and installed app signature`() {
        val certA = "11".repeat(32)
        val certB = "22".repeat(32)

        assertTrue(ApkVerifier.isSigningCertCompatible(certA, certA, null))
        assertTrue(ApkVerifier.isSigningCertCompatible(certA, certA, certA))
        assertFalse(ApkVerifier.isSigningCertCompatible(certA, certB, null))
        assertFalse(ApkVerifier.isSigningCertCompatible("", certB, certA))
        assertFalse(ApkVerifier.isSigningCertCompatible(certA, "", null))
    }

    @Test
    fun `android sdk compatibility and update detection work correctly`() {
        assertTrue(ApkVerifier.isAndroidVersionCompatible(deviceSdk = 34, apkMinSdk = 24))
        assertTrue(ApkVerifier.isAndroidVersionCompatible(deviceSdk = 24, apkMinSdk = 24))
        assertFalse(ApkVerifier.isAndroidVersionCompatible(deviceSdk = 23, apkMinSdk = 24))

        assertTrue(ApkVerifier.isUpdateAvailable(currentVersionCode = 5, latestVersionCode = 6))
        assertFalse(ApkVerifier.isUpdateAvailable(currentVersionCode = 6, latestVersionCode = 6))
        assertFalse(ApkVerifier.isUpdateAvailable(currentVersionCode = 7, latestVersionCode = 6))
    }

    @Test
    fun `https url validation and expiry check catch insecure or expired links`() {
        assertTrue(ApkVerifier.isSecureHttpsUrl("https://storage.googleapis.com/bucket/app.apk"))
        assertFalse(ApkVerifier.isSecureHttpsUrl("http://example.com/app.apk"))
        assertFalse(ApkVerifier.isSecureHttpsUrl(""))
        assertFalse(ApkVerifier.isSecureHttpsUrl("https://example.com/bad path.apk"))

        val now = 1_700_000_000_000L
        assertFalse(ApkVerifier.isUrlExpired(expiresAtEpochMs = now + 60_000L, nowEpochMs = now))
        assertTrue(ApkVerifier.isUrlExpired(expiresAtEpochMs = now - 1_000L, nowEpochMs = now))
        assertFalse(ApkVerifier.isUrlExpired(expiresAtEpochMs = 0L, nowEpochMs = now))
    }

    @Test
    fun `storage availability enforces safety buffer`() {
        val mb = 1024L * 1024L
        assertTrue(ApkVerifier.hasEnoughStorage(availableBytes = 100 * mb, requiredBytes = 50 * mb))
        assertFalse(ApkVerifier.hasEnoughStorage(availableBytes = 55 * mb, requiredBytes = 50 * mb))
        assertFalse(ApkVerifier.hasEnoughStorage(availableBytes = 0L, requiredBytes = 10 * mb))
    }

    @Test
    fun `http error classification maps 403 and 410 to ExpiredDownloadUrl`() {
        assertTrue(ApkVerifier.classifyHttpError(403) is DownloadError.ExpiredDownloadUrl)
        assertTrue(ApkVerifier.classifyHttpError(410) is DownloadError.ExpiredDownloadUrl)
        assertTrue(ApkVerifier.classifyHttpError(404) is DownloadError.InvalidApk)
        assertTrue(ApkVerifier.classifyHttpError(503) is DownloadError.NetworkFailure)
    }

    @Test
    fun `filename sanitizer blocks path traversal characters`() {
        val safe = ApkVerifier.sanitizeFileName("../../evil/app", 3L)
        assertFalse(safe.contains("/"))
        assertFalse(safe.contains("\\"))
        assertFalse(safe.contains(".."))
        assertTrue(safe.endsWith("_v3.apk"))
    }

    @Test
    fun `download status wire mapping covers all phase 6 states`() {
        assertEquals(DownloadStatus.WAITING, DownloadStatus.fromWire("waiting"))
        assertEquals(DownloadStatus.WAITING, DownloadStatus.fromWire("started"))
        assertEquals(DownloadStatus.DOWNLOADING, DownloadStatus.fromWire("downloading"))
        assertEquals(DownloadStatus.PAUSED, DownloadStatus.fromWire("paused"))
        assertEquals(DownloadStatus.COMPLETED, DownloadStatus.fromWire("completed"))
        assertEquals(DownloadStatus.FAILED, DownloadStatus.fromWire("failed"))
        assertEquals(DownloadStatus.CANCELLED, DownloadStatus.fromWire("cancelled"))
        assertEquals(DownloadStatus.INSTALLED, DownloadStatus.fromWire("installed"))
    }

    @Test
    fun `download manager computes sha256 and cleans up cached apk files`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val manager = ApkDownloadManager(context)
        val apksDir = File(context.filesDir, "apks").apply { mkdirs() }
        val payload = "barq-apk-integrity-payload".toByteArray()
        val expectedSha = MessageDigest.getInstance("SHA-256").digest(payload)
            .joinToString("") { "%02x".format(it) }

        val sampleFile = File(apksDir, ApkVerifier.sanitizeFileName("test_app", 2L))
        sampleFile.writeBytes(payload)

        assertNotNull(manager.getDownloadedApk("test_app", 2L))
        assertEquals(expectedSha, manager.computeFileSha256(sampleFile))

        val freed = manager.cleanupCachedApks(includeCompleted = true)
        assertTrue(freed >= payload.size.toLong())
        assertNull(manager.getDownloadedApk("test_app", 2L))
    }
}
