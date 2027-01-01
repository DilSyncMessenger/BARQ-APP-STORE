package com.example.data

import com.example.model.AppListing
import com.example.model.AppReport
import com.example.model.AppReview
import com.example.model.DownloadRecord
import com.example.model.FavoriteApp
import com.example.model.NotificationPreferences
import com.example.model.StoreBanner
import com.example.model.StoreCategory
import com.example.model.StoreNotification
import com.example.model.StorePageRecord
import com.example.model.SystemSettings
import com.example.model.UserProfile
import java.security.MessageDigest
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.snapshots
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import com.google.firebase.functions.functions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

data class DownloadAuthorization(
    val downloadId: String,
    val downloadUrl: String,
    val apkSha256: String,
    val signingCertificateFingerprint: String,
    val expiresAtEpochMs: Long,
    val usedCallable: Boolean,
)

class MarketplaceRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
    private val functions: FirebaseFunctions = Firebase.functions,
) {
    private fun requireUserId(): String =
        auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google before accessing Firestore.")

    private fun safeId(raw: String): String =
        raw.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(120)

    // --- User Profile ---
    suspend fun ensureUserProfile(user: FirebaseUser, preferredLang: String): Result<Unit> {
        val path = "users/${user.uid}"
        return try {
            val docRef = db.collection("users").document(user.uid)
            val snap = docRef.get().await()
            if (!snap.exists()) {
                val payload = mapOf(
                    "userId" to user.uid,
                    "displayName" to (user.displayName?.ifBlank { null } ?: user.email?.substringBefore("@") ?: "Barq User").take(100),
                    "email" to (user.email ?: "").take(200),
                    "photoUrl" to (user.photoUrl?.toString() ?: "").take(1000),
                    "role" to "user",
                    "accountStatus" to "active",
                    "preferredLanguage" to if (preferredLang == "ur") "ur" else "en",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ).filterValues { it != null }
                docRef.set(payload).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    fun observeUserProfile(userId: String): Flow<UserProfile?> =
        db.collection("users").document(userId)
            .snapshots()
            .map { snap -> snap.toObject(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == userId) {
                    handleFirestoreError(unwrapped, OperationType.GET, "users/$userId")
                }
                throw unwrapped
            }

    suspend fun updateUserProfile(
        userId: String,
        displayName: String,
        preferredLanguage: String,
    ): Result<Unit> {
        val path = "users/$userId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Cross-user profile update denied." }
            val cleanName = displayName.trim().take(100)
            require(cleanName.isNotEmpty()) { "Display name cannot be empty." }
            db.collection("users").document(userId).update(
                mapOf(
                    "displayName" to cleanName,
                    "preferredLanguage" to if (preferredLanguage == "ur") "ur" else "en",
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun deleteUserProfileDoc(userId: String): Result<Unit> {
        val path = "users/$userId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Cannot delete another user's profile." }
            db.collection("users").document(userId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // --- Public Store Streams (Strictly aligned with firestore.rules) ---
    fun observePublishedApps(): Flow<List<AppListing>> =
        db.collection("apps")
            .whereEqualTo("approvalStatus", "published")
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(AppListing::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "apps")
                throw unwrapped
            }

    fun observeActiveCategories(): Flow<List<StoreCategory>> =
        db.collection("categories")
            .whereEqualTo("active", true)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(StoreCategory::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedBy { it.sortOrder }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "categories")
                throw unwrapped
            }

    fun observeActiveBanners(): Flow<List<StoreBanner>> =
        db.collection("banners")
            .whereEqualTo("active", true)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(StoreBanner::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedBy { it.sortOrder }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "banners")
                throw unwrapped
            }

    fun observeActivePages(): Flow<List<StorePageRecord>> =
        db.collection("store_pages")
            .whereEqualTo("active", true)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(StorePageRecord::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedBy { it.sortOrder }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "store_pages")
                emit(emptyList())
            }

    suspend fun refreshStoreFromServer(): Result<Unit> {
        return try {
            db.collection("apps")
                .whereEqualTo("approvalStatus", "published")
                .get(Source.SERVER)
                .await()
            db.collection("categories")
                .whereEqualTo("active", true)
                .get(Source.SERVER)
                .await()
            db.collection("banners")
                .whereEqualTo("active", true)
                .get(Source.SERVER)
                .await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e.unwrapFirestoreError())
        }
    }

    fun observeSystemSettings(): Flow<SystemSettings> =
        db.collection("system_settings").document("global")
            .snapshots()
            .map { snap ->
                snap.toObject(SystemSettings::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    ?: SystemSettings()
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.GET, "system_settings/global")
                throw unwrapped
            }

    // --- Favorites ---
    fun observeFavorites(userId: String): Flow<List<FavoriteApp>> =
        db.collection("favorites")
            .whereEqualTo("userId", userId)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(FavoriteApp::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt?.seconds ?: 0L }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == userId) {
                    handleFirestoreError(unwrapped, OperationType.LIST, "favorites")
                }
                throw unwrapped
            }

    suspend fun toggleFavorite(app: AppListing, currentlyFavorited: Boolean): Result<Boolean> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val favId = safeId("${uid}_${app.docId}")
        val path = "favorites/$favId"
        return try {
            val docRef = db.collection("favorites").document(favId)
            if (currentlyFavorited) {
                docRef.delete().await()
                Result.success(false)
            } else {
                docRef.set(
                    mapOf(
                        "userId" to uid,
                        "appId" to app.docId,
                        "appName" to app.appName.take(100),
                        "categoryName" to app.categoryName.take(80),
                        "appIconUrl" to app.appIconUrl.take(1000),
                        "createdAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
                Result.success(true)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    // --- Downloads ---
    fun observeDownloads(userId: String): Flow<List<DownloadRecord>> =
        db.collection("downloads")
            .whereEqualTo("userId", userId)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(DownloadRecord::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.updatedAt?.seconds ?: it.createdAt?.seconds ?: 0L }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == userId) {
                    handleFirestoreError(unwrapped, OperationType.LIST, "downloads")
                }
                throw unwrapped
            }

    private fun downloadDocId(uid: String, appId: String, versionCode: Long): String =
        safeId("${uid}_${appId}_v${versionCode}")

    /**
     * Authorizes download access by verifying publication status and requesting
     * a short-lived signed Storage URL from the recordDownload Cloud Function.
     * Falls back to live Firestore publication verification when the Cloud Function
     * is not yet deployed in the environment (still rejecting unpublished/suspended apps
     * and non-HTTPS URLs).
     */
    suspend fun authorizeDownload(app: AppListing): Result<DownloadAuthorization> {
        val uid = auth.currentUser?.uid
            ?: return Result.failure(IllegalStateException("Please sign in with Google to download apps."))

        if (!ApkVerifier.isPublishedForDownload(app.approvalStatus, app.publicationStatus)) {
            return Result.failure(ApkDownloadException(DownloadError.UnpublishedApp))
        }

        // Preferred path: trusted server callable issues temporary signed URL
        try {
            val result = functions
                .getHttpsCallable("recordDownload")
                .call(mapOf("appId" to app.docId))
                .await()
            val payload = result.data as? Map<*, *>
            if (payload != null) {
                val url = (payload["downloadUrl"] as? String).orEmpty().trim()
                val dlId = (payload["downloadId"] as? String).orEmpty()
                    .ifBlank { downloadDocId(uid, app.docId, app.versionCode) }
                val sha = (payload["apkSha256"] as? String).orEmpty().ifBlank { app.apkSha256 }
                val cert = (payload["signingCertificateFingerprint"] as? String).orEmpty()
                    .ifBlank { app.signingCertificateFingerprint }
                val expiresAt = (payload["expiresAt"] as? Number)?.toLong() ?: 0L
                if (!ApkVerifier.isSecureHttpsUrl(url)) {
                    return Result.failure(
                        ApkDownloadException(
                            DownloadError.InsecureUrl("No valid HTTPS APK download URL is available.")
                        )
                    )
                }
                return Result.success(
                    DownloadAuthorization(
                        downloadId = dlId,
                        downloadUrl = url,
                        apkSha256 = sha,
                        signingCertificateFingerprint = cert,
                        expiresAtEpochMs = expiresAt,
                        usedCallable = true,
                    )
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: FirebaseFunctionsException) {
            // Surface explicit policy/precondition denials from server directly
            if (e.code == FirebaseFunctionsException.Code.FAILED_PRECONDITION ||
                e.code == FirebaseFunctionsException.Code.NOT_FOUND ||
                e.code == FirebaseFunctionsException.Code.PERMISSION_DENIED
            ) {
                val message = e.message.orEmpty()
                if (message.contains("published", ignoreCase = true) ||
                    e.code == FirebaseFunctionsException.Code.PERMISSION_DENIED
                ) {
                    return Result.failure(ApkDownloadException(DownloadError.UnpublishedApp, e))
                }
                // Fall through if callable endpoint itself is simply not deployed
            }
        } catch (_: Exception) {
            // Fall through to live Firestore publication check when callable isn't deployed
        }

        // Fallback: re-check live Firestore publication status before allowing HTTPS URL
        return try {
            val freshSnap = try {
                db.collection("apps").document(app.docId).get(Source.SERVER).await()
            } catch (_: Exception) {
                db.collection("apps").document(app.docId).get().await()
            }
            val freshApp = freshSnap.toObject(AppListing::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                ?: return Result.failure(ApkDownloadException(DownloadError.UnpublishedApp))
            if (!ApkVerifier.isPublishedForDownload(freshApp.approvalStatus, freshApp.publicationStatus)) {
                return Result.failure(ApkDownloadException(DownloadError.UnpublishedApp))
            }
            if (!ApkVerifier.isSecureHttpsUrl(freshApp.apkDownloadUrl)) {
                return Result.failure(
                    ApkDownloadException(
                        DownloadError.InsecureUrl("No secure HTTPS APK download URL is attached to this app yet.")
                    )
                )
            }
            val dlId = downloadDocId(uid, freshApp.docId, freshApp.versionCode)
            recordDownload(
                app = freshApp,
                status = DownloadStatus.WAITING.wireValue,
                sha256Verified = false,
                bytesDownloaded = 0L,
                errorMessage = "",
                incrementCounter = false,
            )
            Result.success(
                DownloadAuthorization(
                    downloadId = dlId,
                    downloadUrl = freshApp.apkDownloadUrl.trim(),
                    apkSha256 = freshApp.apkSha256,
                    signingCertificateFingerprint = freshApp.signingCertificateFingerprint,
                    expiresAtEpochMs = 0L,
                    usedCallable = false,
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(
                ApkDownloadException(
                    DownloadError.NetworkFailure(e.localizedMessage ?: "Failed to verify app availability."),
                    e,
                )
            )
        }
    }

    /**
     * Marks a download completed and prevents duplicate download counter inflation.
     * Uses server confirmDownloadComplete callable first; falls back to client-side
     * single-count guard per (uid, appId, versionCode) when callable isn't deployed.
     */
    suspend fun confirmDownloadComplete(
        app: AppListing,
        sha256Verified: Boolean,
        bytesDownloaded: Long,
    ): Result<String> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val dlId = downloadDocId(uid, app.docId, app.versionCode)

        // Check prior local/server state before attempting client fallback increment
        val alreadyCompleted = try {
            val existing = db.collection("downloads").document(dlId).get().await()
            val status = existing.getString("status").orEmpty()
            existing.getBoolean("counted") == true || status == "completed" || status == "installed"
        } catch (_: Exception) {
            false
        }

        try {
            functions
                .getHttpsCallable("confirmDownloadComplete")
                .call(
                    mapOf(
                        "appId" to app.docId,
                        "versionCode" to app.versionCode,
                        "sha256Verified" to sha256Verified,
                    )
                )
                .await()
            // Keep byte count synced locally (non-fatal)
            runCatching {
                db.collection("downloads").document(dlId).update(
                    mapOf(
                        "bytesDownloaded" to bytesDownloaded.coerceAtLeast(0L),
                        "errorMessage" to "",
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            return Result.success(dlId)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Fallback: write completed status and increment counter ONLY once per (uid, appId, versionCode)
            return recordDownload(
                app = app,
                status = DownloadStatus.COMPLETED.wireValue,
                sha256Verified = sha256Verified,
                bytesDownloaded = bytesDownloaded,
                errorMessage = "",
                incrementCounter = !alreadyCompleted,
            )
        }
    }

    suspend fun recordDownload(
        app: AppListing,
        status: String,
        sha256Verified: Boolean,
        bytesDownloaded: Long = 0L,
        errorMessage: String = "",
        incrementCounter: Boolean = false,
    ): Result<String> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val dlId = downloadDocId(uid, app.docId, app.versionCode)
        val path = "downloads/$dlId"
        return try {
            val docRef = db.collection("downloads").document(dlId)
            val snap = docRef.get().await()
            val cleanError = errorMessage.trim().take(300)
            if (snap.exists()) {
                docRef.update(
                    mapOf(
                        "status" to status,
                        "sha256Verified" to sha256Verified,
                        "bytesDownloaded" to bytesDownloaded.coerceAtLeast(0L),
                        "errorMessage" to cleanError,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            } else {
                docRef.set(
                    mapOf(
                        "userId" to uid,
                        "appId" to app.docId,
                        "appName" to app.appName.take(100),
                        "packageName" to app.packageName.take(150),
                        "appIconUrl" to app.appIconUrl.take(1000),
                        "versionName" to app.versionName.take(40),
                        "versionCode" to app.versionCode.coerceAtLeast(1L),
                        "fileSize" to app.fileSize.coerceAtLeast(0L),
                        "sha256Verified" to sha256Verified,
                        "counted" to false,
                        "bytesDownloaded" to bytesDownloaded.coerceAtLeast(0L),
                        "errorMessage" to cleanError,
                        "status" to status,
                        "developerId" to app.developerId.take(128),
                        "categoryName" to app.categoryName.take(80),
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            if (incrementCounter && ApkVerifier.isPublishedForDownload(app.approvalStatus, app.publicationStatus)) {
                db.collection("apps").document(app.docId).update(
                    mapOf(
                        "totalDownloads" to FieldValue.increment(1L),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            Result.success(dlId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    // --- Reviews (one active per user per app via appId_userId) ---
    fun observeReviewsForApp(appId: String): Flow<List<AppReview>> =
        db.collection("app_reviews")
            .whereEqualTo("appId", appId)
            .whereEqualTo("status", "active")
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(AppReview::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.updatedAt?.seconds ?: it.createdAt?.seconds ?: 0L }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "app_reviews")
                throw unwrapped
            }

    suspend fun submitReview(
        app: AppListing,
        rating: Int,
        comment: String,
        userName: String,
    ): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val reviewId = safeId("${app.docId}_${uid}")
        val path = "app_reviews/$reviewId"
        return try {
            val coercedRating = rating.coerceIn(1, 5).toLong()
            val cleanComment = comment.trim().take(1500)
            val docRef = db.collection("app_reviews").document(reviewId)
            val existing = docRef.get().await()
            if (existing.exists()) {
                docRef.update(
                    mapOf(
                        "rating" to coercedRating,
                        "comment" to cleanComment,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            } else {
                docRef.set(
                    mapOf(
                        "appId" to app.docId,
                        "appName" to app.appName.take(100),
                        "userId" to uid,
                        "userName" to userName.ifBlank { "User" }.take(100),
                        "rating" to coercedRating,
                        "comment" to cleanComment,
                        "status" to "active",
                        "reportedCount" to 0L,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun deleteReview(reviewId: String): Result<Unit> {
        val path = "app_reviews/$reviewId"
        return try {
            requireUserId()
            db.collection("app_reviews").document(reviewId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    suspend fun reportReview(reviewId: String, targetName: String, details: String, reporterName: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        return try {
            db.collection("app_reviews").document(reviewId).update(
                mapOf(
                    "reportedCount" to FieldValue.increment(1L),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            submitReport(
                targetType = "review",
                targetId = reviewId,
                targetName = targetName,
                reason = "inappropriate_review",
                details = details.ifBlank { "Reported as inappropriate review." },
                reporterName = reporterName,
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "app_reviews/$reviewId")
            Result.failure(e)
        }
    }

    // --- Reports ---
    suspend fun submitReport(
        targetType: String,
        targetId: String,
        targetName: String,
        reason: String,
        details: String,
        reporterName: String,
    ): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val docRef = db.collection("app_reports").document()
        return try {
            val cleanDetails = details.trim().take(1500)
            require(cleanDetails.length >= 3) { "Please provide at least 3 characters describing the issue." }
            docRef.set(
                mapOf(
                    "targetType" to if (targetType == "review") "review" else "app",
                    "targetId" to targetId.take(128),
                    "targetName" to targetName.take(120),
                    "reporterId" to uid,
                    "reporterName" to reporterName.ifBlank { "User" }.take(100),
                    "reason" to reason,
                    "details" to cleanDetails,
                    "status" to "open",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    // --- Notifications ---
    fun observeUserNotifications(userId: String, isDeveloper: Boolean): Flow<List<StoreNotification>> {
        val personal = db.collection("notifications")
            .whereEqualTo("recipientId", userId)
            .snapshots()
            .map { it.toObjects(StoreNotification::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }
        val broadcastUsers = db.collection("notifications")
            .whereEqualTo("recipientId", "all_users")
            .snapshots()
            .map { it.toObjects(StoreNotification::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }
        val devBroadcast = db.collection("notifications")
            .whereEqualTo("recipientId", "all_developers")
            .snapshots()
            .map { it.toObjects(StoreNotification::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }

        return combine(personal, broadcastUsers, devBroadcast) { p, u, d ->
            val combined = if (isDeveloper) p + u + d else p + u
            combined.distinctBy { it.docId }.sortedByDescending { it.createdAt?.seconds ?: 0L }
        }.catch { error ->
            val unwrapped = error.unwrapFirestoreError()
            if (auth.currentUser?.uid == userId) {
                handleFirestoreError(unwrapped, OperationType.LIST, "notifications")
            }
            throw unwrapped
        }
    }

    fun observeReadNotificationIds(userId: String): Flow<Set<String>> =
        db.collection("users").document(userId).collection("notification_state")
            .snapshots()
            .map { snapshot ->
                snapshot.documents
                    .filter { it.getBoolean("read") == true }
                    .map { it.id }
                    .toSet()
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == userId) {
                    handleFirestoreError(unwrapped, OperationType.LIST, "users/$userId/notification_state")
                }
                emit(emptySet())
            }

    suspend fun markNotificationRead(userId: String, notificationId: String): Result<Unit> {
        val cleanId = notificationId.trim().take(128)
        if (cleanId.isBlank()) return Result.success(Unit)
        val path = "users/$userId/notification_state/$cleanId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Cross-user notification state update denied." }
            try {
                functions.getHttpsCallable("markNotificationRead")
                    .call(mapOf("notificationId" to cleanId))
                    .await()
            } catch (_: Exception) {
                db.collection("users").document(userId)
                    .collection("notification_state").document(cleanId)
                    .set(
                        mapOf(
                            "notificationId" to cleanId,
                            "read" to true,
                            "readAt" to FieldValue.serverTimestamp(),
                        )
                    ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun markAllNotificationsRead(userId: String, notificationIds: List<String>): Result<Unit> {
        val ids = notificationIds.map { it.trim().take(128) }.filter { it.isNotBlank() }.distinct().take(100)
        if (ids.isEmpty()) return Result.success(Unit)
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Cross-user notification state update denied." }
            val batch = db.batch()
            val col = db.collection("users").document(userId).collection("notification_state")
            ids.forEach { id ->
                batch.set(
                    col.document(id),
                    mapOf(
                        "notificationId" to id,
                        "read" to true,
                        "readAt" to FieldValue.serverTimestamp(),
                    ),
                )
            }
            batch.commit().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "users/$userId/notification_state")
            Result.failure(e)
        }
    }

    suspend fun saveNotificationPrefs(userId: String, prefs: NotificationPreferences): Result<Unit> {
        val normalized = prefs.normalized()
        val payloadMap = normalized.toFirestoreMap()
        val path = "users/$userId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Cross-user notification prefs update denied." }
            try {
                functions.getHttpsCallable("updateNotificationPreferences")
                    .call(payloadMap)
                    .await()
            } catch (_: Exception) {
                db.collection("users").document(userId).update(
                    mapOf(
                        "notificationPrefs" to payloadMap,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun registerFcmToken(
        userId: String,
        token: String,
        appVersion: String,
    ): Result<Unit> {
        val cleanToken = token.trim()
        if (cleanToken.length < 20) return Result.success(Unit)
        val deviceHash = sha256Hex(cleanToken)
        val path = "users/$userId/devices/$deviceHash"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Cross-user token registration denied." }
            try {
                functions.getHttpsCallable("registerFcmToken")
                    .call(
                        mapOf(
                            "token" to cleanToken,
                            "platform" to "android",
                            "appVersion" to appVersion.take(40),
                        )
                    ).await()
            } catch (_: Exception) {
                db.collection("users").document(userId)
                    .collection("devices").document(deviceHash)
                    .set(
                        mapOf(
                            "token" to cleanToken,
                            "platform" to "android",
                            "appVersion" to appVersion.take(40),
                            "updatedAt" to FieldValue.serverTimestamp(),
                        )
                    ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun touchLastActive(userId: String) {
        if (auth.currentUser?.uid != userId) return
        runCatching {
            db.collection("users").document(userId).update(
                mapOf(
                    "lastActiveAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
        }
    }

    private fun sha256Hex(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }
}
