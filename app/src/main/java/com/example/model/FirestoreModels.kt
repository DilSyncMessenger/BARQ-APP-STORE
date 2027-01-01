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
    val paymentStatus: String = "unpaid",
    val paymentAmount: Double = 0.0,
    val paymentCurrency: String = "PKR",
    val paymentMethod: String = "",
    val paymentReference: String = "",
    val paymentCodeUsed: String = "",
    val paymentProofUrl: String = "",
    val paymentRejectionReason: String = "",
    val paymentSubmittedAt: Timestamp? = null,
    val paymentVerifiedAt: Timestamp? = null,
    val paymentVerifiedBy: String = "",
    val feeExempt: Boolean = false,
    val freeAppLimitOverride: Long = -1L,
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
    val storeLogoUrl: String = "",
    val storeFaviconUrl: String = "",
    val primaryColorHex: String = "",
    val storeTaglineEn: String = "",
    val storeTaglineUr: String = "",
    val footerText: String = "",
    val supportWhatsapp: String = "",
    val websiteUrl: String = "",
    val developerFeeEnabled: Boolean = false,
    val developerFeeAmount: Double = 0.0,
    val developerFeeCurrency: String = "PKR",
    val developerFeeAccountTitle: String = "",
    val developerFeeAccountNumber: String = "",
    val developerFeeInstructions: String = "",
    val freeAppModeEnabled: Boolean = true,
    val defaultFreeAppLimit: Long = 2L,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class PaymentCodeRecord(
    @DocumentId val docId: String = "",
    val code: String = "",
    val status: String = "active",
    val label: String = "",
    val amount: Double = 0.0,
    val currency: String = "PKR",
    val feeExempt: Boolean = false,
    val freeAppLimit: Long = -1L,
    val autoApproveDeveloper: Boolean = true,
    val assignedEmail: String = "",
    val createdBy: String = "",
    val usedBy: String = "",
    val usedByEmail: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    val expiresAt: Timestamp? = null,
    val usedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class StorePageRecord(
    @DocumentId val docId: String = "",
    val slug: String = "",
    val titleEn: String = "",
    val titleUr: String = "",
    val summaryEn: String = "",
    val summaryUr: String = "",
    val bodyEn: String = "",
    val bodyUr: String = "",
    val coverImageUrl: String = "",
    val externalUrl: String = "",
    val placement: String = "legal",
    val showInMenu: Boolean = true,
    val sortOrder: Long = 0L,
    val active: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun localizedTitle(isUrdu: Boolean): String = if (isUrdu && titleUr.isNotBlank()) titleUr else titleEn
    fun localizedSummary(isUrdu: Boolean): String = if (isUrdu && summaryUr.isNotBlank()) summaryUr else summaryEn
    fun localizedBody(isUrdu: Boolean): String = if (isUrdu && bodyUr.isNotBlank()) bodyUr else bodyEn
}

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

    val DEFAULT_PAGES = listOf(
        StorePageRecord(
            slug = "about-us",
            titleEn = "About Us",
            titleUr = "ہمارے بارے میں",
            summaryEn = "Discover verified Android apps with transparent security checks.",
            summaryUr = "شفاف سیکیورٹی چیک کے ساتھ تصدیق شدہ اینڈرائیڈ ایپس دریافت کریں۔",
            bodyEn = "Welcome to our official Android marketplace. Every application undergoes review, SHA-256 verification, and signing certificate checks before publication.",
            bodyUr = "ہماری آفیشل اینڈرائیڈ مارکیٹ پلیس میں خوش آمدید۔ ہر ایپ اشاعت سے قبل جائزے، SHA-256 تصدیق اور سرٹیفکیٹ چیک سے گزرتی ہے۔",
            placement = "all",
            showInMenu = true,
            sortOrder = 0L,
            active = true,
        ),
        StorePageRecord(
            slug = "privacy-policy",
            titleEn = "Privacy Policy",
            titleUr = "رازداری کی پالیسی",
            summaryEn = "How account, download, and review data are protected.",
            summaryUr = "اکاؤنٹ، ڈاؤن لوڈ اور ریویو ڈیٹا کے تحفظ کی تفصیل۔",
            bodyEn = "We collect only essential authentication and marketplace interaction data (profile ID, submitted reviews, downloads, favorites, and developer submission metadata). We never sell personal data to third parties.",
            bodyUr = "ہم صرف ضروری اکاؤنٹ اور مارکیٹ پلیس ڈیٹا محفوظ کرتے ہیں۔ ذاتی معلومات کسی تیسرے فریق کو فروخت نہیں کی جاتیں۔",
            placement = "legal",
            showInMenu = true,
            sortOrder = 1L,
            active = true,
        ),
        StorePageRecord(
            slug = "terms-of-service",
            titleEn = "Terms of Service",
            titleUr = "شرائط و ضوابط",
            summaryEn = "Rules governing users and app downloads on this store.",
            summaryUr = "ایپ اسٹور کے استعمال اور ڈاؤن لوڈ سے متعلق شرائط۔",
            bodyEn = "Users download and install third-party Android APK packages at their own discretion via the Android Package Installer. Always verify developer trust before authorizing installation.",
            bodyUr = "صارفین اپنی ذمہ داری پر Android Package Installer کے ذریعے تھرڈ پارٹی ایپس ڈاؤن لوڈ اور انسٹال کرتے ہیں۔",
            placement = "legal",
            showInMenu = true,
            sortOrder = 2L,
            active = true,
        ),
        StorePageRecord(
            slug = "developer-agreement",
            titleEn = "Developer Agreement",
            titleUr = "ڈویلپر معاہدہ",
            summaryEn = "Distribution rights, security standards, and review policies.",
            summaryUr = "ڈسٹری بیوشن کے حقوق، سیکیورٹی معیارات اور جائزے کی پالیسی۔",
            bodyEn = "All developers must confirm ownership or legal distribution rights before submitting any application. Manipulated APKs, unauthorized clones, or misleading metadata lead to immediate suspension.",
            bodyUr = "ہر ڈویلپر کو ایپ جمع کرانے سے پہلے ملکیت یا قانونی حقوق کی تصدیق کرنا ضروری ہے۔ جعلی یا نقصان دہ ایپس فوری معطل کر دی جائیں گی۔",
            placement = "developer",
            showInMenu = true,
            sortOrder = 3L,
            active = true,
        ),
        StorePageRecord(
            slug = "copyright-dmca",
            titleEn = "Copyright & DMCA Policy",
            titleUr = "کاپی رائٹ اور DMCA پالیسی",
            summaryEn = "Report intellectual property or trademark violations.",
            summaryUr = "کاپی رائٹ یا ٹریڈ مارک کی خلاف ورزی کی رپورٹ کریں۔",
            bodyEn = "Report intellectual property violations via any app's Report action. Super Admin reviews reports and removes infringing listings with immutable audit logs.",
            bodyUr = "کسی بھی ایپ کے رپورٹ آپشن کے ذریعے کاپی رائٹ خلاف ورزی کی اطلاع دیں۔ سپر ایڈمن فوری جائزہ لے کر کارروائی کرے گا۔",
            placement = "legal",
            showInMenu = false,
            sortOrder = 4L,
            active = true,
        ),
        StorePageRecord(
            slug = "malware-security-policy",
            titleEn = "Malware & Security Policy",
            titleUr = "میلویئر اور سیکیورٹی پالیسی",
            summaryEn = "SHA-256 verification and zero-malware enforcement.",
            summaryUr = "SHA-256 تصدیق اور محفوظ ایپس کی ضمانت۔",
            bodyEn = "Every app submission records SHA-256 checksums, minimum SDK, permissions, and signing certificate details. Zero malware or deceptive behavior is permitted.",
            bodyUr = "ہر ایپ کا SHA-256 چیک سم، permissions اور signing certificate محفوظ کیا جاتا ہے۔ کسی قسم کے میلویئر کی اجازت نہیں ہے۔",
            placement = "all",
            showInMenu = false,
            sortOrder = 5L,
            active = true,
        ),
        StorePageRecord(
            slug = "content-guidelines",
            titleEn = "Content Guidelines",
            titleUr = "مواد کے رہنما اصول",
            summaryEn = "Standards for reviews, icons, descriptions, and screenshots.",
            summaryUr = "ریویوز، آئیکنز، تفصیلات اور اسکرین شاٹس کے اصول۔",
            bodyEn = "Reviews, descriptions, icons, and screenshots must remain respectful, accurate, and free of spam or abusive content.",
            bodyUr = "تمام ریویوز، تفصیلات اور تصاویر شائستہ، درست اور اسپام سے پاک ہونا لازمی ہیں۔",
            placement = "legal",
            showInMenu = false,
            sortOrder = 6L,
            active = true,
        ),
        StorePageRecord(
            slug = "data-deletion",
            titleEn = "Data Deletion Rights",
            titleUr = "ڈیٹا حذف کرنے کے حقوق",
            summaryEn = "How to remove your account and profile data anytime.",
            summaryUr = "اپنا اکاؤنٹ اور پروفائل ڈیٹا کسی بھی وقت حذف کرنے کا طریقہ۔",
            bodyEn = "You may remove your profile document at any time via Profile → Delete Account. Audit logs and safety reports remain immutable where required for platform integrity.",
            bodyUr = "آپ کسی بھی وقت پروفائل میں جا کر اپنا اکاؤنٹ اور ڈیٹا حذف کر سکتے ہیں۔",
            placement = "legal",
            showInMenu = false,
            sortOrder = 7L,
            active = true,
        ),
    )
}
