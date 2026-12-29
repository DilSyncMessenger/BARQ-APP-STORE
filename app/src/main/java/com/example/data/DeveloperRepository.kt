package com.example.data

import com.example.model.AppListing
import com.example.model.AppVersionRecord
import com.example.model.ApprovalHistoryRecord
import com.example.model.DeveloperProfile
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

data class AppSubmissionInput(
    val existingAppId: String? = null,
    val appName: String,
    val packageName: String,
    val developerName: String,
    val categoryId: String,
    val categoryName: String,
    val appIconUrl: String,
    val screenshots: List<String>,
    val shortDescription: String,
    val fullDescription: String,
    val whatsNew: String,
    val versionName: String,
    val versionCode: Long,
    val minimumSdk: Long,
    val apkDownloadUrl: String,
    val apkSha256: String,
    val signingCertificateFingerprint: String,
    val fileSize: Long,
    val privacyPolicyUrl: String,
    val supportEmail: String,
    val permissionsList: List<String>,
    val rightsConfirmed: Boolean,
)

class DeveloperRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
) {
    private fun requireUserId(): String =
        auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google.")

    fun observeDeveloperProfile(userId: String): Flow<DeveloperProfile?> =
        db.collection("developers").document(userId)
            .snapshots()
            .map { snap -> snap.toObject(DeveloperProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == userId) {
                    handleFirestoreError(unwrapped, OperationType.GET, "developers/$userId")
                }
                throw unwrapped
            }

    fun observeDeveloperApps(developerId: String): Flow<List<AppListing>> =
        db.collection("apps")
            .whereEqualTo("developerId", developerId)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(AppListing::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.updatedAt?.seconds ?: it.createdAt?.seconds ?: 0L }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == developerId) {
                    handleFirestoreError(unwrapped, OperationType.LIST, "apps")
                }
                throw unwrapped
            }

    fun observeDeveloperApprovalHistory(developerId: String): Flow<List<ApprovalHistoryRecord>> =
        db.collection("approval_history")
            .whereEqualTo("developerId", developerId)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(ApprovalHistoryRecord::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt?.seconds ?: 0L }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == developerId) {
                    handleFirestoreError(unwrapped, OperationType.LIST, "approval_history")
                }
                throw unwrapped
            }

    fun observeDeveloperVersions(developerId: String): Flow<List<AppVersionRecord>> =
        db.collection("app_versions")
            .whereEqualTo("developerId", developerId)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(AppVersionRecord::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt?.seconds ?: 0L }
            }
            .catch { error ->
                val unwrapped = error.unwrapFirestoreError()
                if (auth.currentUser?.uid == developerId) {
                    handleFirestoreError(unwrapped, OperationType.LIST, "app_versions")
                }
                throw unwrapped
            }

    suspend fun registerDeveloper(
        fullName: String,
        developerName: String,
        email: String,
        mobileNumber: String,
        country: String,
        description: String,
        website: String,
    ): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val path = "developers/$uid"
        return try {
            require(fullName.trim().length >= 2) { "Full name must be at least 2 characters." }
            require(developerName.trim().length >= 2) { "Developer studio name must be at least 2 characters." }
            require(country.trim().length >= 2) { "Country is required." }
            require(description.trim().length >= 5) { "Description must be at least 5 characters." }

            val docRef = db.collection("developers").document(uid)
            val snap = docRef.get().await()
            if (snap.exists()) {
                docRef.update(
                    mapOf(
                        "fullName" to fullName.trim().take(100),
                        "developerName" to developerName.trim().take(100),
                        "mobileNumber" to mobileNumber.trim().take(40),
                        "country" to country.trim().take(80),
                        "description" to description.trim().take(1000),
                        "website" to website.trim().take(500),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            } else {
                docRef.set(
                    mapOf(
                        "developerId" to uid,
                        "fullName" to fullName.trim().take(100),
                        "developerName" to developerName.trim().take(100),
                        "email" to email.trim().take(200),
                        "mobileNumber" to mobileNumber.trim().take(40),
                        "country" to country.trim().take(80),
                        "description" to description.trim().take(1000),
                        "website" to website.trim().take(500),
                        "status" to "pending",
                        "accountStatus" to "pending",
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

    suspend fun submitApp(input: AppSubmissionInput, asAdminAutoPublish: Boolean = false): Result<String> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val isUpdate = !input.existingAppId.isNullOrBlank()
        val docRef = if (isUpdate) {
            db.collection("apps").document(input.existingAppId!!)
        } else {
            db.collection("apps").document()
        }
        return try {
            require(input.appName.trim().length in 2..80) { "App name must be 2–80 characters." }
            require(input.packageName.trim().length in 3..150) { "Valid package name is required." }
            require(input.shortDescription.trim().length in 5..200) { "Short description must be 5–200 characters." }
            require(input.fullDescription.trim().length in 10..4000) { "Full description must be at least 10 characters." }
            require(input.rightsConfirmed) { "Please confirm ownership or distribution rights." }
            require(input.versionCode >= 1L) { "Version code must be 1 or higher." }

            if (isUpdate) {
                val updateMap = mapOf(
                    "appName" to input.appName.trim().take(80),
                    "categoryId" to input.categoryId.take(128),
                    "categoryName" to input.categoryName.take(80),
                    "appIconUrl" to input.appIconUrl.trim().take(1000),
                    "screenshots" to input.screenshots.filter { it.isNotBlank() }.take(8),
                    "shortDescription" to input.shortDescription.trim().take(200),
                    "fullDescription" to input.fullDescription.trim().take(4000),
                    "whatsNew" to input.whatsNew.trim().take(1000),
                    "versionName" to input.versionName.trim().take(40),
                    "versionCode" to input.versionCode.coerceAtLeast(1L),
                    "minimumSdk" to input.minimumSdk.coerceIn(16L, 40L),
                    "apkDownloadUrl" to input.apkDownloadUrl.trim().take(1500),
                    "apkSha256" to input.apkSha256.trim().take(128),
                    "signingCertificateFingerprint" to input.signingCertificateFingerprint.trim().take(200),
                    "fileSize" to input.fileSize.coerceAtLeast(0L),
                    "privacyPolicyUrl" to input.privacyPolicyUrl.trim().take(1000),
                    "supportEmail" to input.supportEmail.trim().take(200),
                    "permissionsList" to input.permissionsList.take(25),
                    "approvalStatus" to if (asAdminAutoPublish) "published" else "pending",
                    "publicationStatus" to if (asAdminAutoPublish) "published" else "unpublished",
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
                docRef.update(updateMap).await()
            } else {
                val normalizedPackage = input.packageName.trim()
                val safePackageId = normalizedPackage.lowercase().replace(".", "_")
                require(safePackageId.matches(Regex("^[a-z0-9_]+$"))) {
                    "Package name must use letters, numbers, underscores, and dots."
                }
                val pkgLockRef = db.collection("package_registry").document(safePackageId)
                val createMap = mutableMapOf<String, Any>(
                    "appName" to input.appName.trim().take(80),
                    "packageName" to normalizedPackage.take(150),
                    "developerId" to uid,
                    "developerName" to input.developerName.trim().ifBlank { "Developer" }.take(100),
                    "categoryId" to input.categoryId.take(128),
                    "categoryName" to input.categoryName.take(80),
                    "appIconUrl" to input.appIconUrl.trim().take(1000),
                    "screenshots" to input.screenshots.filter { it.isNotBlank() }.take(8),
                    "shortDescription" to input.shortDescription.trim().take(200),
                    "fullDescription" to input.fullDescription.trim().take(4000),
                    "whatsNew" to input.whatsNew.trim().take(1000),
                    "versionName" to input.versionName.trim().ifBlank { "1.0.0" }.take(40),
                    "versionCode" to input.versionCode.coerceAtLeast(1L),
                    "minimumSdk" to input.minimumSdk.coerceIn(16L, 40L),
                    "apkDownloadUrl" to input.apkDownloadUrl.trim().take(1500),
                    "apkSha256" to input.apkSha256.trim().take(128),
                    "signingCertificateFingerprint" to input.signingCertificateFingerprint.trim().take(200),
                    "fileSize" to input.fileSize.coerceAtLeast(0L),
                    "privacyPolicyUrl" to input.privacyPolicyUrl.trim().take(1000),
                    "supportEmail" to input.supportEmail.trim().take(200),
                    "permissionsList" to input.permissionsList.take(25),
                    "approvalStatus" to if (asAdminAutoPublish) "published" else "pending",
                    "publicationStatus" to if (asAdminAutoPublish) "published" else "unpublished",
                    "featured" to false,
                    "trending" to false,
                    "recommended" to false,
                    "rightsConfirmed" to true,
                    "totalDownloads" to 0L,
                    "averageRating" to 0.0,
                    "reviewCount" to 0L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
                if (asAdminAutoPublish) {
                    createMap["publishedAt"] = FieldValue.serverTimestamp()
                }
                val lockMap = mapOf(
                    "packageName" to normalizedPackage.take(150),
                    "appId" to docRef.id,
                    "developerId" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                )
                db.runTransaction { tx ->
                    val existingLock = tx.get(pkgLockRef)
                    if (existingLock.exists()) {
                        throw IllegalStateException("Package name '$normalizedPackage' is already registered.")
                    }
                    tx.set(pkgLockRef, lockMap)
                    tx.set(docRef, createMap)
                }.await()
            }

            // Record version submission history
            db.collection("app_versions").document().set(
                mapOf(
                    "appId" to docRef.id,
                    "developerId" to uid,
                    "packageName" to input.packageName.trim().take(150),
                    "versionName" to input.versionName.trim().ifBlank { "1.0.0" }.take(40),
                    "versionCode" to input.versionCode.coerceAtLeast(1L),
                    "minimumSdk" to input.minimumSdk.coerceIn(16L, 40L),
                    "whatsNew" to input.whatsNew.trim().take(1000),
                    "apkDownloadUrl" to input.apkDownloadUrl.trim().take(1500),
                    "apkSha256" to input.apkSha256.trim().take(128),
                    "signingCertificateFingerprint" to input.signingCertificateFingerprint.trim().take(200),
                    "fileSize" to input.fileSize.coerceAtLeast(0L),
                    "approvalStatus" to if (asAdminAutoPublish) "published" else "pending",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()

            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun submitSupportRequest(subject: String, message: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val docRef = db.collection("developer_requests").document()
        return try {
            require(subject.trim().length >= 3) { "Subject must be at least 3 characters." }
            require(message.trim().length >= 5) { "Message must be at least 5 characters." }
            docRef.set(
                mapOf(
                    "developerId" to uid,
                    "subject" to subject.trim().take(140),
                    "message" to message.trim().take(2000),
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
}
