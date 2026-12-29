package com.example.data

import com.example.model.AppListing
import com.example.model.AppReport
import com.example.model.AppReview
import com.example.model.AuditLogRecord
import com.example.model.DefaultCatalogSeed
import com.example.model.DeveloperProfile
import com.example.model.StoreBanner
import com.example.model.StoreCategory
import com.example.model.SystemSettings
import com.example.model.UserProfile
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class AdminRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
) {
    private fun adminUid(): String =
        auth.currentUser?.uid ?: throw IllegalStateException("Admin must be signed in.")

    private fun adminEmail(): String = auth.currentUser?.email ?: ""

    private suspend fun logAudit(action: String, collection: String, targetId: String, summary: String) {
        try {
            db.collection("audit_logs").document().set(
                mapOf(
                    "actorId" to adminUid(),
                    "actorEmail" to adminEmail().take(200),
                    "action" to action.take(80),
                    "targetCollection" to collection.take(60),
                    "targetId" to targetId.take(128),
                    "summary" to summary.take(500),
                    "createdAt" to FieldValue.serverTimestamp(),
                )
            ).await()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, "audit_logs")
        }
    }

    // --- Real-time Admin Streams ---
    fun observeAllApps(): Flow<List<AppListing>> =
        db.collection("apps").snapshots()
            .map { it.toObjects(AppListing::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { app -> app.updatedAt?.seconds ?: app.createdAt?.seconds ?: 0L } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "apps")
                throw unwrapped
            }

    fun observeAllDevelopers(): Flow<List<DeveloperProfile>> =
        db.collection("developers").snapshots()
            .map { it.toObjects(DeveloperProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { dev -> dev.updatedAt?.seconds ?: dev.createdAt?.seconds ?: 0L } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "developers")
                throw unwrapped
            }

    fun observeAllUsers(): Flow<List<UserProfile>> =
        db.collection("users").snapshots()
            .map { it.toObjects(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { u -> u.createdAt?.seconds ?: 0L } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "users")
                throw unwrapped
            }

    fun observeAllCategories(): Flow<List<StoreCategory>> =
        db.collection("categories").snapshots()
            .map { it.toObjects(StoreCategory::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedBy { c -> c.sortOrder } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "categories")
                throw unwrapped
            }

    fun observeAllBanners(): Flow<List<StoreBanner>> =
        db.collection("banners").snapshots()
            .map { it.toObjects(StoreBanner::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedBy { b -> b.sortOrder } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "banners")
                throw unwrapped
            }

    fun observeAllReviews(): Flow<List<AppReview>> =
        db.collection("app_reviews").snapshots()
            .map { it.toObjects(AppReview::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { r -> r.reportedCount * 100000 + (r.createdAt?.seconds ?: 0L) } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "app_reviews")
                throw unwrapped
            }

    fun observeAllReports(): Flow<List<AppReport>> =
        db.collection("app_reports").snapshots()
            .map { it.toObjects(AppReport::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { r -> r.createdAt?.seconds ?: 0L } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "app_reports")
                throw unwrapped
            }

    fun observeAuditLogs(): Flow<List<AuditLogRecord>> =
        db.collection("audit_logs").snapshots()
            .map { it.toObjects(AuditLogRecord::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { l -> l.createdAt?.seconds ?: 0L } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "audit_logs")
                throw unwrapped
            }

    // --- Bootstrap Default 15 Categories + Initial Banners + System Settings ---
    suspend fun initializeStoreCatalog(): Result<Unit> {
        return try {
            val uid = adminUid()
            val batch = db.batch()

            DefaultCatalogSeed.INITIAL_CATEGORIES.forEachIndexed { index, (triple, iconKey) ->
                val (id, nameEn, nameUr) = triple
                val docRef = db.collection("categories").document(id)
                batch.set(
                    docRef,
                    mapOf(
                        "nameEn" to nameEn,
                        "nameUr" to nameUr,
                        "iconKey" to iconKey,
                        "sortOrder" to index.toLong(),
                        "active" to true,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    ),
                )
            }

            val defaultBanners = listOf(
                mapOf(
                    "titleEn" to "Verified Android Apps",
                    "titleUr" to "تصدیق شدہ اینڈرائیڈ ایپس",
                    "subtitleEn" to "SHA-256 checked APKs reviewed by Barq admins",
                    "subtitleUr" to "برق ایڈمنز کی جانب سے تصدیق شدہ APK فائلیں",
                    "artworkKey" to "featured",
                    "destinationType" to "none",
                    "destinationId" to "",
                    "sortOrder" to 0L,
                    "active" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
                mapOf(
                    "titleEn" to "Islamic Apps Collection",
                    "titleUr" to "اسلامی ایپس کا انتخاب",
                    "subtitleEn" to "Quran, prayer times, and daily tools",
                    "subtitleUr" to "قرآن، اوقاتِ نماز اور روزمرہ اسلامی ایپس",
                    "artworkKey" to "islamic",
                    "destinationType" to "category",
                    "destinationId" to "islamic_apps",
                    "sortOrder" to 1L,
                    "active" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
                mapOf(
                    "titleEn" to "Trending Mobile Games",
                    "titleUr" to "مقبول موبائل گیمز",
                    "subtitleEn" to "Fast downloads and curated releases",
                    "subtitleUr" to "تیز ڈاؤن لوڈ اور منتخب نئے گیمز",
                    "artworkKey" to "games",
                    "destinationType" to "category",
                    "destinationId" to "games",
                    "sortOrder" to 2L,
                    "active" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            )
            val bannerIds = listOf("banner_featured", "banner_islamic", "banner_games")
            defaultBanners.forEachIndexed { idx, payload ->
                batch.set(db.collection("banners").document(bannerIds[idx]), payload)
            }

            batch.set(
                db.collection("system_settings").document("global"),
                mapOf(
                    "storeName" to "Barq App Store",
                    "storeDescription" to "Fast, verified Android application marketplace.",
                    "contactEmail" to "barqappofficial@gmail.com",
                    "privacyPolicyUrl" to "https://barqstore.app/privacy",
                    "termsUrl" to "https://barqstore.app/terms",
                    "maintenanceMode" to false,
                    "registrationsOpen" to true,
                    "downloadsEnabled" to true,
                    "defaultLanguage" to "en",
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            )

            batch.commit().await()
            logAudit("BOOTSTRAP_CATALOG", "categories", "global", "Initialized 15 categories, 3 banners, and system settings ($uid)")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "categories")
            Result.failure(e)
        }
    }

    // --- App Moderation ---
    suspend fun updateAppStatus(
        app: AppListing,
        newApprovalStatus: String,
        newPublicationStatus: String,
        reason: String = "",
    ): Result<Unit> {
        val path = "apps/${app.docId}"
        return try {
            val uid = adminUid()
            val updateData = mutableMapOf<String, Any>(
                "approvalStatus" to newApprovalStatus,
                "publicationStatus" to newPublicationStatus,
                "rejectionReason" to reason.trim().take(500),
                "updatedAt" to FieldValue.serverTimestamp(),
            )
            if (newApprovalStatus == "published") {
                updateData["publishedAt"] = FieldValue.serverTimestamp()
            }
            db.collection("apps").document(app.docId).update(updateData).await()

            // Immutable approval_history ledger
            db.collection("approval_history").document().set(
                mapOf(
                    "appId" to app.docId,
                    "appName" to app.appName.take(100),
                    "developerId" to app.developerId,
                    "previousStatus" to app.approvalStatus,
                    "newStatus" to newApprovalStatus,
                    "reason" to reason.trim().take(500),
                    "actorId" to uid,
                    "actorEmail" to adminEmail().take(200),
                    "createdAt" to FieldValue.serverTimestamp(),
                )
            ).await()

            // Notify developer
            db.collection("notifications").document().set(
                mapOf(
                    "recipientId" to app.developerId,
                    "type" to if (newApprovalStatus == "rejected") "rejection" else "approval",
                    "title" to "${app.appName}: ${newApprovalStatus.replaceFirstChar { it.uppercase() }}",
                    "body" to if (reason.isNotBlank()) reason.take(500) else "Your app status was updated to $newApprovalStatus.",
                    "relatedAppId" to app.docId,
                    "senderId" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                )
            ).await()

            logAudit("APP_STATUS_$newApprovalStatus", "apps", app.docId, "${app.appName}: ${app.approvalStatus} -> $newApprovalStatus")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun updateAppFlags(
        app: AppListing,
        featured: Boolean,
        trending: Boolean,
        recommended: Boolean,
    ): Result<Unit> {
        return try {
            adminUid()
            db.collection("apps").document(app.docId).update(
                mapOf(
                    "featured" to featured,
                    "trending" to trending,
                    "recommended" to recommended,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("APP_FLAGS", "apps", app.docId, "${app.appName}: featured=$featured, trending=$trending, recommended=$recommended")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "apps/${app.docId}")
            Result.failure(e)
        }
    }

    suspend fun deleteApp(app: AppListing): Result<Unit> {
        return try {
            adminUid()
            db.collection("apps").document(app.docId).delete().await()
            logAudit("APP_DELETE", "apps", app.docId, "Deleted app ${app.appName}")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "apps/${app.docId}")
            Result.failure(e)
        }
    }

    // --- Developer Management ---
    suspend fun updateDeveloperStatus(dev: DeveloperProfile, newStatus: String, reason: String = ""): Result<Unit> {
        return try {
            val uid = adminUid()
            db.collection("developers").document(dev.developerId).update(
                mapOf(
                    "status" to newStatus,
                    "rejectionReason" to reason.trim().take(500),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            db.collection("notifications").document().set(
                mapOf(
                    "recipientId" to dev.developerId,
                    "type" to if (newStatus == "rejected") "rejection" else "approval",
                    "title" to "Developer Account: ${newStatus.replaceFirstChar { it.uppercase() }}",
                    "body" to if (reason.isNotBlank()) reason.take(500) else "Your developer account is now $newStatus.",
                    "senderId" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("DEV_STATUS_$newStatus", "developers", dev.developerId, "${dev.developerName} -> $newStatus")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "developers/${dev.developerId}")
            Result.failure(e)
        }
    }

    // --- User Management ---
    suspend fun updateUserStatus(user: UserProfile, newStatus: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("users").document(user.userId).update(
                mapOf(
                    "accountStatus" to newStatus,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("USER_STATUS_$newStatus", "users", user.userId, "${user.displayName} -> $newStatus")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "users/${user.userId}")
            Result.failure(e)
        }
    }

    // --- Categories CRUD ---
    suspend fun saveCategory(
        categoryId: String?,
        nameEn: String,
        nameUr: String,
        iconKey: String,
        sortOrder: Long,
        active: Boolean,
    ): Result<Unit> {
        return try {
            adminUid()
            val cleanId = if (!categoryId.isNullOrBlank()) {
                categoryId
            } else {
                nameEn.lowercase().replace(Regex("[^a-z0-9]+"), "_").trim('_').ifBlank { "cat_${System.currentTimeMillis()}" }
            }.take(100)
            val docRef = db.collection("categories").document(cleanId)
            val snap = docRef.get().await()
            if (snap.exists()) {
                docRef.update(
                    mapOf(
                        "nameEn" to nameEn.trim().take(80),
                        "nameUr" to nameUr.trim().ifBlank { nameEn.trim() }.take(80),
                        "iconKey" to iconKey.take(40),
                        "sortOrder" to sortOrder.coerceIn(0L, 1000L),
                        "active" to active,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            } else {
                docRef.set(
                    mapOf(
                        "nameEn" to nameEn.trim().take(80),
                        "nameUr" to nameUr.trim().ifBlank { nameEn.trim() }.take(80),
                        "iconKey" to iconKey.take(40),
                        "sortOrder" to sortOrder.coerceIn(0L, 1000L),
                        "active" to active,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            logAudit("CATEGORY_SAVE", "categories", cleanId, "Saved category $nameEn")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "categories")
            Result.failure(e)
        }
    }

    suspend fun deleteCategory(categoryId: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("categories").document(categoryId).delete().await()
            logAudit("CATEGORY_DELETE", "categories", categoryId, "Deleted category $categoryId")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "categories/$categoryId")
            Result.failure(e)
        }
    }

    // --- Banners CRUD ---
    suspend fun saveBanner(
        bannerId: String?,
        titleEn: String,
        titleUr: String,
        subtitleEn: String,
        subtitleUr: String,
        artworkKey: String,
        destinationType: String,
        destinationId: String,
        active: Boolean,
    ): Result<Unit> {
        return try {
            adminUid()
            val docRef = if (!bannerId.isNullOrBlank()) {
                db.collection("banners").document(bannerId)
            } else {
                db.collection("banners").document()
            }
            val snap = docRef.get().await()
            if (snap.exists()) {
                docRef.update(
                    mapOf(
                        "titleEn" to titleEn.trim().take(120),
                        "titleUr" to titleUr.trim().ifBlank { titleEn.trim() }.take(120),
                        "subtitleEn" to subtitleEn.trim().take(200),
                        "subtitleUr" to subtitleUr.trim().ifBlank { subtitleEn.trim() }.take(200),
                        "artworkKey" to artworkKey,
                        "destinationType" to destinationType,
                        "destinationId" to destinationId.trim().take(128),
                        "active" to active,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            } else {
                docRef.set(
                    mapOf(
                        "titleEn" to titleEn.trim().take(120),
                        "titleUr" to titleUr.trim().ifBlank { titleEn.trim() }.take(120),
                        "subtitleEn" to subtitleEn.trim().take(200),
                        "subtitleUr" to subtitleUr.trim().ifBlank { subtitleEn.trim() }.take(200),
                        "artworkKey" to artworkKey,
                        "destinationType" to destinationType,
                        "destinationId" to destinationId.trim().take(128),
                        "sortOrder" to 10L,
                        "active" to active,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            logAudit("BANNER_SAVE", "banners", docRef.id, "Saved banner $titleEn")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "banners")
            Result.failure(e)
        }
    }

    suspend fun deleteBanner(bannerId: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("banners").document(bannerId).delete().await()
            logAudit("BANNER_DELETE", "banners", bannerId, "Deleted banner $bannerId")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "banners/$bannerId")
            Result.failure(e)
        }
    }

    // --- Reviews & Reports ---
    suspend fun moderateReview(reviewId: String, newStatus: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("app_reviews").document(reviewId).update(
                mapOf(
                    "status" to newStatus,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("REVIEW_$newStatus", "app_reviews", reviewId, "Moderated review -> $newStatus")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "app_reviews/$reviewId")
            Result.failure(e)
        }
    }

    suspend fun resolveReport(reportId: String, newStatus: String, resolutionNote: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("app_reports").document(reportId).update(
                mapOf(
                    "status" to newStatus,
                    "resolutionNote" to resolutionNote.trim().take(500),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("REPORT_$newStatus", "app_reports", reportId, "Report resolved: $newStatus")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "app_reports/$reportId")
            Result.failure(e)
        }
    }

    // --- Broadcast Notifications ---
    suspend fun sendNotification(
        recipientId: String,
        type: String,
        title: String,
        body: String,
    ): Result<Unit> {
        return try {
            val uid = adminUid()
            val docRef = db.collection("notifications").document()
            docRef.set(
                mapOf(
                    "recipientId" to recipientId.trim().take(128),
                    "type" to type,
                    "title" to title.trim().take(140),
                    "body" to body.trim().take(1000),
                    "senderId" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("NOTIFY_SEND", "notifications", docRef.id, "Sent $type notification to $recipientId")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, "notifications")
            Result.failure(e)
        }
    }

    // --- System Settings ---
    suspend fun saveSystemSettings(settings: SystemSettings): Result<Unit> {
        return try {
            adminUid()
            db.collection("system_settings").document("global").set(
                mapOf(
                    "storeName" to settings.storeName.trim().take(80),
                    "storeDescription" to settings.storeDescription.trim().take(500),
                    "contactEmail" to settings.contactEmail.trim().take(200),
                    "privacyPolicyUrl" to settings.privacyPolicyUrl.trim().take(1000),
                    "termsUrl" to settings.termsUrl.trim().take(1000),
                    "maintenanceMode" to settings.maintenanceMode,
                    "registrationsOpen" to settings.registrationsOpen,
                    "downloadsEnabled" to settings.downloadsEnabled,
                    "defaultLanguage" to if (settings.defaultLanguage == "ur") "ur" else "en",
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("SETTINGS_UPDATE", "system_settings", "global", "Updated global store settings")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "system_settings/global")
            Result.failure(e)
        }
    }
}
