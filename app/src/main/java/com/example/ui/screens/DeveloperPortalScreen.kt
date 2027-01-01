package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.FileOpen
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.example.data.AppSubmissionInput
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.StoreCategory
import com.example.model.SystemSettings
import com.example.ui.components.AppIconAvatar
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.MetricBarChart
import com.example.ui.components.StatusPill
import com.example.ui.components.formatCount
import com.example.ui.components.formatFileSize
import com.example.viewmodel.DeveloperViewModel
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DeveloperPortalScreen(
    viewModel: DeveloperViewModel,
    categories: List<StoreCategory>,
    settings: SystemSettings = SystemSettings(),
    userEmail: String,
    userName: String,
    onBack: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current
    val devProfile by viewModel.developerProfile.collectAsStateWithLifecycle()
    val myApps by viewModel.myApps.collectAsStateWithLifecycle()
    val approvalHistory by viewModel.approvalHistory.collectAsStateWithLifecycle()
    val versions by viewModel.versions.collectAsStateWithLifecycle()
    val busy by viewModel.busy.collectAsStateWithLifecycle()
    val message by viewModel.message.collectAsStateWithLifecycle()

    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(message) {
        if (!message.isNullOrBlank()) {
            snackbarHostState.showSnackbar(message!!)
            viewModel.clearMessage()
        }
    }

    BackHandler(onBack = onBack)

    var showSubmitDialog by remember { mutableStateOf(false) }
    var editingApp by remember { mutableStateOf<AppListing?>(null) }
    var showSupportDialog by remember { mutableStateOf(false) }
    var selectedTab by remember { mutableIntStateOf(0) }

    val canSubmitApps = devProfile?.status == "approved" || viewModel.isAdmin
    val feeEnabled = settings.developerFeeEnabled
    val overrideLimit = devProfile?.freeAppLimitOverride ?: -1L
    val effectiveFreeLimit = when {
        overrideLimit >= 0L -> overrideLimit
        settings.freeAppModeEnabled -> settings.defaultFreeAppLimit
        else -> 0L
    }
    val isPaidOrExempt = viewModel.isAdmin ||
        !feeEnabled ||
        (devProfile?.feeExempt == true) ||
        (devProfile?.paymentStatus == "verified")
    val canCreateNewApp = isPaidOrExempt || myApps.size.toLong() < effectiveFreeLimit

    val startNewAppOrGate: () -> Unit = {
        if (canCreateNewApp) {
            editingApp = null
            showSubmitDialog = true
        } else {
            selectedTab = 0
            scope.launch {
                snackbarHostState.showSnackbar(
                    "Free quota used (${myApps.size}/$effectiveFreeLimit). Pay ${settings.developerFeeCurrency} ${settings.developerFeeAmount.toLong()} and submit proof on Dashboard."
                )
            }
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = { Text(strings.developerPortal) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    if (canSubmitApps) {
                        IconButton(onClick = { showSupportDialog = true }) {
                            Icon(Icons.Rounded.SupportAgent, contentDescription = "Contact Admin")
                        }
                    }
                },
            )
        },
        floatingActionButton = {
            if (canSubmitApps) {
                FloatingActionButton(
                    onClick = startNewAppOrGate,
                    modifier = Modifier.testTag("dev_submit_app_fab"),
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = strings.submitNewApp)
                }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            if (busy) LinearProgressIndicator(modifier = Modifier.fillMaxWidth())

            if (!canSubmitApps) {
                // Developer Registration or Pending/Rejected Status
                DeveloperRegistrationView(
                    existingStatus = devProfile?.status,
                    existingReason = devProfile?.rejectionReason ?: "",
                    defaultFullName = devProfile?.fullName?.ifBlank { userName } ?: userName,
                    defaultDevName = devProfile?.developerName ?: "",
                    defaultEmail = devProfile?.email?.ifBlank { userEmail } ?: userEmail,
                    defaultMobile = devProfile?.mobileNumber ?: "",
                    defaultCountry = devProfile?.country ?: "",
                    defaultDesc = devProfile?.description ?: "",
                    defaultWebsite = devProfile?.website ?: "",
                    paymentCodeUsed = devProfile?.paymentCodeUsed ?: "",
                    paymentStatus = devProfile?.paymentStatus ?: "",
                    settings = settings,
                    busy = busy,
                    onSubmit = { full, dev, email, mobile, country, desc, web, code ->
                        viewModel.registerDeveloper(full, dev, email, mobile, country, desc, web, code)
                    },
                )
            } else {
                val tabs = listOf("Dashboard", "My Apps", "Versions", "History")
                PrimaryTabRow(selectedTabIndex = selectedTab) {
                    tabs.forEachIndexed { idx, title ->
                        Tab(
                            selected = selectedTab == idx,
                            onClick = { selectedTab = idx },
                            text = { Text(title) },
                        )
                    }
                }
                val publishedCount = myApps.count { it.approvalStatus == "published" }
                val pendingCount = myApps.count { it.approvalStatus in listOf("pending", "scanning", "security_review") }
                val rejectedCount = myApps.count { it.approvalStatus == "rejected" }
                val totalDownloads = myApps.sumOf { it.totalDownloads }
                val totalReviews = myApps.sumOf { it.reviewCount }

                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    when (selectedTab) {
                        0 -> {
                            item {
                                Text(
                                    text = devProfile?.developerName?.ifBlank { "Super Admin Studio" } ?: "Super Admin Studio",
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                            item {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                    DevStatCard("Total", "${myApps.size}", Modifier.weight(1f))
                                    DevStatCard("Published", "$publishedCount", Modifier.weight(1f))
                                    DevStatCard("Pending", "$pendingCount", Modifier.weight(1f))
                                }
                            }
                            item {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                    DevStatCard("Rejected", "$rejectedCount", Modifier.weight(1f))
                                    DevStatCard("Downloads", formatCount(totalDownloads), Modifier.weight(1f))
                                    DevStatCard("Reviews", formatCount(totalReviews), Modifier.weight(1f))
                                }
                            }
                            item {
                                Card(
                                    shape = RoundedCornerShape(20.dp),
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                ) {
                                    Column(modifier = Modifier.padding(16.dp)) {
                                        Text("App Status Breakdown", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                        Spacer(Modifier.height(12.dp))
                                        MetricBarChart(
                                            items = listOf(
                                                "Live" to publishedCount.toLong(),
                                                "Pending" to pendingCount.toLong(),
                                                "Rejected" to rejectedCount.toLong(),
                                                "Total" to myApps.size.toLong(),
                                            )
                                        )
                                    }
                                }
                            }
                            item {
                                if (devProfile != null) {
                                    DeveloperPaymentQuotaCard(
                                        devProfile = devProfile!!,
                                        settings = settings,
                                        appsCount = myApps.size,
                                        effectiveFreeLimit = effectiveFreeLimit,
                                        isPaidOrExempt = isPaidOrExempt,
                                        busy = busy,
                                        onUploadReceipt = { uri, cb ->
                                            viewModel.uploadImage(uri, "payments", cb)
                                        },
                                        onOpenUrl = { url ->
                                            if (url.startsWith("https://")) uriHandler.openUri(url)
                                        },
                                        onSubmitProof = { method, ref, proofUrl ->
                                            viewModel.submitPaymentProof(
                                                method = method,
                                                reference = ref,
                                                proofUrl = proofUrl,
                                                amount = settings.developerFeeAmount,
                                                currency = settings.developerFeeCurrency,
                                            )
                                        },
                                        onRedeemCode = { code ->
                                            viewModel.redeemPaymentCode(code)
                                        },
                                    )
                                }
                            }
                            item {
                                Button(
                                    onClick = startNewAppOrGate,
                                    modifier = Modifier.fillMaxWidth().height(50.dp),
                                ) {
                                    Icon(Icons.Rounded.Add, contentDescription = null)
                                    Spacer(Modifier.width(8.dp))
                                    Text(strings.submitNewApp)
                                }
                            }
                        }
                        1 -> {
                            if (myApps.isEmpty()) {
                                item {
                                    EmptyStateCard(
                                        icon = Icons.Rounded.Apps,
                                        title = "No applications submitted yet",
                                        subtitle = "Tap Submit New Application to upload metadata and inspect an APK file.",
                                        actionLabel = strings.submitNewApp,
                                        onAction = startNewAppOrGate,
                                    )
                                }
                            } else {
                                items(myApps, key = { it.docId }) { app ->
                                    Surface(
                                        shape = RoundedCornerShape(18.dp),
                                        color = MaterialTheme.colorScheme.surface,
                                        tonalElevation = 1.dp,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Column(modifier = Modifier.padding(14.dp)) {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                AppIconAvatar(app.appName, app.appIconUrl, size = 50.dp)
                                                Spacer(Modifier.width(12.dp))
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(app.appName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                                    Text(
                                                        text = "${app.packageName} • v${app.versionName} (${app.versionCode})",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    )
                                                    Spacer(Modifier.height(4.dp))
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        StatusPill(app.approvalStatus)
                                                        Text(
                                                            text = "${formatCount(app.totalDownloads)} DL",
                                                            style = MaterialTheme.typography.labelSmall,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                            modifier = Modifier.align(Alignment.CenterVertically),
                                                        )
                                                    }
                                                }
                                                TextButton(onClick = {
                                                    editingApp = app
                                                    showSubmitDialog = true
                                                }) { Text("Update") }
                                            }
                                            if (app.rejectionReason.isNotBlank()) {
                                                Spacer(Modifier.height(8.dp))
                                                Text(
                                                    text = "Note: ${app.rejectionReason}",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.error,
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        2 -> {
                            if (versions.isEmpty()) {
                                item { EmptyStateCard(title = "No version records yet", subtitle = "Submitted APK versions will be tracked here.") }
                            } else {
                                items(versions, key = { it.docId }) { v ->
                                    Surface(
                                        shape = RoundedCornerShape(16.dp),
                                        color = MaterialTheme.colorScheme.surface,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            modifier = Modifier.padding(14.dp),
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text("${v.packageName} v${v.versionName} (${v.versionCode})", style = MaterialTheme.typography.titleSmall)
                                                Text("API ${v.minimumSdk}+ • ${formatFileSize(v.fileSize)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                if (v.apkSha256.isNotBlank()) {
                                                    Text("SHA-256: ${v.apkSha256.take(18)}…", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                                }
                                            }
                                            StatusPill(v.approvalStatus)
                                        }
                                    }
                                }
                            }
                        }
                        3 -> {
                            if (approvalHistory.isEmpty()) {
                                item { EmptyStateCard(title = "No approval history yet", subtitle = "Admin review transitions for your apps appear here.") }
                            } else {
                                items(approvalHistory, key = { it.docId }) { h ->
                                    Surface(
                                        shape = RoundedCornerShape(16.dp),
                                        color = MaterialTheme.colorScheme.surface,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Column(modifier = Modifier.padding(14.dp)) {
                                            Text(h.appName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                            Text("${h.previousStatus} → ${h.newStatus}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                                            if (h.reason.isNotBlank()) {
                                                Text(h.reason, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.height(72.dp)) }
                }
            }
        }
    }

    if (showSubmitDialog) {
        SubmitAppDialog(
            existing = editingApp,
            categories = categories.filterNot { it.docId == "all_apps" }.ifEmpty { categories },
            defaultDeveloperName = devProfile?.developerName?.ifBlank { userName } ?: userName,
            defaultEmail = userEmail,
            isAdmin = viewModel.isAdmin,
            busy = busy,
            onInspectApk = { uri, cb -> viewModel.inspectSelectedApk(uri, cb) },
            onUploadImage = { uri, folder, cb -> viewModel.uploadImage(uri, folder, cb) },
            onUploadImages = { uris, folder, cb -> viewModel.uploadImages(uris, folder, cb) },
            onDismiss = { showSubmitDialog = false },
            onSubmit = { input, autoPublish ->
                viewModel.submitApp(input, autoPublishAsAdmin = autoPublish) {
                    showSubmitDialog = false
                }
            },
        )
    }

    if (showSupportDialog) {
        var subject by remember { mutableStateOf("") }
        var body by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showSupportDialog = false },
            title = { Text("Developer Support Request") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = subject, onValueChange = { subject = it }, label = { Text("Subject") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Message to Super Admin") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(
                    enabled = subject.trim().length >= 3 && body.trim().length >= 5,
                    onClick = {
                        showSupportDialog = false
                        viewModel.sendSupportRequest(subject, body)
                    },
                ) { Text(strings.submit) }
            },
            dismissButton = { TextButton(onClick = { showSupportDialog = false }) { Text(strings.cancel) } },
        )
    }
}

@Composable
private fun DevStatCard(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 1.dp,
        modifier = modifier,
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun DeveloperRegistrationView(
    existingStatus: String?,
    existingReason: String,
    defaultFullName: String,
    defaultDevName: String,
    defaultEmail: String,
    defaultMobile: String,
    defaultCountry: String,
    defaultDesc: String,
    defaultWebsite: String,
    paymentCodeUsed: String = "",
    paymentStatus: String = "",
    settings: SystemSettings,
    busy: Boolean,
    onSubmit: (String, String, String, String, String, String, String, String) -> Unit,
) {
    var fullName by remember(defaultFullName) { mutableStateOf(defaultFullName) }
    var devName by remember(defaultDevName) { mutableStateOf(defaultDevName) }
    var email by remember(defaultEmail) { mutableStateOf(defaultEmail) }
    var mobile by remember(defaultMobile) { mutableStateOf(defaultMobile) }
    var country by remember(defaultCountry) { mutableStateOf(defaultCountry) }
    var description by remember(defaultDesc) { mutableStateOf(defaultDesc) }
    var website by remember(defaultWebsite) { mutableStateOf(defaultWebsite) }
    var paymentCode by remember { mutableStateOf("") }

    Column(
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
    ) {
        if (existingStatus != null) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f)),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Account Status:", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.width(8.dp))
                        StatusPill(existingStatus)
                    }
                    Text(
                        text = when (existingStatus) {
                            "pending" -> "Your developer registration is awaiting review by Super Admin."
                            "rejected" -> existingReason.ifBlank { "Your registration was rejected. Update details and wait for re-review." }
                            "suspended" -> existingReason.ifBlank { "Your developer account is currently suspended." }
                            else -> ""
                        },
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }
        if (settings.developerFeeEnabled && settings.developerFeeAmount > 0.0) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.6f)),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Developer Fee: ${settings.developerFeeCurrency} ${settings.developerFeeAmount.toLong()}",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    if (settings.freeAppModeEnabled && settings.defaultFreeAppLimit > 0L) {
                        Text(
                            text = "Free Quota: Publish up to ${settings.defaultFreeAppLimit} free app(s) before payment is required.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                    if (settings.developerFeeAccountTitle.isNotBlank() || settings.developerFeeAccountNumber.isNotBlank()) {
                        Text(
                            text = "${settings.developerFeeAccountTitle} • ${settings.developerFeeAccountNumber}",
                            style = MaterialTheme.typography.labelSmall,
                        )
                    }
                    if (settings.developerFeeInstructions.isNotBlank()) {
                        Text(text = settings.developerFeeInstructions, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        Text("Developer Registration", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        OutlinedTextField(value = fullName, onValueChange = { fullName = it }, label = { Text("Full Name *") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = devName, onValueChange = { devName = it }, label = { Text("Developer / Studio Name *") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email Address *") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile Number") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = country, onValueChange = { country = it }, label = { Text("Country *") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Developer Description *") }, minLines = 3, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = website, onValueChange = { website = it }, label = { Text("Website (Optional)") }, modifier = Modifier.fillMaxWidth())
        if (paymentCodeUsed.isNotBlank() && paymentStatus == "verified") {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(12.dp),
                ) {
                    Icon(Icons.Rounded.Key, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                    Text(
                        text = "Verified via payment code: $paymentCodeUsed",
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        } else {
            OutlinedTextField(
                value = paymentCode,
                onValueChange = { paymentCode = it.uppercase().filter { ch -> ch.isLetterOrDigit() || ch == '-' }.take(32) },
                label = { Text("Payment Code (Optional — from Super Admin)") },
                placeholder = { Text("BARQ-XXXX-XXXX-XXXX") },
                leadingIcon = { Icon(Icons.Rounded.Key, contentDescription = null) },
                supportingText = { Text("Enter the unique code given by Super Admin to verify payment during registration.") },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("dev_reg_payment_code_input"),
            )
        }
        Button(
            enabled = !busy && fullName.length >= 2 && devName.length >= 2 && country.length >= 2 && description.length >= 5,
            onClick = { onSubmit(fullName, devName, email, mobile, country, description, website, paymentCode) },
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .testTag("dev_reg_submit_button"),
        ) {
            Text(if (existingStatus == null) "Submit Registration" else "Update Details")
        }
    }
}

@Composable
private fun DeveloperPaymentQuotaCard(
    devProfile: com.example.model.DeveloperProfile,
    settings: SystemSettings,
    appsCount: Int,
    effectiveFreeLimit: Long,
    isPaidOrExempt: Boolean,
    busy: Boolean,
    onUploadReceipt: (Uri, (String) -> Unit) -> Unit,
    onOpenUrl: (String) -> Unit,
    onSubmitProof: (String, String, String) -> Unit,
    onRedeemCode: (String) -> Unit,
) {
    var method by remember(devProfile.paymentMethod) {
        mutableStateOf(devProfile.paymentMethod.ifBlank { "jazzcash" })
    }
    var reference by remember(devProfile.paymentReference) {
        mutableStateOf(devProfile.paymentReference)
    }
    var proofUrl by remember(devProfile.paymentProofUrl) {
        mutableStateOf(devProfile.paymentProofUrl)
    }
    var codeInput by remember { mutableStateOf("") }
    val receiptPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            onUploadReceipt(uri) { url -> proofUrl = url }
        }
    }

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.padding(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "Fee & Free App Quota",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f),
                )
                StatusPill(
                    when {
                        devProfile.feeExempt -> "exempt"
                        devProfile.paymentStatus == "verified" -> "verified"
                        devProfile.paymentStatus == "pending_verification" -> "pending"
                        devProfile.paymentStatus == "rejected" -> "rejected"
                        !settings.developerFeeEnabled -> "active"
                        appsCount.toLong() < effectiveFreeLimit -> "active"
                        else -> "unpaid"
                    }
                )
            }
            Text(
                text = when {
                    devProfile.feeExempt -> "Fee Exempt • Unlimited app publishing unlocked."
                    devProfile.paymentStatus == "verified" -> "Payment verified • Unlimited app publishing unlocked."
                    !settings.developerFeeEnabled -> "Developer registration fee is currently turned off."
                    else -> "Fee: ${settings.developerFeeCurrency} ${settings.developerFeeAmount.toLong()} • Free quota: $appsCount/$effectiveFreeLimit used"
                },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            if (devProfile.paymentCodeUsed.isNotBlank() && devProfile.paymentStatus == "verified") {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(10.dp),
                    ) {
                        Icon(Icons.Rounded.Key, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                        Text(
                            text = "Verified via code: ${devProfile.paymentCodeUsed}",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }

            if (!isPaidOrExempt) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.45f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Have a Payment Code?",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                        )
                        OutlinedTextField(
                            value = codeInput,
                            onValueChange = { codeInput = it.uppercase().filter { ch -> ch.isLetterOrDigit() || ch == '-' }.take(32) },
                            label = { Text("Super Admin Payment Code") },
                            placeholder = { Text("BARQ-XXXX-XXXX-XXXX") },
                            leadingIcon = { Icon(Icons.Rounded.Key, contentDescription = null) },
                            singleLine = true,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("dev_payment_code_input"),
                        )
                        Button(
                            enabled = !busy && codeInput.trim().length >= 8,
                            onClick = {
                                val submitted = codeInput.trim()
                                codeInput = ""
                                onRedeemCode(submitted)
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("dev_apply_code_button"),
                        ) {
                            Text("Apply Code")
                        }
                    }
                }
                if (settings.developerFeeAccountTitle.isNotBlank() || settings.developerFeeAccountNumber.isNotBlank()) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "${settings.developerFeeAccountTitle} • ${settings.developerFeeAccountNumber}",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                            )
                            if (settings.developerFeeInstructions.isNotBlank()) {
                                Text(settings.developerFeeInstructions, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                if (devProfile.paymentStatus == "rejected" && devProfile.paymentRejectionReason.isNotBlank()) {
                    Text(
                        text = "Rejection reason: ${devProfile.paymentRejectionReason}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("jazzcash" to "JazzCash", "easypaisa" to "EasyPaisa", "bank_transfer" to "Bank", "card" to "Card", "other" to "Other")) { (k, label) ->
                        FilterChip(
                            selected = method == k,
                            onClick = { method = k },
                            label = { Text(label) },
                        )
                    }
                }
                OutlinedTextField(
                    value = reference,
                    onValueChange = { reference = it },
                    label = { Text("Transaction / Ref ID") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    OutlinedButton(
                        enabled = !busy,
                        onClick = {
                            receiptPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("upload_payment_receipt_button"),
                    ) {
                        Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (proofUrl.isBlank()) "Upload Receipt" else "Replace Receipt")
                    }
                    if (proofUrl.startsWith("https://")) {
                        TextButton(onClick = { onOpenUrl(proofUrl) }) {
                            Text("View")
                        }
                    }
                }
                Button(
                    enabled = !busy && (reference.isNotBlank() || proofUrl.startsWith("https://")),
                    onClick = { onSubmitProof(method, reference, proofUrl) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .testTag("submit_payment_proof_button"),
                ) {
                    Text(
                        if (devProfile.paymentStatus == "pending_verification") "Update Payment Proof"
                        else "Submit Payment Proof"
                    )
                }
            }
        }
    }
}

@Composable
private fun SubmitAppDialog(
    existing: AppListing?,
    categories: List<StoreCategory>,
    defaultDeveloperName: String,
    defaultEmail: String,
    isAdmin: Boolean,
    busy: Boolean,
    onInspectApk: (Uri, (com.example.data.InspectedApkInfo) -> Unit) -> Unit,
    onUploadImage: (Uri, String, (String) -> Unit) -> Unit,
    onUploadImages: (List<Uri>, String, (String) -> Unit) -> Unit,
    onDismiss: () -> Unit,
    onSubmit: (AppSubmissionInput, Boolean) -> Unit,
) {
    val strings = LocalBarqStrings.current
    var appName by remember { mutableStateOf(existing?.appName ?: "") }
    var packageName by remember { mutableStateOf(existing?.packageName ?: "") }
    var shortDesc by remember { mutableStateOf(existing?.shortDescription ?: "") }
    var fullDesc by remember { mutableStateOf(existing?.fullDescription ?: "") }
    var whatsNew by remember { mutableStateOf(existing?.whatsNew ?: "") }
    var versionName by remember { mutableStateOf(existing?.versionName ?: "1.0.0") }
    var versionCodeStr by remember { mutableStateOf((existing?.versionCode?.plus(1) ?: 1L).toString()) }
    var minSdkStr by remember { mutableStateOf((existing?.minimumSdk ?: 24L).toString()) }
    var apkUrl by remember { mutableStateOf(existing?.apkDownloadUrl ?: "") }
    var sha256 by remember { mutableStateOf(existing?.apkSha256 ?: "") }
    var certFp by remember { mutableStateOf(existing?.signingCertificateFingerprint ?: "") }
    var fileSize by remember { mutableStateOf(existing?.fileSize ?: 0L) }
    var iconUrl by remember { mutableStateOf(existing?.appIconUrl ?: "") }
    var screenshots by remember { mutableStateOf(existing?.screenshots ?: emptyList()) }
    var privacyUrl by remember { mutableStateOf(existing?.privacyPolicyUrl ?: "") }
    var supportEmail by remember { mutableStateOf(existing?.supportEmail?.ifBlank { defaultEmail } ?: defaultEmail) }
    var permissions by remember { mutableStateOf(existing?.permissionsList ?: emptyList()) }
    var selectedCatId by remember { mutableStateOf(existing?.categoryId?.ifBlank { null } ?: categories.firstOrNull()?.docId ?: "tools") }
    var rightsConfirmed by remember { mutableStateOf(existing != null) }
    var publishImmediately by remember { mutableStateOf(isAdmin) }

    val apkPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            onInspectApk(uri) { info ->
                if (info.displayName.isNotBlank() && appName.isBlank()) appName = info.displayName
                if (info.packageName.isNotBlank()) packageName = info.packageName
                versionName = info.versionName
                versionCodeStr = info.versionCode.toString()
                minSdkStr = info.minSdk.toString()
                fileSize = info.fileSize
                sha256 = info.sha256
                permissions = info.permissions
                if (info.signingCertificateFingerprint.isNotBlank()) {
                    certFp = info.signingCertificateFingerprint
                }
            }
        }
    }

    val iconPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            onUploadImage(uri, "icons") { secureUrl ->
                iconUrl = secureUrl
            }
        }
    }

    val screenshotsPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(8)) { uris ->
        val remaining = (8 - screenshots.size).coerceAtLeast(0)
        onUploadImages(uris.take(remaining), "screenshots") { secureUrl ->
            if (secureUrl !in screenshots) {
                screenshots = (screenshots + secureUrl).take(8)
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (existing != null) "Update Application" else strings.submitNewApp) },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.verticalScroll(rememberScrollState()),
            ) {
                OutlinedButton(
                    onClick = { apkPicker.launch(arrayOf("application/vnd.android.package-archive", "*/*")) },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Rounded.FileOpen, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(strings.pickApkFile)
                }
                if (sha256.isNotBlank()) {
                    Text(
                        text = "SHA-256: ${sha256.take(24)}… (${formatFileSize(fileSize)})",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                OutlinedTextField(value = appName, onValueChange = { appName = it }, label = { Text("App Name *") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = packageName, onValueChange = { packageName = it }, enabled = existing == null, label = { Text("Package Name *") }, modifier = Modifier.fillMaxWidth())
                if (categories.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(categories, key = { it.docId }) { cat ->
                            FilterChip(
                                selected = selectedCatId == cat.docId,
                                onClick = { selectedCatId = cat.docId },
                                label = { Text(cat.localizedName(strings.isUrdu)) },
                            )
                        }
                    }
                }
                OutlinedTextField(value = shortDesc, onValueChange = { shortDesc = it }, label = { Text("Short Description *") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = fullDesc, onValueChange = { fullDesc = it }, label = { Text("Full Description *") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = whatsNew, onValueChange = { whatsNew = it }, label = { Text("What's New") }, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = versionName, onValueChange = { versionName = it }, label = { Text("Version") }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = versionCodeStr, onValueChange = { versionCodeStr = it.filter(Char::isDigit) }, label = { Text("Code") }, modifier = Modifier.weight(1f))
                }
                OutlinedTextField(
                    value = apkUrl,
                    onValueChange = { apkUrl = it },
                    label = { Text("HTTPS APK Download URL *") },
                    placeholder = { Text("https://github.com/user/repo/releases/download/v1.0/app.apk") },
                    supportingText = { Text("Host your .apk on GitHub Releases or any direct https:// CDN link.") },
                    modifier = Modifier.fillMaxWidth(),
                )
                if (busy) {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    AppIconAvatar(appName = appName.ifBlank { "App" }, iconUrl = iconUrl, size = 48.dp)
                    OutlinedButton(
                        enabled = !busy,
                        onClick = {
                            iconPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("upload_icon_button"),
                    ) {
                        Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Upload Icon")
                    }
                }
                OutlinedTextField(value = iconUrl, onValueChange = { iconUrl = it }, label = { Text("Icon HTTPS URL (Optional)") }, modifier = Modifier.fillMaxWidth())
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Screenshots (${screenshots.size}/8)",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                    )
                    OutlinedButton(
                        enabled = !busy && screenshots.size < 8,
                        onClick = {
                            screenshotsPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        modifier = Modifier.testTag("upload_screenshots_button"),
                    ) {
                        Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Add Photos")
                    }
                }
                if (screenshots.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(screenshots, key = { it }) { url ->
                            Box(modifier = Modifier.size(width = 76.dp, height = 112.dp)) {
                                AsyncImage(
                                    model = url,
                                    contentDescription = "App screenshot",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .clip(RoundedCornerShape(10.dp)),
                                )
                                IconButton(
                                    onClick = { screenshots = screenshots.filterNot { it == url } },
                                    modifier = Modifier.align(Alignment.TopEnd),
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(50),
                                        color = MaterialTheme.colorScheme.scrim.copy(alpha = 0.72f),
                                        modifier = Modifier.size(22.dp),
                                    ) {
                                        Icon(
                                            Icons.Rounded.Close,
                                            contentDescription = "Remove screenshot",
                                            tint = MaterialTheme.colorScheme.onPrimary,
                                            modifier = Modifier.padding(3.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                OutlinedTextField(value = privacyUrl, onValueChange = { privacyUrl = it }, label = { Text("Privacy Policy URL") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = supportEmail, onValueChange = { supportEmail = it }, label = { Text("Support Email") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    value = certFp,
                    onValueChange = { certFp = it },
                    label = { Text("Signing Certificate SHA-256 (Optional)") },
                    supportingText = { Text("Auto-filled from APK; leave blank if unsure.") },
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = rightsConfirmed, onCheckedChange = { rightsConfirmed = it })
                    Text(strings.rightsConfirmation, style = MaterialTheme.typography.labelSmall)
                }
                if (isAdmin) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = publishImmediately, onCheckedChange = { publishImmediately = it })
                        Text("Publish immediately (Super Admin)", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy &&
                    appName.trim().length >= 2 &&
                    packageName.trim().length >= 3 &&
                    shortDesc.trim().length >= 5 &&
                    fullDesc.trim().length >= 10 &&
                    apkUrl.trim().startsWith("https://") &&
                    rightsConfirmed,
                onClick = {
                    val cat = categories.firstOrNull { it.docId == selectedCatId }
                    onSubmit(
                        AppSubmissionInput(
                            existingAppId = existing?.docId,
                            appName = appName,
                            packageName = packageName,
                            developerName = defaultDeveloperName,
                            categoryId = cat?.docId ?: selectedCatId,
                            categoryName = cat?.nameEn ?: "Tools",
                            appIconUrl = iconUrl,
                            screenshots = screenshots,
                            shortDescription = shortDesc,
                            fullDescription = fullDesc,
                            whatsNew = whatsNew,
                            versionName = versionName.ifBlank { "1.0.0" },
                            versionCode = versionCodeStr.toLongOrNull()?.coerceAtLeast(1L) ?: 1L,
                            minimumSdk = minSdkStr.toLongOrNull()?.coerceIn(16L, 40L) ?: 24L,
                            apkDownloadUrl = apkUrl,
                            apkSha256 = sha256,
                            signingCertificateFingerprint = certFp,
                            fileSize = fileSize,
                            privacyPolicyUrl = privacyUrl,
                            supportEmail = supportEmail,
                            permissionsList = permissions,
                            rightsConfirmed = rightsConfirmed,
                        ),
                        publishImmediately,
                    )
                },
            ) { Text(strings.submit) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(strings.cancel) } },
    )
}
