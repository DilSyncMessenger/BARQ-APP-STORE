package com.example.viewmodel

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.ApkDownloadManager
import com.example.data.MarketplaceRepository
import com.example.data.unwrapFirestoreError
import com.example.model.AppListing
import com.example.model.AppReview
import com.example.model.DownloadRecord
import com.example.model.FavoriteApp
import com.example.model.NotificationPreferences
import com.example.model.StoreBanner
import com.example.model.StoreCategory
import com.example.model.StoreNotification
import com.example.model.StorePageRecord
import com.example.model.SystemSettings
import com.example.model.UiState
import com.example.model.UserProfile
import com.example.service.BarqMessagingService
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

import android.content.Intent
import com.example.data.ApkDownloadException
import com.example.data.ApkVerifier
import com.example.data.DownloadError
import com.example.data.DownloadStatus
import com.example.data.StorageSummary
import com.example.data.VerifiedApkReport
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job

data class ActiveDownloadState(
    val appId: String,
    val appName: String = "",
    val appIconUrl: String = "",
    val versionName: String = "",
    val versionCode: Long = 1L,
    val status: DownloadStatus = DownloadStatus.WAITING,
    val progress: Float = 0f,
    val bytesRead: Long = 0L,
    val totalBytes: Long = -1L,
    val completedFilePath: String? = null,
    val sha256Verified: Boolean = false,
    val error: String? = null,
    val errorType: DownloadError? = null,
    val updatedAtMs: Long = System.currentTimeMillis(),
) {
    val isDownloading: Boolean
        get() = status == DownloadStatus.DOWNLOADING || status == DownloadStatus.WAITING
    val isPaused: Boolean
        get() = status == DownloadStatus.PAUSED
    val isFailed: Boolean
        get() = status == DownloadStatus.FAILED
    val isCancelled: Boolean
        get() = status == DownloadStatus.CANCELLED
    val isCompleted: Boolean
        get() = status == DownloadStatus.COMPLETED || status == DownloadStatus.INSTALLED
}

enum class AppSortOption {
    POPULAR, DOWNLOADED, RATED, NEWEST, UPDATED
}

