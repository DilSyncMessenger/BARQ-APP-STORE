package com.example.viewmodel

import android.net.Uri
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.ApkDownloadManager
import com.example.data.AppSubmissionInput
import com.example.data.CloudinaryUploader
import com.example.data.DeveloperRepository
import com.example.data.InspectedApkInfo
import com.example.data.unwrapFirestoreError
import com.example.model.AppListing
import com.example.model.AppVersionRecord
import com.example.model.ApprovalHistoryRecord
import com.example.model.DeveloperProfile
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class DeveloperViewModel(
    private val developerRepo: DeveloperRepository,
    private val apkManager: ApkDownloadManager,
    private val cloudinaryUploader: CloudinaryUploader,
    private val currentUserId: String,
    val isAdmin: Boolean,
) : ViewModel() {

    private companion object {
        const val TAG = "DevVM"
        const val STOP_TIMEOUT = 5000L
    }

    val developerProfile: StateFlow<DeveloperProfile?> =
        developerRepo.observeDeveloperProfile(currentUserId)
            .catch { err ->
                val root = err.unwrapFirestoreError()
                Log.w(TAG, "Error observing developer profile", root)
                emit(null)
            }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), null)

    val myApps: StateFlow<List<AppListing>> =
        developerRepo.observeDeveloperApps(currentUserId)
            .catch { err ->
                val root = err.unwrapFirestoreError()
                Log.w(TAG, "Error observing developer apps", root)
                emit(emptyList())
            }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val approvalHistory: StateFlow<List<ApprovalHistoryRecord>> =
        developerRepo.observeDeveloperApprovalHistory(currentUserId)
            .catch { err ->
                val root = err.unwrapFirestoreError()
                Log.w(TAG, "Error observing approval history", root)
                emit(emptyList())
            }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    val versions: StateFlow<List<AppVersionRecord>> =
        developerRepo.observeDeveloperVersions(currentUserId)
            .catch { err ->
                val root = err.unwrapFirestoreError()
                Log.w(TAG, "Error observing versions", root)
                emit(emptyList())
            }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT), emptyList())

    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()

    fun clearMessage() {
        _message.value = null
    }

    fun registerDeveloper(
        fullName: String,
        developerName: String,
        email: String,
        mobileNumber: String,
        country: String,
        description: String,
        website: String,
        paymentCode: String = "",
    ) {
        viewModelScope.launch {
            _busy.value = true
            developerRepo.registerDeveloper(
                fullName, developerName, email, mobileNumber, country, description, website, paymentCode
            ).onSuccess { autoApproved ->
                _message.value = when {
                    autoApproved -> "Payment code verified — your developer studio is approved!"
                    paymentCode.isNotBlank() -> "Registration & payment code submitted! Payment verified."
                    else -> "Developer application submitted. Pending Super Admin approval."
                }
            }.onFailure { e ->
                _message.value = e.localizedMessage ?: "Failed to register developer account."
            }
            _busy.value = false
        }
    }

    fun redeemPaymentCode(rawCode: String) {
        viewModelScope.launch {
            _busy.value = true
            developerRepo.redeemPaymentCode(rawCode)
                .onSuccess { (codeUsed, autoApproved) ->
                    _message.value = if (autoApproved) {
                        "Code $codeUsed verified — your studio is now approved!"
                    } else {
                        "Payment code $codeUsed verified successfully!"
                    }
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "Could not verify payment code."
                }
            _busy.value = false
        }
    }

    fun submitPaymentProof(
        method: String,
        reference: String,
        proofUrl: String,
        amount: Double,
        currency: String,
    ) {
        viewModelScope.launch {
            _busy.value = true
            developerRepo.submitPaymentProof(method, reference, proofUrl, amount, currency)
                .onSuccess {
                    _message.value = "Payment proof submitted for Super Admin verification."
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "Failed to submit payment proof."
                }
            _busy.value = false
        }
    }

    fun inspectSelectedApk(uri: Uri, onInspected: (InspectedApkInfo) -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            apkManager.inspectLocalApk(uri)
                .onSuccess { info ->
                    onInspected(info)
                    _message.value = "APK inspected: ${info.packageName.ifBlank { "OK" }} • SHA-256 generated"
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "Failed to inspect APK file"
                }
            _busy.value = false
        }
    }

    fun uploadImage(uri: Uri, folder: String, onUploaded: (String) -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            cloudinaryUploader.uploadImage(uri, folder)
                .onSuccess { secureUrl ->
                    onUploaded(secureUrl)
                    _message.value = "Image uploaded to Cloudinary"
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "Cloudinary image upload failed"
                }
            _busy.value = false
        }
    }

    fun uploadImages(uris: List<Uri>, folder: String, onEachUploaded: (String) -> Unit) {
        if (uris.isEmpty()) return
        viewModelScope.launch {
            _busy.value = true
            var uploadedCount = 0
            var lastError: String? = null
            for (uri in uris) {
                cloudinaryUploader.uploadImage(uri, folder)
                    .onSuccess { secureUrl ->
                        onEachUploaded(secureUrl)
                        uploadedCount++
                    }
                    .onFailure { e ->
                        lastError = e.localizedMessage ?: "Image upload failed"
                    }
            }
            _message.value = when {
                uploadedCount > 0 && lastError == null -> "$uploadedCount image(s) uploaded to Cloudinary"
                uploadedCount > 0 -> "$uploadedCount uploaded; $lastError"
                else -> lastError ?: "Cloudinary image upload failed"
            }
            _busy.value = false
        }
    }

    fun submitApp(input: AppSubmissionInput, autoPublishAsAdmin: Boolean, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            developerRepo.submitApp(input, asAdminAutoPublish = autoPublishAsAdmin && isAdmin)
                .onSuccess {
                    _message.value = if (autoPublishAsAdmin && isAdmin) {
                        "Application published directly to Barq App Store."
                    } else {
                        "Application submitted and queued for Super Admin security review."
                    }
                    onSuccess()
                }
                .onFailure { e ->
                    _message.value = e.localizedMessage ?: "App submission failed"
                }
            _busy.value = false
        }
    }

    fun sendSupportRequest(subject: String, body: String) {
        viewModelScope.launch {
            _busy.value = true
            developerRepo.submitSupportRequest(subject, body)
                .onSuccess { _message.value = "Support request sent to Super Admin." }
                .onFailure { e -> _message.value = e.localizedMessage ?: "Failed to send request." }
            _busy.value = false
        }
    }
}
