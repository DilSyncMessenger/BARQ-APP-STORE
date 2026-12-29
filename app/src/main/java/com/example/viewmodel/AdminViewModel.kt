package com.example.viewmodel

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.AdminRepository
import com.example.data.unwrapFirestoreError
import com.example.model.AppListing
import com.example.model.AppReport
import com.example.model.AppReview
import com.example.model.AuditLogRecord
import com.example.model.DeveloperProfile
import com.example.model.StoreBanner
import com.example.model.StoreCategory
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

    val allReviews: StateFlow<List<AppReview>> = adminRepo.observeAllReviews()
        .catch { err -> Log.w(TAG, "Admin reviews error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val allReports: StateFlow<List<AppReport>> = adminRepo.observeAllReports()
        .catch { err -> Log.w(TAG, "Admin reports error", err.unwrapFirestoreError()); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val auditLogs: StateFlow<List<AuditLogRecord>> = adminRepo.observeAuditLogs()
        .catch { err -> Log.w(TAG, "Admin audit logs error", err.unwrapFirestoreError()); emit(emptyList()) }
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

    fun setUserStatus(user: UserProfile, status: String) =
        runOp("${user.displayName} marked $status.") {
            adminRepo.updateUserStatus(user, status)
        }

    fun saveCategory(id: String?, nameEn: String, nameUr: String, iconKey: String, sortOrder: Long, active: Boolean) =
        runOp("Category saved.") {
            adminRepo.saveCategory(id, nameEn, nameUr, iconKey, sortOrder, active)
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
    ) = runOp("Banner saved.") {
        adminRepo.saveBanner(id, titleEn, titleUr, subtitleEn, subtitleUr, artworkKey, destinationType, destinationId, active)
    }

    fun deleteBanner(id: String) = runOp("Banner deleted.") {
        adminRepo.deleteBanner(id)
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