class BarqViewModel(
    private val marketplaceRepo: MarketplaceRepository,
    private val apkManager: ApkDownloadManager,
    private val currentUserId: String,
    private val firebaseUser: FirebaseUser?,
    private val initialLang: String,
    val isAdmin: Boolean,
    initialRecentlyViewed: List<String> = emptyList(),
    initialNotificationPrefs: NotificationPreferences = NotificationPreferences(),
    private val onPersistRecentlyViewed: (List<String>) -> Unit = {},
    private val onPersistNotificationPrefs: (NotificationPreferences) -> Unit = {},
) : ViewModel() {

    private companion object {
        const val TAG = "BarqVM"
        const val STOP_TIMEOUT = 5000L
    }

    init {
        if (firebaseUser != null) {
            viewModelScope.launch {
                marketplaceRepo.ensureUserProfile(firebaseUser, initialLang)
            }
        }
    }

    val userProfile: StateFlow<UserProfile?> = marketplaceRepo.observeUserProfile(currentUserId)
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing user profile", root)
            emit(null)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), null)

    val publishedApps: StateFlow<UiState<List<AppListing>>> = marketplaceRepo.observePublishedApps()
        .map<List<AppListing>, UiState<List<AppListing>>> { UiState.Success(it) }
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing published apps", root)
            emit(UiState.Error(root.message ?: "Failed to load applications"))
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), UiState.Loading)

    val categories: StateFlow<UiState<List<StoreCategory>>> = marketplaceRepo.observeActiveCategories()
        .map<List<StoreCategory>, UiState<List<StoreCategory>>> { UiState.Success(it) }
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing categories", root)
            emit(UiState.Error(root.message ?: "Failed to load categories"))
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), UiState.Loading)

    val banners: StateFlow<List<StoreBanner>> = marketplaceRepo.observeActiveBanners()
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing banners", root)
            emit(emptyList())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val storePages: StateFlow<List<StorePageRecord>> = marketplaceRepo.observeActivePages()
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing store pages", root)
            emit(emptyList())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val systemSettings: StateFlow<SystemSettings> = marketplaceRepo.observeSystemSettings()
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing settings", root)
            emit(SystemSettings())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), SystemSettings())

    val favorites: StateFlow<List<FavoriteApp>> = marketplaceRepo.observeFavorites(currentUserId)
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing favorites", root)
            emit(emptyList())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val downloads: StateFlow<List<DownloadRecord>> = marketplaceRepo.observeDownloads(currentUserId)
        .catch { err ->
            val root = err.unwrapFirestoreError()
            Log.w(TAG, "Error observing downloads", root)
            emit(emptyList())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    private val _isDeveloper = MutableStateFlow(false)
    val isDeveloper: StateFlow<Boolean> = _isDeveloper.asStateFlow()

    @OptIn(ExperimentalCoroutinesApi::class)
    val notifications: StateFlow<List<StoreNotification>> =
        _isDeveloper.flatMapLatest { isDev ->
            marketplaceRepo.observeUserNotifications(currentUserId, isDeveloper = isDev)
                .catch { err ->
                    val root = err.unwrapFirestoreError()
                    Log.w(TAG, "Error observing notifications", root)
                    emit(emptyList())
                }
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val readNotificationIds: StateFlow<Set<String>> =
        marketplaceRepo.observeReadNotificationIds(currentUserId)
            .catch { err ->
                val root = err.unwrapFirestoreError()
                Log.w(TAG, "Error observing notification read state", root)
                emit(emptySet())
            }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptySet())

    val unreadNotificationCount: StateFlow<Int> =
        combine(notifications, readNotificationIds) { list, readIds ->
            list.count { it.docId !in readIds }
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), 0)

    private val _notificationPrefs = MutableStateFlow(initialNotificationPrefs.normalized())
    val notificationPrefs: StateFlow<NotificationPreferences> = _notificationPrefs.asStateFlow()

    private val _recentlyViewedIds = MutableStateFlow(initialRecentlyViewed)
    val recentlyViewedIds: StateFlow<List<String>> = _recentlyViewedIds.asStateFlow()

    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing.asStateFlow()

    private val _activeDownloads = MutableStateFlow<Map<String, ActiveDownloadState>>(emptyMap())
    val activeDownloads: StateFlow<Map<String, ActiveDownloadState>> = _activeDownloads.asStateFlow()

    private val _storageSummary = MutableStateFlow(apkManager.getStorageSummary())
    val storageSummary: StateFlow<StorageSummary> = _storageSummary.asStateFlow()

    private val _isVerifyingApk = MutableStateFlow<String?>(null)
    val isVerifyingApk: StateFlow<String?> = _isVerifyingApk.asStateFlow()

    private val _appReviews = MutableStateFlow<Map<String, List<AppReview>>>(emptyMap())
    val appReviews: StateFlow<Map<String, List<AppReview>>> = _appReviews.asStateFlow()

    private val _snackbarMessage = MutableStateFlow<String?>(null)
    val snackbarMessage: StateFlow<String?> = _snackbarMessage.asStateFlow()

    private val downloadJobs = mutableMapOf<String, Job>()
    private val lastAppSnapshot = mutableMapOf<String, AppListing>()

    private var observedReviewAppIds = mutableSetOf<String>()

    fun refreshStorageSummary() {
        _storageSummary.value = apkManager.getStorageSummary()
    }

    fun cleanupStorage(includeCompleted: Boolean = true) {
        val freed = apkManager.cleanupCachedApks(includeCompleted = includeCompleted)
        if (includeCompleted) {
            _activeDownloads.update { map ->
                map.filterValues { it.isDownloading || it.isPaused }
            }
        }
        refreshStorageSummary()
        val freedMb = freed / (1024.0 * 1024.0)
        _snackbarMessage.value = if (freed > 0L) {
            "Cleared %.1f MB of cached APK files".format(java.util.Locale.US, freedMb)
        } else {
            "No cached APK files to clean up"
        }
    }

    fun deleteLocalApk(appId: String, versionCode: Long) {
        apkManager.deleteDownloadedApk(appId, versionCode)
        _activeDownloads.update { it - appId }
        refreshStorageSummary()
        _snackbarMessage.value = "Removed downloaded APK from device"
    }

    fun hydrateRecentlyViewed(ids: List<String>) {
        if (_recentlyViewedIds.value.isEmpty() && ids.isNotEmpty()) {
            _recentlyViewedIds.value = ids.distinct().take(20)
        }
    }

    fun hydrateNotificationPrefs(prefs: NotificationPreferences) {
        val remote = userProfile.value?.notificationPrefs
        val resolved = if (remote != null) NotificationPreferences.fromFirestoreMap(remote) else prefs.normalized()
        _notificationPrefs.value = resolved
        BarqMessagingService.syncFcmTopics(resolved, _isDeveloper.value)
    }

    fun updateIsDeveloper(isDev: Boolean) {
        if (_isDeveloper.value != isDev) {
            _isDeveloper.value = isDev
            BarqMessagingService.syncFcmTopics(_notificationPrefs.value, isDev)
        }
    }

    fun updateNotificationPreferences(updated: NotificationPreferences) {
        val normalized = updated.normalized()
        _notificationPrefs.value = normalized
        onPersistNotificationPrefs(normalized)
        BarqMessagingService.syncFcmTopics(normalized, _isDeveloper.value)
        viewModelScope.launch {
            marketplaceRepo.saveNotificationPrefs(currentUserId, normalized)
                .onSuccess { _snackbarMessage.value = "Notification preferences saved" }
                .onFailure { err ->
                    _snackbarMessage.value = err.localizedMessage ?: "Saved locally; cloud sync pending"
                }
        }
    }

    fun markNotificationRead(notificationId: String) {
        if (notificationId.isBlank() || notificationId in readNotificationIds.value) return
        viewModelScope.launch {
            marketplaceRepo.markNotificationRead(currentUserId, notificationId)
        }
    }

    fun markAllNotificationsRead() {
        val unreadIds = notifications.value
            .map { it.docId }
            .filter { it.isNotBlank() && it !in readNotificationIds.value }
        if (unreadIds.isEmpty()) return
        viewModelScope.launch {
            marketplaceRepo.markAllNotificationsRead(currentUserId, unreadIds)
                .onSuccess { _snackbarMessage.value = "All notifications marked as read" }
        }
    }

    fun syncFcmToken(appVersion: String) {
        viewModelScope.launch {
            runCatching {
                val token = FirebaseMessaging.getInstance().token.await()
                marketplaceRepo.registerFcmToken(currentUserId, token, appVersion)
                BarqMessagingService.syncFcmTopics(_notificationPrefs.value, _isDeveloper.value)
            }.onFailure { err ->
                Log.d(TAG, "FCM token registration deferred: ${err.localizedMessage}")
            }
        }
    }

    fun touchLastActive() {
        viewModelScope.launch {
            marketplaceRepo.touchLastActive(currentUserId)
        }
    }

    fun refreshStore() {
        if (_isRefreshing.value) return
        viewModelScope.launch {
            _isRefreshing.value = true
            marketplaceRepo.refreshStoreFromServer()
                .onFailure { err ->
                    _snackbarMessage.value = err.localizedMessage ?: "Unable to refresh — showing cached data"
                }
            _isRefreshing.value = false
        }
    }

    fun clearSnackbar() {
        _snackbarMessage.value = null
    }

    fun showMessage(msg: String) {
        _snackbarMessage.value = msg
    }

    fun markAppViewed(appId: String) {
        val updated = (listOf(appId) + _recentlyViewedIds.value.filterNot { it == appId }).take(20)
        _recentlyViewedIds.value = updated
        onPersistRecentlyViewed(updated)
        if (observedReviewAppIds.add(appId)) {
            viewModelScope.launch {
                marketplaceRepo.observeReviewsForApp(appId)
                    .catch { err ->
                        val root = err.unwrapFirestoreError()
                        Log.w(TAG, "Error observing reviews for $appId", root)
                    }
                    .collect { list ->
                        _appReviews.update { it + (appId to list) }
                    }
            }
        }
    }

    fun toggleFavorite(app: AppListing, currentlyFavorited: Boolean) {
        viewModelScope.launch {
            marketplaceRepo.toggleFavorite(app, currentlyFavorited)
                .onSuccess { saved ->
                    _snackbarMessage.value = if (saved) "Saved ${app.appName}" else "Removed from saved apps"
                }
                .onFailure { e ->
                    _snackbarMessage.value = e.localizedMessage ?: "Failed to update favorites"
                }
        }
    }

    fun submitReview(app: AppListing, rating: Int, comment: String) {
        val displayName = userProfile.value?.displayName?.ifBlank { null }
            ?: firebaseUser?.displayName
            ?: "Barq User"
        viewModelScope.launch {
            marketplaceRepo.submitReview(app, rating, comment, displayName)
                .onSuccess { _snackbarMessage.value = "Review saved" }
                .onFailure { e -> _snackbarMessage.value = e.localizedMessage ?: "Could not save review" }
        }
    }

    fun deleteReview(reviewId: String) {
        viewModelScope.launch {
            marketplaceRepo.deleteReview(reviewId)
                .onSuccess { _snackbarMessage.value = "Review deleted" }
                .onFailure { e -> _snackbarMessage.value = e.localizedMessage ?: "Could not delete review" }
        }
    }

    fun reportApp(app: AppListing, reason: String, details: String) {
        val reporter = userProfile.value?.displayName ?: firebaseUser?.displayName ?: "Barq User"
        viewModelScope.launch {
            marketplaceRepo.submitReport("app", app.docId, app.appName, reason, details, reporter)
                .onSuccess { _snackbarMessage.value = "Report submitted for admin review" }
                .onFailure { e -> _snackbarMessage.value = e.localizedMessage ?: "Failed to submit report" }
        }
    }

    fun reportReview(review: AppReview) {
        val reporter = userProfile.value?.displayName ?: firebaseUser?.displayName ?: "Barq User"
        viewModelScope.launch {
            marketplaceRepo.reportReview(review.docId, "${review.appName} review", "Reported inappropriate review", reporter)
                .onSuccess { _snackbarMessage.value = "Review reported" }
                .onFailure { e -> _snackbarMessage.value = e.localizedMessage ?: "Could not report review" }
        }
    }

    fun startApkDownload(app: AppListing, allowResume: Boolean = true) {
        if (!ApkVerifier.isPublishedForDownload(app.approvalStatus, app.publicationStatus)) {
            _snackbarMessage.value = DownloadError.UnpublishedApp.userMessage
            return
        }
        if (!systemSettings.value.downloadsEnabled) {
            _snackbarMessage.value = DownloadError.DownloadsDisabled.userMessage
            return
        }
        if (_activeDownloads.value[app.docId]?.isDownloading == true) return

        // Cancel any lingering job before starting/retrying
        downloadJobs.remove(app.docId)?.cancel()
        lastAppSnapshot[app.docId] = app

        val existingPart = if (allowResume) apkManager.getPartialBytes(app.docId, app.versionCode) else 0L
        val initialProgress = if (app.fileSize > 0L && existingPart > 0L) {
            (existingPart.toFloat() / app.fileSize.toFloat()).coerceIn(0f, 0.99f)
        } else 0f

        _activeDownloads.update {
            it + (app.docId to ActiveDownloadState(
                appId = app.docId,
                appName = app.appName,
                appIconUrl = app.appIconUrl,
                versionName = app.versionName,
                versionCode = app.versionCode,
                status = DownloadStatus.WAITING,
                progress = initialProgress,
                bytesRead = existingPart,
                totalBytes = app.fileSize.takeIf { s -> s > 0L } ?: -1L,
            ))
        }

        val job = viewModelScope.launch {
            // 1. Authorize download & fetch temporary signed URL (or re-verify live Firestore publication)
            val authResult = marketplaceRepo.authorizeDownload(app)
            val authInfo = authResult.getOrElse { err ->
                val typed = (err as? ApkDownloadException)?.error
                    ?: DownloadError.NetworkFailure(err.localizedMessage ?: "Download authorization failed.")
                _activeDownloads.update { map ->
                    map + (app.docId to ActiveDownloadState(
                        appId = app.docId,
                        appName = app.appName,
                        appIconUrl = app.appIconUrl,
                        versionName = app.versionName,
                        versionCode = app.versionCode,
                        status = DownloadStatus.FAILED,
                        bytesRead = existingPart,
                        totalBytes = app.fileSize.takeIf { s -> s > 0L } ?: -1L,
                        error = typed.userMessage,
                        errorType = typed,
                    ))
                }
                marketplaceRepo.recordDownload(
                    app = app,
                    status = DownloadStatus.FAILED.wireValue,
                    sha256Verified = false,
                    bytesDownloaded = existingPart,
                    errorMessage = typed.userMessage,
                    incrementCounter = false,
                )
                _snackbarMessage.value = typed.userMessage
                return@launch
            }

            // 2. Transition to Downloading state
            _activeDownloads.update { map ->
                val prev = map[app.docId]
                map + (app.docId to (prev ?: ActiveDownloadState(appId = app.docId)).copy(
                    appName = app.appName,
                    appIconUrl = app.appIconUrl,
                    versionName = app.versionName,
                    versionCode = app.versionCode,
                    status = DownloadStatus.DOWNLOADING,
                    error = null,
                    errorType = null,
                    updatedAtMs = System.currentTimeMillis(),
                ))
            }
            marketplaceRepo.recordDownload(
                app = app,
                status = DownloadStatus.DOWNLOADING.wireValue,
                sha256Verified = false,
                bytesDownloaded = existingPart,
                incrementCounter = false,
            )

            // 3. Stream download with Range resume + storage check + full SHA-256 verification
            val result = try {
                apkManager.downloadAndVerifyApk(
                    appId = app.docId,
                    versionCode = app.versionCode,
                    url = authInfo.downloadUrl,
                    expectedSha256 = authInfo.apkSha256,
                    expectedFileSize = app.fileSize,
                    expiresAtEpochMs = authInfo.expiresAtEpochMs,
                    allowResume = allowResume,
                    onProgress = { read, total ->
                        val fraction = if (total > 0L) (read.toFloat() / total.toFloat()).coerceIn(0f, 1f) else 0f
                        _activeDownloads.update { map ->
                            map + (app.docId to ActiveDownloadState(
                                appId = app.docId,
                                appName = app.appName,
                                appIconUrl = app.appIconUrl,
                                versionName = app.versionName,
                                versionCode = app.versionCode,
                                status = DownloadStatus.DOWNLOADING,
                                progress = fraction,
                                bytesRead = read,
                                totalBytes = total,
                            ))
                        }
                    },
                )
            } catch (ce: CancellationException) {
                // Keep whatever state pauseDownload / cancelDownload set
                refreshStorageSummary()
                throw ce
            }

            result.onSuccess { outcome ->
                _activeDownloads.update { map ->
                    map + (app.docId to ActiveDownloadState(
                        appId = app.docId,
                        appName = app.appName,
                        appIconUrl = app.appIconUrl,
                        versionName = app.versionName,
                        versionCode = app.versionCode,
                        status = DownloadStatus.COMPLETED,
                        progress = 1f,
                        bytesRead = outcome.bytesDownloaded,
                        totalBytes = outcome.bytesDownloaded,
                        completedFilePath = outcome.file.absolutePath,
                        sha256Verified = outcome.sha256Matched,
                    ))
                }
                refreshStorageSummary()
                marketplaceRepo.confirmDownloadComplete(
                    app = app,
                    sha256Verified = outcome.sha256Matched,
                    bytesDownloaded = outcome.bytesDownloaded,
                )
                _snackbarMessage.value = if (outcome.sha256Matched) {
                    "${app.appName} downloaded & SHA-256 verified"
                } else {
                    "${app.appName} downloaded. Tap Install APK to verify & authorize."
                }
            }.onFailure { err ->
                val typed = (err as? ApkDownloadException)?.error
                    ?: DownloadError.NetworkFailure(err.localizedMessage ?: "Download failed")
                val partialBytes = apkManager.getPartialBytes(app.docId, app.versionCode)
                _activeDownloads.update { map ->
                    map + (app.docId to ActiveDownloadState(
                        appId = app.docId,
                        appName = app.appName,
                        appIconUrl = app.appIconUrl,
                        versionName = app.versionName,
                        versionCode = app.versionCode,
                        status = DownloadStatus.FAILED,
                        progress = if (app.fileSize > 0L) (partialBytes.toFloat() / app.fileSize.toFloat()).coerceIn(0f, 1f) else 0f,
                        bytesRead = partialBytes,
                        totalBytes = app.fileSize.takeIf { s -> s > 0L } ?: -1L,
                        error = typed.userMessage,
                        errorType = typed,
                    ))
                }
                refreshStorageSummary()
                marketplaceRepo.recordDownload(
                    app = app,
                    status = DownloadStatus.FAILED.wireValue,
                    sha256Verified = false,
                    bytesDownloaded = partialBytes,
                    errorMessage = typed.userMessage,
                    incrementCounter = false,
                )
                _snackbarMessage.value = typed.userMessage
            }
            downloadJobs.remove(app.docId)
        }
        downloadJobs[app.docId] = job
    }

    fun pauseDownload(appId: String) {
        val app = lastAppSnapshot[appId]
        val state = _activeDownloads.value[appId] ?: return
        if (!state.isDownloading) return

        apkManager.abortDownload(appId, state.versionCode, deletePartial = false)
        downloadJobs.remove(appId)?.cancel()
        val partialBytes = apkManager.getPartialBytes(appId, state.versionCode).coerceAtLeast(state.bytesRead)
        _activeDownloads.update { map ->
            map + (appId to state.copy(
                status = DownloadStatus.PAUSED,
                bytesRead = partialBytes,
                error = null,
                errorType = null,
                updatedAtMs = System.currentTimeMillis(),
            ))
        }
        refreshStorageSummary()
        if (app != null) {
            viewModelScope.launch {
                marketplaceRepo.recordDownload(
                    app = app,
                    status = DownloadStatus.PAUSED.wireValue,
                    sha256Verified = false,
                    bytesDownloaded = partialBytes,
                    incrementCounter = false,
                )
            }
        }
    }

    fun resumeDownload(app: AppListing) {
        startApkDownload(app, allowResume = true)
    }

    fun retryDownload(app: AppListing) {
        val lastErr = _activeDownloads.value[app.docId]?.errorType
        val allowResume = lastErr !is DownloadError.ChecksumMismatch && lastErr !is DownloadError.InvalidApk
        startApkDownload(app, allowResume = allowResume)
    }

    fun cancelDownload(appId: String) {
        val state = _activeDownloads.value[appId]
        val app = lastAppSnapshot[appId]
        val versionCode = state?.versionCode ?: app?.versionCode ?: 1L
        apkManager.abortDownload(appId, versionCode, deletePartial = true)
        downloadJobs.remove(appId)?.cancel()
        if (state != null) {
            _activeDownloads.update { map ->
                map + (appId to state.copy(
                    status = DownloadStatus.CANCELLED,
                    progress = 0f,
                    bytesRead = 0L,
                    error = DownloadError.Cancelled.userMessage,
                    errorType = DownloadError.Cancelled,
                    updatedAtMs = System.currentTimeMillis(),
                ))
            }
        }
        refreshStorageSummary()
        if (app != null) {
            viewModelScope.launch {
                marketplaceRepo.recordDownload(
                    app = app,
                    status = DownloadStatus.CANCELLED.wireValue,
                    sha256Verified = false,
                    bytesDownloaded = 0L,
                    errorMessage = "Cancelled by user",
                    incrementCounter = false,
                )
            }
        }
        _snackbarMessage.value = DownloadError.Cancelled.userMessage
    }

    fun getLocalApkFile(appId: String, versionCode: Long) = apkManager.getDownloadedApk(appId, versionCode)

    fun canRequestPackageInstalls(): Boolean = apkManager.canRequestPackageInstalls()

    fun unknownSourcesIntent(): Intent = apkManager.createUnknownSourcesIntent()

    /**
     * Runs full pre-installation verification (SHA-256, package archive parse,
     * package name match, minSdk compatibility, and signing certificate check).
     */
    fun verifyApkBeforeInstall(
        app: AppListing,
        onVerified: (VerifiedApkReport) -> Unit,
        onFailure: (String) -> Unit,
    ) {
        val file = apkManager.getDownloadedApk(app.docId, app.versionCode)
        if (file == null) {
            onFailure("APK file not found locally. Please download first.")
            return
        }
        _isVerifyingApk.value = app.docId
        viewModelScope.launch {
            val result = apkManager.verifyApkForInstall(
                apkFile = file,
                expectedPackageName = app.packageName,
                expectedSha256 = app.apkSha256,
                expectedSigningCertFingerprint = app.signingCertificateFingerprint,
            )
            _isVerifyingApk.value = null
            result.onSuccess(onVerified).onFailure { err ->
                val message = (err as? ApkDownloadException)?.error?.userMessage
                    ?: err.localizedMessage
                    ?: "APK verification failed."
                _snackbarMessage.value = message
                onFailure(message)
            }
        }
    }

    fun createInstallerIntent(app: AppListing): Result<Intent> {
        val file = apkManager.getDownloadedApk(app.docId, app.versionCode)
            ?: return Result.failure(IllegalStateException("APK file not found locally. Please download first."))
        return apkManager.createPackageInstallerIntent(file)
    }

    fun onInstallerResult(app: AppListing, installed: Boolean) {
        if (installed) {
            _activeDownloads.update { map ->
                val prev = map[app.docId]
                map + (app.docId to (prev ?: ActiveDownloadState(
                    appId = app.docId,
                    appName = app.appName,
                    appIconUrl = app.appIconUrl,
                    versionName = app.versionName,
                    versionCode = app.versionCode,
                )).copy(
                    status = DownloadStatus.INSTALLED,
                    progress = 1f,
                    sha256Verified = app.apkSha256.isNotBlank(),
                    updatedAtMs = System.currentTimeMillis(),
                ))
            }
            viewModelScope.launch {
                marketplaceRepo.recordDownload(
                    app = app,
                    status = DownloadStatus.INSTALLED.wireValue,
                    sha256Verified = app.apkSha256.isNotBlank(),
                    bytesDownloaded = apkManager.getDownloadedApk(app.docId, app.versionCode)?.length() ?: app.fileSize,
                    incrementCounter = false,
                )
            }
            _snackbarMessage.value = "${app.appName} installation completed"
        } else {
            _snackbarMessage.value = DownloadError.InstallerCancelled.userMessage
        }
    }

    fun updateProfile(displayName: String, languageCode: String) {
        viewModelScope.launch {
            marketplaceRepo.updateUserProfile(currentUserId, displayName, languageCode)
                .onSuccess { _snackbarMessage.value = "Profile updated" }
                .onFailure { e -> _snackbarMessage.value = e.localizedMessage ?: "Failed to update profile" }
        }
    }

    fun deleteUserProfile(onDeleted: () -> Unit) {
        viewModelScope.launch {
            marketplaceRepo.deleteUserProfileDoc(currentUserId)
                .onSuccess { onDeleted() }
                .onFailure { e -> _snackbarMessage.value = e.localizedMessage ?: "Failed to delete profile" }
        }
    }

    fun filterAndSortApps(
        apps: List<AppListing>,
        query: String,
        categoryId: String?,
        sort: AppSortOption,
    ): List<AppListing> {
        val q = query.trim().lowercase()
        val filtered = apps.filter { app ->
            val matchesCategory = categoryId.isNullOrBlank() || categoryId == "all_apps" || app.categoryId == categoryId
            val matchesQuery = q.isEmpty() ||
                app.appName.lowercase().contains(q) ||
                app.developerName.lowercase().contains(q) ||
                app.categoryName.lowercase().contains(q) ||
                app.packageName.lowercase().contains(q) ||
                app.shortDescription.lowercase().contains(q) ||
                app.fullDescription.lowercase().contains(q)
            matchesCategory && matchesQuery
        }
        return when (sort) {
            AppSortOption.POPULAR -> filtered.sortedByDescending { (it.trending.compareTo(false) * 1000) + it.totalDownloads }
            AppSortOption.DOWNLOADED -> filtered.sortedByDescending { it.totalDownloads }
            AppSortOption.RATED -> filtered.sortedByDescending { it.averageRating }
            AppSortOption.NEWEST -> filtered.sortedByDescending { it.createdAt?.seconds ?: 0L }
            AppSortOption.UPDATED -> filtered.sortedByDescending { it.updatedAt?.seconds ?: 0L }
        }
    }
}
