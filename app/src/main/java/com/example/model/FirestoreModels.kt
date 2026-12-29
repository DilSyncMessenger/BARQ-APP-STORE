package com.example.model

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

@Keep
@IgnoreExtraProperties
data class UserProfile(
    @DocumentId val docId: String = "",
    val userId: String = "",
    val displayName: String = "",
    val email: String = "",
    val photoUrl: String = "",
    val role: String = "user",
    val accountStatus: String = "active",
    val preferredLanguage: String = "en",
    val notificationPrefs: Map<String, Boolean>? = null,
    val lastActiveAt: Timestamp? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class DeveloperProfile(
    @DocumentId val docId: String = "",
    val developerId: String = "",
    val fullName: String = "",
    val developerName: String = "",
    val email: String = "",
    val mobileNumber: String = "",
    val country: String = "",
    val description: String = "",
    val website: String = "",
    val profileImageUrl: String = "",
    val status: String = "pending",
    val rejectionReason: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class StoreCategory(
    @DocumentId val docId: String = "",
    val nameEn: String = "",
    val nameUr: String = "",
    val iconKey: String = "apps",
    val bannerUrl: String = "",
    val sortOrder: Long = 0L,
    val active: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun localizedName(isUrdu: Boolean): String = if (isUrdu && nameUr.isNotBlank()) nameUr else nameEn
}

@Keep
@IgnoreExtraProperties
data class StoreBanner(
    @DocumentId val docId: String = "",
    val titleEn: String = "",
    val titleUr: String = "",
    val subtitleEn: String = "",
    val subtitleUr: String = "",
    val imageUrl: String = "",
    val artworkKey: String = "featured",
    val destinationType: String = "none",
    val destinationId: String = "",
    val sortOrder: Long = 0L,
    val active: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun localizedTitle(isUrdu: Boolean): String = if (isUrdu && titleUr.isNotBlank()) titleUr else titleEn
    fun localizedSubtitle(isUrdu: Boolean): String = if (isUrdu && subtitleUr.isNotBlank()) subtitleUr else subtitleEn
}

@Keep
@IgnoreExtraProperties
data class AppListing(
    @DocumentId val docId: String = "",
    val appName: String = "",
    val packageName: String = "",
    val developerId: String = "",
    val developerName: String = "",
    val categoryId: String = "",
    val categoryName: String = "",
    val appIconUrl: String = "",
    val screenshots: List<String> = emptyList(),
    val shortDescription: String = "",
    val fullDescription: String = "",
    val whatsNew: String = "",
    val versionName: String = "1.0.0",
    val versionCode: Long = 1L,
    val minimumSdk: Long = 24L,
    val apkDownloadUrl: String = "",
    val apkStoragePath: String = "",
    val apkSha256: String = "",
    val signingCertificateFingerprint: String = "",
    val fileSize: Long = 0L,
    val privacyPolicyUrl: String = "",
    val supportEmail: String = "",
    val permissionsList: List<String> = emptyList(),
    val approvalStatus: String = "pending",
    val publicationStatus: String = "unpublished",
    val rejectionReason: String = "",
    val featured: Boolean = false,
    val trending: Boolean = false,
    val recommended: Boolean = false,
    val rightsConfirmed: Boolean = true,
    val totalDownloads: Long = 0L,
    val averageRating: Double = 0.0,
    val reviewCount: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
    val publishedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class AppVersionRecord(
    @DocumentId val docId: String = "",
    val appId: String = "",
    val developerId: String = "",
    val packageName: String = "",
    val versionName: String = "",
    val versionCode: Long = 1L,
    val minimumSdk: Long = 24L,
    val whatsNew: String = "",
    val apkDownloadUrl: String = "",
    val apkSha256: String = "",
    val signingCertificateFingerprint: String = "",
    val fileSize: Long = 0L,
    val approvalStatus: String = "pending",
    val rejectionReason: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class AppReview(
    @DocumentId val docId: String = "",
    val appId: String = "",
    val appName: String = "",
    val userId: String = "",
    val userName: String = "",
    val rating: Long = 5L,
    val comment: String = "",
    val status: String = "active",
    val reportedCount: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class AppReport(
    @DocumentId val docId: String = "",
    val targetType: String = "app",
    val targetId: String = "",
    val targetName: String = "",
    val reporterId: String = "",
    val reporterName: String = "",
    val reason: String = "malware",
    val details: String = "",
    val status: String = "open",
    val resolutionNote: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class DownloadRecord(
    @DocumentId val docId: String = "",
    val userId: String = "",
    val appId: String = "",
    val appName: String = "",
    val packageName: String = "",
    val appIconUrl: String = "",
    val versionName: String = "",
    val versionCode: Long = 1L,
    val fileSize: Long = 0L,
    val sha256Verified: Boolean = false,
    val counted: Boolean = false,
    val bytesDownloaded: Long = 0L,
    val errorMessage: String = "",
    val status: String = "waiting",
    val developerId: String = "",
    val categoryName: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class FavoriteApp(
    @DocumentId val docId: String = "",
    val userId: String = "",
    val appId: String = "",
    val appName: String = "",
    val categoryName: String = "",
    val appIconUrl: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class StoreNotification(
    @DocumentId val docId: String = "",
    val recipientId: String = "all_users",
    val type: String = "developer_announcement",
    val title: String = "",
    val body: String = "",
    val relatedAppId: String = "",
    val senderId: String = "",
    val targetAudience: String = "",
    val campaignId: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class DeveloperRequestRecord(
    @DocumentId val docId: String = "",
    val developerId: String = "",
    val subject: String = "",
    val message: String = "",
    val status: String = "open",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class ApprovalHistoryRecord(
    @DocumentId val docId: String = "",
    val appId: String = "",
    val appName: String = "",
    val developerId: String = "",
    val previousStatus: String = "",
    val newStatus: String = "",
    val reason: String = "",
    val actorId: String = "",
    val actorEmail: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class AuditLogRecord(
    @DocumentId val docId: String = "",
    val actorId: String = "",
    val actorEmail: String = "",
    val action: String = "",
    val targetCollection: String = "",
    val targetId: String = "",
    val summary: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class SystemSettings(
    @DocumentId val docId: String = "",
    val storeName: String = "Barq App Store",
    val storeDescription: String = "Fast, verified Android application marketplace.",
    val contactEmail: String = "barqappofficial@gmail.com",
    val privacyPolicyUrl: String = "https://barqstore.app/privacy",
    val termsUrl: String = "https://barqstore.app/terms",
    val maintenanceMode: Boolean = false,
    val registrationsOpen: Boolean = true,
    val downloadsEnabled: Boolean = true,
    val defaultLanguage: String = "en",
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

object DefaultCatalogSeed {
    val INITIAL_CATEGORIES = listOf(
        Triple("all_apps", "All Apps", "تمام ایپس") to "apps",
        Triple("games", "Games", "گیمز") to "games",
        Triple("islamic_apps", "Islamic Apps", "اسلامی ایپس") to "islamic",
        Triple("education", "Education", "تعلیم") to "education",
        Triple("business", "Business", "کاروبار") to "business",
        Triple("communication", "Communication", "رابطہ") to "chat",
        Triple("social", "Social", "سوشل") to "social",
        Triple("entertainment", "Entertainment", "تفریح") to "entertainment",
        Triple("tools", "Tools", "ٹولز") to "tools",
        Triple("photography", "Photography", "فوٹوگرافی") to "camera",
        Triple("health_fitness", "Health & Fitness", "صحت اور فٹنس") to "health",
        Triple("shopping", "Shopping", "شاپنگ") to "shopping",
        Triple("finance", "Finance", "مالیات") to "finance",
        Triple("productivity", "Productivity", "پروڈکٹیویٹی") to "productivity",
        Triple("news_magazines", "News & Magazines", "خبریں اور میگزین") to "news",
    )
}
