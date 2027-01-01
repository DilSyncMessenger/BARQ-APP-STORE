package com.example.viewmodel

import android.net.Uri
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.AdminRepository
import com.example.data.CloudinaryUploader
import com.example.data.unwrapFirestoreError
import com.example.model.AppListing
import com.example.model.AppReport
import com.example.model.AppReview
import com.example.model.AuditLogRecord
import com.example.model.DeveloperProfile
import com.example.model.PaymentCodeRecord
import com.example.model.StoreBanner
import com.example.model.StoreCategory
import com.example.model.StorePageRecord
import com.example.model.SystemSettings
import com.example.model.UserProfile
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class AdminViewModel(
    private val adminRepo: AdminRepository,
    private val cloudinaryUploader: CloudinaryUploader? = null,
) : ViewModel() {

    private companion object {
        const val TAG = "AdminVM"
        const val STOP_TIMEOUT = 5000L
    }

    val allApps: StateFlow<List<AppListing>> = adminRepo.observeAllApps()
        .catch { err -> Log.w(TAG, "Admin apps error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allDevelopers: StateFlow<List<DeveloperProfile>> = adminRepo.observeAllDevelopers()
        .catch { err -> Log.w(TAG, "Admin devs error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allUsers: StateFlow<List<UserProfile>> = adminRepo.observeAllUsers()
        .catch { err -> Log.w(TAG, "Admin users error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allCategories: StateFlow<List<StoreCategory>> = adminRepo.observeAllCategories()
        .catch { err -> Log.w(TAG, "Admin categories error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allBanners: StateFlow<List<StoreBanner>> = adminRepo.observeAllBanners()
        .catch { err -> Log.w(TAG, "Admin banners error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allPages: StateFlow<List<StorePageRecord>> = adminRepo.observeAllPages()
        .catch { err -> Log.w(TAG, "Admin pages error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allReviews: StateFlow<List<AppReview>> = adminRepo.observeAllReviews()
        .catch { err -> Log.w(TAG, "Admin reviews error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allReports: StateFlow<List<AppReport>> = adminRepo.observeAllReports()
        .catch { err -> Log.w(TAG, "Admin reports error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val auditLogs: StateFlow<List<AuditLogRecord>> = adminRepo.observeAuditLogs()
        .catch { err -> Log.w(TAG, "Admin audit logs error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val paymentCodes: StateFlow<List<PaymentCodeRecord>> = adminRepo.observePaymentCodes()
        .catch { err -> Log.w(TAG, "Admin payment codes error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()

    fun clearMessage() {
        _message.value = null
    }

    fun initializeCatalog() = runOp("Default 15 categories, 3 banners & settings initialized.") {
        adminRepo.initializeStoreCatalog()
    }

    fun approveAndPublishApp(app: AppListing) = runOp("${app.appName} published.") {
        adminRepo.updateAppStatus(app, "published", "published", "Approved and published by Super Admin")
    }

    fun rejectApp(app: AppListing, reason: String) = runOp("${app.appName} rejected.") {
        adminRepo.updateAppStatus(app, "rejected", "unpublished", reason.ifBlank { "Did not pass security review." })
    }

    fun suspendApp(app: AppListing, reason: String) = runOp("${app.appName} suspended.") {
        adminRepo.updateAppStatus(app, "suspended", "suspended", reason.ifBlank { "Suspended by Super Admin." })
    }

    fun unpublishApp(app: AppListing) = runOp("${app.appName} unpublished.") {
        adminRepo.updateAppStatus(app, "approved", "unpublished", "Unpublished by Super Admin")
    }

    fun updateAppFlags(app: AppListing, featured: Boolean, trending: Boolean, recommended: Boolean) =
        runOp("Updated curation flags for ${app.appName}.") {
            adminRepo.updateAppFlags(app, featured, trending, recommended)
        }

    fun deleteApp(app: AppListing) = runOp("${app.appName} deleted.") {
        adminRepo.deleteApp(app)
    }

    fun setDeveloperStatus(dev: DeveloperProfile, status: String, reason: String = "") =
        runOp("${dev.developerName} marked $status.") {
            adminRepo.updateDeveloperStatus(dev, status, reason)
        }

    fun verifyDeveloperPayment(dev: DeveloperProfile, approveToo: Boolean) =
        runOp(
            if (approveToo) "Payment verified & ${dev.developerName} approved."
            else "Payment verified for ${dev.developerName}."
        ) {
            adminRepo.verifyDeveloperPayment(dev, approveToo)
        }

    fun rejectDeveloperPayment(dev: DeveloperProfile, reason: String) =
        runOp("Payment proof rejected for ${dev.developerName}.") {
            adminRepo.rejectDeveloperPayment(dev, reason)
        }

    fun updateDeveloperQuota(dev: DeveloperProfile, feeExempt: Boolean, freeAppLimitOverride: Long) =
        runOp("Updated quota settings for ${dev.developerName}.") {
            adminRepo.updateDeveloperQuota(dev, feeExempt, freeAppLimitOverride)
        }

    fun generateCodePreview(): String = adminRepo.generatePaymentCode()

    fun createPaymentCode(
        customCode: String,
        label: String,
        amount: Double,
        currency: String,
        feeExempt: Boolean,
        freeAppLimit: Long,
        autoApproveDeveloper: Boolean,
        assignedEmail: String,
        expiresInDays: Int,
        onCreated: (String) -> Unit,
    ) {
        viewModelScope.launch {
            _busy.value = true
            adminRepo.createPaymentCode(
                customCode, label, amount, currency, feeExempt, freeAppLimit, autoApproveDeveloper, assignedEmail, expiresInDays
            ).onSuccess { code ->
                _message.value = "Payment code $code created and copied!"
                onCreated(code)
            }.onFailure { e ->
                _message.value = e.localizedMessage ?: "Failed to create payment code."
            }
            _busy.value = false
        }
    }

    fun revokePaymentCode(code: String) = runOp("Revoked code $code.") {
        adminRepo.setPaymentCodeStatus(code, "revoked")
    }

    fun reactivatePaymentCode(code: String) = runOp("Reactivated code $code.") {
        adminRepo.setPaymentCodeStatus(code, "active")
    }

    fun deletePaymentCode(code: String) = runOp("Deleted code $code.") {
        adminRepo.deletePaymentCode(code)
    }

    fun uploadBrandingLogo(uri: Uri, onUploaded: (String) -> Unit) {
        val uploader = cloudinaryUploader ?: run {
            _message.value = "Image uploader is not available."
            return
        }
        viewModelScope.launch {
            _busy.value = true
            uploader.uploadImage(uri, "branding")
                .onSuccess { secureUrl ->
                    onUploaded(secureUrl)
                    _message.value = "Store logo uploaded to Cloudinary."
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "Logo upload failed."
                }
            _busy.value = false
        }
    }

    fun uploadCatalogImage(uri: Uri, folder: String, label: String = "Image", onUploaded: (String) -> Unit) {
        val uploader = cloudinaryUploader ?: run {
            _message.value = "Image uploader is not available."
            return
        }
        viewModelScope.launch {
            _busy.value = true
            uploader.uploadImage(uri, folder)
                .onSuccess { secureUrl ->
                    onUploaded(secureUrl)
                    _message.value = "$label uploaded to Cloudinary."
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "$label upload failed."
                }
            _busy.value = false
        }
    }

    fun setUserStatus(user: UserProfile, status: String) =
        runOp("${user.displayName} marked $status.") {
            adminRepo.updateUserStatus(user, status)
        }

    fun saveCategory(
        id: String?,
        nameEn: String,
        nameUr: String,
        iconKey: String,
        sortOrder: Long,
        active: Boolean,
        bannerUrl: String = "",
    ) = runOp("Category saved.") {
        adminRepo.saveCategory(id, nameEn, nameUr, iconKey, sortOrder, active, bannerUrl)
    }

    fun deleteCategory(id: String) = runOp("Category deleted.") {
        adminRepo.deleteCategory(id)
    }

    fun saveBanner(
        id: String?,
        titleEn: String,
        titleUr: String,
        subtitleEn: String,
        subtitleUr: String,
        artworkKey: String,
        destinationType: String,
        destinationId: String,
        active: Boolean,
        imageUrl: String = "",
    ) = runOp("Banner saved.") {
        adminRepo.saveBanner(id, titleEn, titleUr, subtitleEn, subtitleUr, artworkKey, destinationType, destinationId, active, imageUrl)
    }

    fun deleteBanner(id: String) = runOp("Banner deleted.") {
        adminRepo.deleteBanner(id)
    }

    fun saveStorePage(
        pageId: String?,
        slug: String,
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
    ) = runOp("Page saved.") {
        adminRepo.saveStorePage(
            pageId, slug, titleEn, titleUr, summaryEn, summaryUr, bodyEn, bodyUr,
            coverImageUrl, externalUrl, placement, showInMenu, sortOrder, active,
        )
    }

    fun deleteStorePage(slug: String) = runOp("Page deleted.") {
        adminRepo.deleteStorePage(slug)
    }

    fun saveStorePageFromLegal(
        pageId: String?,
        slug: String,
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
    ) = runOp("Page saved.") {
        if (allPages.value.isEmpty()) {
            adminRepo.seedDefaultPages(excludeSlug = slug).getOrElse { return@runOp Result.failure(it) }
        }
        adminRepo.saveStorePage(
            pageId, slug, titleEn, titleUr, summaryEn, summaryUr, bodyEn, bodyUr,
            coverImageUrl, externalUrl, placement, showInMenu, sortOrder, active,
        )
    }

    fun deleteStorePageFromLegal(slug: String) = runOp("Page deleted.") {
        if (allPages.value.isEmpty()) {
            adminRepo.seedDefaultPages(excludeSlug = slug).map { Unit }
        } else {
            adminRepo.deleteStorePage(slug)
        }
    }

    fun seedDefaultPages() {
        viewModelScope.launch {
            _busy.value = true
            adminRepo.seedDefaultPages()
                .onSuccess { count ->
                    _message.value = if (count > 0) "Added $count default pages." else "All default pages already exist."
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "Failed to load default pages."
                }
            _busy.value = false
        }
    }

    fun moderateReview(reviewId: String, status: String) = runOp("Review updated to $status.") {
        adminRepo.moderateReview(reviewId, status)
    }

    fun resolveReport(reportId: String, status: String, note: String) = runOp("Report marked $status.") {
        adminRepo.resolveReport(reportId, status, note)
    }

    fun sendNotification(recipientId: String, type: String, title: String, body: String) =
        runOp("Notification dispatched.") {
            adminRepo.sendNotification(recipientId, type, title, body)
        }

    fun saveSettings(settings: SystemSettings) = runOp("Store settings saved.") {
        adminRepo.saveSystemSettings(settings)
    }

    private fun runOp(successMsg: String, block: suspend () -> Result<Unit>) {
        viewModelScope.launch {
            _busy.value = true
            block()
                .onSuccess { _message.value = successMsg }
                .onFailure { e -> _message.value = e.localizedMessage ?: "Action failed" }
            _busy.value = false
        }
    }
}
