package com.example.data

import com.example.model.AppListing
import com.example.model.AppReport
import com.example.model.AppReview
import com.example.model.AuditLogRecord
import com.example.model.DefaultCatalogSeed
import com.example.model.DeveloperProfile
import com.example.model.PaymentCodeRecord
import com.example.model.StoreBanner
import com.example.model.StoreCategory
import com.example.model.StorePageRecord
import com.example.model.SystemSettings
import com.example.model.UserProfile
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.snapshots
import java.security.SecureRandom
import java.util.Date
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

    fun observeAllPages(): Flow<List<StorePageRecord>> =
        db.collection("store_pages").snapshots()
            .map { it.toObjects(StorePageRecord::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedBy { p -> p.sortOrder } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "store_pages")
                emit(emptyList())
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

    fun observePaymentCodes(): Flow<List<PaymentCodeRecord>> =
        db.collection("payment_codes").snapshots()
            .map { it.toObjects(PaymentCodeRecord::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { c -> c.createdAt?.seconds ?: 0L } }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                handleFirestoreError(unwrapped, OperationType.LIST, "payment_codes")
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

    suspend fun verifyDeveloperPayment(dev: DeveloperProfile, approveToo: Boolean): Result<Unit> {
        return try {
            val uid = adminUid()
            val updates = mutableMapOf<String, Any>(
                "paymentStatus" to "verified",
                "paymentRejectionReason" to "",
                "paymentVerifiedAt" to FieldValue.serverTimestamp(),
                "paymentVerifiedBy" to uid,
                "updatedAt" to FieldValue.serverTimestamp(),
            )
            if (approveToo) {
                updates["status"] = "approved"
                updates["accountStatus"] = "approved"
                updates["rejectionReason"] = ""
            }
            db.collection("developers").document(dev.developerId).update(updates).await()
            db.collection("notifications").document().set(
                mapOf(
                    "recipientId" to dev.developerId,
                    "type" to "approval",
                    "title" to if (approveToo) "Payment Verified & Account Approved" else "Developer Payment Verified",
                    "body" to if (approveToo) {
                        "Your payment proof was verified and your developer account is now approved."
                    } else {
                        "Your registration payment has been verified."
                    },
                    "senderId" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit(
                if (approveToo) "DEV_PAYMENT_VERIFY_APPROVE" else "DEV_PAYMENT_VERIFY",
                "developers",
                dev.developerId,
                "Verified payment for ${dev.developerName} (approveToo=$approveToo)",
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "developers/${dev.developerId}")
            Result.failure(e)
        }
    }

    suspend fun rejectDeveloperPayment(dev: DeveloperProfile, reason: String): Result<Unit> {
        return try {
            val uid = adminUid()
            val cleanReason = reason.trim().ifBlank { "Payment proof could not be verified." }.take(500)
            db.collection("developers").document(dev.developerId).update(
                mapOf(
                    "paymentStatus" to "rejected",
                    "paymentRejectionReason" to cleanReason,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            db.collection("notifications").document().set(
                mapOf(
                    "recipientId" to dev.developerId,
                    "type" to "rejection",
                    "title" to "Payment Proof Rejected",
                    "body" to cleanReason,
                    "senderId" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("DEV_PAYMENT_REJECT", "developers", dev.developerId, "Rejected payment proof for ${dev.developerName}")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "developers/${dev.developerId}")
            Result.failure(e)
        }
    }

    suspend fun updateDeveloperQuota(dev: DeveloperProfile, feeExempt: Boolean, freeAppLimitOverride: Long): Result<Unit> {
        return try {
            adminUid()
            val safeLimit = freeAppLimitOverride.coerceIn(-1L, 1000L)
            db.collection("developers").document(dev.developerId).update(
                mapOf(
                    "feeExempt" to feeExempt,
                    "freeAppLimitOverride" to safeLimit,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit(
                "DEV_QUOTA_UPDATE",
                "developers",
                dev.developerId,
                "${dev.developerName}: feeExempt=$feeExempt, freeLimitOverride=$safeLimit",
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "developers/${dev.developerId}")
            Result.failure(e)
        }
    }

    // --- Payment Codes (Super Admin unique single-use codes) ---
    fun generatePaymentCode(): String {
        val alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        val random = SecureRandom()
        val raw = buildString(12) {
            repeat(12) { append(alphabet[random.nextInt(alphabet.length)]) }
        }
        return "BARQ-${raw.substring(0, 4)}-${raw.substring(4, 8)}-${raw.substring(8, 12)}"
    }

    suspend fun createPaymentCode(
        customCode: String,
        label: String,
        amount: Double,
        currency: String,
        feeExempt: Boolean,
        freeAppLimit: Long,
        autoApproveDeveloper: Boolean,
        assignedEmail: String,
        expiresInDays: Int,
    ): Result<String> {
        return try {
            val uid = adminUid()
            val cleaned = customCode.trim().uppercase().replace(Regex("[^A-Z0-9-]"), "")
            val code = cleaned.ifBlank { generatePaymentCode() }
            require(code.matches(Regex("^[A-Z0-9-]{8,32}$"))) {
                "Code must be 8–32 characters (A-Z, 0-9, hyphen)."
            }
            val codeRef = db.collection("payment_codes").document(code)
            if (codeRef.get().await().exists()) {
                throw IllegalStateException("Code $code already exists. Generate another.")
            }
            val cleanEmail = assignedEmail.trim().lowercase().take(200)
            require(cleanEmail.isEmpty() || cleanEmail.contains("@")) {
                "Assigned email must be valid."
            }
            val data = mutableMapOf<String, Any>(
                "code" to code,
                "status" to "active",
                "label" to label.trim().take(120),
                "amount" to amount.coerceIn(0.0, 10_000_000.0),
                "currency" to currency.trim().uppercase().ifBlank { "PKR" }.take(12),
                "feeExempt" to feeExempt,
                "freeAppLimit" to freeAppLimit.coerceIn(-1L, 1000L),
                "autoApproveDeveloper" to autoApproveDeveloper,
                "assignedEmail" to cleanEmail,
                "createdBy" to uid,
                "createdAt" to FieldValue.serverTimestamp(),
            )
            if (expiresInDays > 0) {
                val clamped = expiresInDays.coerceAtMost(365).toLong()
                data["expiresAt"] = Timestamp(Date(System.currentTimeMillis() + clamped * 86_400_000L))
            }
            codeRef.set(data).await()
            logAudit("PAYMENT_CODE_CREATE", "payment_codes", code, "Created code $code")
            Result.success(code)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, "payment_codes")
            Result.failure(e)
        }
    }

    suspend fun setPaymentCodeStatus(code: String, status: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("payment_codes").document(code).update("status", status).await()
            logAudit("PAYMENT_CODE_$status", "payment_codes", code, "Set payment code $code -> $status")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "payment_codes/$code")
            Result.failure(e)
        }
    }

    suspend fun deletePaymentCode(code: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("payment_codes").document(code).delete().await()
            logAudit("PAYMENT_CODE_DELETE", "payment_codes", code, "Deleted payment code $code")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "payment_codes/$code")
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
        bannerUrl: String = "",
    ): Result<Unit> {
        return try {
            adminUid()
            val cleanBanner = bannerUrl.trim().take(1000).let {
                if (it.isBlank() || it.startsWith("https://")) it else ""
            }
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
                        "bannerUrl" to cleanBanner,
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
                        "bannerUrl" to cleanBanner,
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
        imageUrl: String = "",
    ): Result<Unit> {
        return try {
            adminUid()
            val cleanImageUrl = imageUrl.trim().take(1000).let {
                if (it.isBlank() || it.startsWith("https://")) it else ""
            }
            val safeDestType = when (destinationType) {
                "app", "category", "url", "none" -> destinationType
                else -> "none"
            }
            val trimmedDestId = destinationId.trim().take(500)
            if (safeDestType == "url" && trimmedDestId.isNotBlank() && !trimmedDestId.startsWith("https://")) {
                return Result.failure(IllegalArgumentException("Banner destination URL must start with https://"))
            }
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
                        "imageUrl" to cleanImageUrl,
                        "artworkKey" to artworkKey,
                        "destinationType" to safeDestType,
                        "destinationId" to if (safeDestType == "none") "" else trimmedDestId,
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
                        "imageUrl" to cleanImageUrl,
                        "artworkKey" to artworkKey,
                        "destinationType" to safeDestType,
                        "destinationId" to if (safeDestType == "none") "" else trimmedDestId,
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

    // --- Dynamic CMS Pages CRUD ---
    suspend fun saveStorePage(
        pageId: String?,
        slugInput: String,
        titleEn: String,
        titleUr: String,
        summaryEn: String,
        summaryUr: String,
        bodyEn: String,
        bodyUr: String,
        coverImageUrl: String,
        externalUrl: String,
        placement: String,
        showInMenu: Boolean,
        sortOrder: Long,
        active: Boolean,
    ): Result<Unit> {
        return try {
            adminUid()
            val cleanSlug = (pageId?.ifBlank { null } ?: slugInput.ifBlank { titleEn })
                .trim()
                .lowercase()
                .replace(Regex("[^a-z0-9-]+"), "-")
                .trim('-')
                .take(80)
            if (!cleanSlug.matches(Regex("^[a-z0-9-]{2,80}$"))) {
                return Result.failure(IllegalArgumentException("Page slug must be 2–80 characters (a-z, 0-9, hyphens)."))
            }
            val cleanTitle = titleEn.trim().take(120)
            if (cleanTitle.isBlank()) {
                return Result.failure(IllegalArgumentException("English title is required."))
            }
            val cleanHttps: (String) -> String = { raw ->
                val t = raw.trim().take(1000)
                if (t.isBlank() || t.startsWith("https://")) t else ""
            }
            val safePlacement = if (placement in listOf("legal", "footer", "home", "developer", "all")) placement else "legal"
            val docRef = db.collection("store_pages").document(cleanSlug)
            val snap = docRef.get().await()
            if (snap.exists()) {
                docRef.update(
                    mapOf(
                        "titleEn" to cleanTitle,
                        "titleUr" to titleUr.trim().take(120),
                        "summaryEn" to summaryEn.trim().take(300),
                        "summaryUr" to summaryUr.trim().take(300),
                        "bodyEn" to bodyEn.trim().take(15000),
                        "bodyUr" to bodyUr.trim().take(15000),
                        "coverImageUrl" to cleanHttps(coverImageUrl),
                        "externalUrl" to cleanHttps(externalUrl),
                        "placement" to safePlacement,
                        "showInMenu" to showInMenu,
                        "sortOrder" to sortOrder.coerceIn(0L, 1000L),
                        "active" to active,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            } else {
                docRef.set(
                    mapOf(
                        "slug" to cleanSlug,
                        "titleEn" to cleanTitle,
                        "titleUr" to titleUr.trim().take(120),
                        "summaryEn" to summaryEn.trim().take(300),
                        "summaryUr" to summaryUr.trim().take(300),
                        "bodyEn" to bodyEn.trim().take(15000),
                        "bodyUr" to bodyUr.trim().take(15000),
                        "coverImageUrl" to cleanHttps(coverImageUrl),
                        "externalUrl" to cleanHttps(externalUrl),
                        "placement" to safePlacement,
                        "showInMenu" to showInMenu,
                        "sortOrder" to sortOrder.coerceIn(0L, 1000L),
                        "active" to active,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
            logAudit("PAGE_SAVE", "store_pages", cleanSlug, "Saved page $cleanTitle ($cleanSlug)")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "store_pages")
            Result.failure(e)
        }
    }

    suspend fun deleteStorePage(slug: String): Result<Unit> {
        return try {
            adminUid()
            db.collection("store_pages").document(slug).delete().await()
            logAudit("PAGE_DELETE", "store_pages", slug, "Deleted page $slug")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "store_pages/$slug")
            Result.failure(e)
        }
    }

    suspend fun seedDefaultPages(excludeSlug: String? = null): Result<Int> {
        return try {
            adminUid()
            var created = 0
            for (p in DefaultCatalogSeed.DEFAULT_PAGES) {
                if (excludeSlug != null && p.slug == excludeSlug) continue
                val docRef = db.collection("store_pages").document(p.slug)
                if (!docRef.get().await().exists()) {
                    docRef.set(
                        mapOf(
                            "slug" to p.slug,
                            "titleEn" to p.titleEn,
                            "titleUr" to p.titleUr,
                            "summaryEn" to p.summaryEn,
                            "summaryUr" to p.summaryUr,
                            "bodyEn" to p.bodyEn,
                            "bodyUr" to p.bodyUr,
                            "coverImageUrl" to "",
                            "externalUrl" to "",
                            "placement" to p.placement,
                            "showInMenu" to p.showInMenu,
                            "sortOrder" to p.sortOrder,
                            "active" to p.active,
                            "createdAt" to FieldValue.serverTimestamp(),
                            "updatedAt" to FieldValue.serverTimestamp(),
                        )
                    ).await()
                    created += 1
                }
            }
            logAudit("PAGE_SEED", "store_pages", "batch", "Seeded $created default store pages")
            Result.success(created)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "store_pages")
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
            val cleanHex = settings.primaryColorHex.trim().let {
                if (it.matches(Regex("^#[0-9a-fA-F]{6}$"))) it else ""
            }
            val cleanHttps: (String) -> String = { raw ->
                val t = raw.trim().take(1000)
                if (t.isBlank() || t.startsWith("https://")) t else ""
            }
            db.collection("system_settings").document("global").set(
                mapOf(
                    "storeName" to settings.storeName.trim().ifBlank { "Barq App Store" }.take(80),
                    "storeDescription" to settings.storeDescription.trim().take(500),
                    "contactEmail" to settings.contactEmail.trim().take(200),
                    "privacyPolicyUrl" to cleanHttps(settings.privacyPolicyUrl),
                    "termsUrl" to cleanHttps(settings.termsUrl),
                    "maintenanceMode" to settings.maintenanceMode,
                    "registrationsOpen" to settings.registrationsOpen,
                    "downloadsEnabled" to settings.downloadsEnabled,
                    "defaultLanguage" to if (settings.defaultLanguage == "ur") "ur" else "en",
                    "storeLogoUrl" to cleanHttps(settings.storeLogoUrl),
                    "storeFaviconUrl" to cleanHttps(settings.storeFaviconUrl),
                    "primaryColorHex" to cleanHex,
                    "storeTaglineEn" to settings.storeTaglineEn.trim().take(140),
                    "storeTaglineUr" to settings.storeTaglineUr.trim().take(140),
                    "footerText" to settings.footerText.trim().take(200),
                    "supportWhatsapp" to settings.supportWhatsapp.trim().take(40),
                    "websiteUrl" to cleanHttps(settings.websiteUrl),
                    "developerFeeEnabled" to settings.developerFeeEnabled,
                    "developerFeeAmount" to settings.developerFeeAmount.coerceIn(0.0, 10_000_000.0),
                    "developerFeeCurrency" to settings.developerFeeCurrency.trim().ifBlank { "PKR" }.take(12),
                    "developerFeeAccountTitle" to settings.developerFeeAccountTitle.trim().take(120),
                    "developerFeeAccountNumber" to settings.developerFeeAccountNumber.trim().take(120),
                    "developerFeeInstructions" to settings.developerFeeInstructions.trim().take(1000),
                    "freeAppModeEnabled" to settings.freeAppModeEnabled,
                    "defaultFreeAppLimit" to settings.defaultFreeAppLimit.coerceIn(0L, 1000L),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            logAudit("SETTINGS_UPDATE", "system_settings", "global", "Updated global branding, fee, and store settings")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "system_settings/global")
            Result.failure(e)
        }
    }
}
