package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.DeveloperProfile
import com.example.model.StoreBanner
import com.example.model.StoreCategory
import com.example.model.StorePageRecord
import com.example.model.SystemSettings
import com.example.ui.components.AppIconAvatar
import com.example.ui.components.BarqBrandBadge
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.MetricBarChart
import com.example.ui.components.StatusPill
import com.example.ui.components.StorePageDeleteDialog
import com.example.ui.components.StorePageEditorDialog
import com.example.ui.components.formatCount
import com.example.viewmodel.AdminViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminConsoleScreen(
    viewModel: AdminViewModel,
    currentSettings: SystemSettings,
    onBack: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    val apps by viewModel.allApps.collectAsStateWithLifecycle()
    val devs by viewModel.allDevelopers.collectAsStateWithLifecycle()
    val users by viewModel.allUsers.collectAsStateWithLifecycle()
    val categories by viewModel.allCategories.collectAsStateWithLifecycle()
    val banners by viewModel.allBanners.collectAsStateWithLifecycle()
    val pages by viewModel.allPages.collectAsStateWithLifecycle()
    val reviews by viewModel.allReviews.collectAsStateWithLifecycle()
    val reports by viewModel.allReports.collectAsStateWithLifecycle()
    val auditLogs by viewModel.auditLogs.collectAsStateWithLifecycle()
    val paymentCodes by viewModel.paymentCodes.collectAsStateWithLifecycle()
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

    var selectedTab by remember { mutableIntStateOf(0) }
    val tabs = listOf("Overview", "Apps", "Devs", "Users", "Catalog", "Safety", "Notify", "Settings")

    val uriHandler = LocalUriHandler.current
    val clipboard = LocalClipboardManager.current
    var rejectTargetApp by remember { mutableStateOf<AppListing?>(null) }
    var rejectPaymentDev by remember { mutableStateOf<DeveloperProfile?>(null) }
    var showAddCategoryDialog by remember { mutableStateOf(false) }
    var editingCategory by remember { mutableStateOf<StoreCategory?>(null) }
    var showAddBannerDialog by remember { mutableStateOf(false) }
    var editingBanner by remember { mutableStateOf<StoreBanner?>(null) }
    var showPageDialog by remember { mutableStateOf(false) }
    var editingPage by remember { mutableStateOf<StorePageRecord?>(null) }
    var deleteConfirmPage by remember { mutableStateOf<StorePageRecord?>(null) }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = { Text(strings.adminConsole) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            if (busy) LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            PrimaryScrollableTabRow(selectedTabIndex = selectedTab) {
                tabs.forEachIndexed { idx, label ->
                    Tab(
                        selected = selectedTab == idx,
                        onClick = { selectedTab = idx },
                        text = { Text(label) },
                    )
                }
            }

            when (selectedTab) {
                // 0: Overview & Analytics
                0 -> {
                    val published = apps.count { it.approvalStatus == "published" }
                    val pending = apps.count { it.approvalStatus in listOf("pending", "scanning", "security_review") }
                    val rejected = apps.count { it.approvalStatus == "rejected" }
                    val suspended = apps.count { it.approvalStatus == "suspended" }
                    val totalDownloads = apps.sumOf { it.totalDownloads }
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                KpiTile("Users", "${users.size}", Modifier.weight(1f))
                                KpiTile("Developers", "${devs.size}", Modifier.weight(1f))
                                KpiTile("Apps", "${apps.size}", Modifier.weight(1f))
                            }
                        }
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                KpiTile("Published", "$published", Modifier.weight(1f))
                                KpiTile("Pending", "$pending", Modifier.weight(1f))
                                KpiTile("Rejected", "$rejected", Modifier.weight(1f))
                            }
                        }
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                KpiTile("Suspended", "$suspended", Modifier.weight(1f))
                                KpiTile("Downloads", formatCount(totalDownloads), Modifier.weight(1f))
                                KpiTile("Reports", "${reports.count { it.status == "open" }}", Modifier.weight(1f))
                            }
                        }
                        item {
                            Card(
                                shape = RoundedCornerShape(20.dp),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            ) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Text("Marketplace Health", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    Spacer(Modifier.height(12.dp))
                                    MetricBarChart(
                                        items = listOf(
                                            "Live" to published.toLong(),
                                            "Queue" to pending.toLong(),
                                            "Devs" to devs.size.toLong(),
                                            "Reviews" to reviews.size.toLong(),
                                            "Reports" to reports.size.toLong(),
                                        )
                                    )
                                }
                            }
                        }
                        item {
                            Button(
                                onClick = { viewModel.initializeCatalog() },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(50.dp)
                                    .testTag("admin_bootstrap_catalog_button"),
                            ) {
                                Text(strings.bootstrapCategories)
                            }
                        }
                        if (auditLogs.isNotEmpty()) {
                            item {
                                Text("Recent Activity", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            }
                            items(auditLogs.take(6), key = { it.docId }) { log ->
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text(log.action, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                        Text(log.summary, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                    }
                }

                // 1: App Management & Approvals
                1 -> {
                    var statusFilter by remember { mutableStateOf("all") }
                    val filtered = if (statusFilter == "all") apps else apps.filter { it.approvalStatus == statusFilter }
                    Column(modifier = Modifier.fillMaxSize()) {
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            items(listOf("all", "pending", "published", "rejected", "suspended")) { s ->
                                FilterChip(
                                    selected = statusFilter == s,
                                    onClick = { statusFilter = s },
                                    label = { Text(s.replaceFirstChar { it.uppercase() }) },
                                )
                            }
                        }
                        LazyColumn(
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            if (filtered.isEmpty()) {
                                item { EmptyStateCard(title = strings.noDataYet, subtitle = "No applications match this filter.") }
                            } else {
                                items(filtered, key = { it.docId }) { app ->
                                    Surface(
                                        shape = RoundedCornerShape(18.dp),
                                        color = MaterialTheme.colorScheme.surface,
                                        tonalElevation = 1.dp,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                AppIconAvatar(app.appName, app.appIconUrl, size = 48.dp)
                                                Spacer(Modifier.width(10.dp))
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(app.appName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                                    Text("${app.developerName} • ${app.packageName}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                                StatusPill(app.approvalStatus)
                                            }
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                FilterChip(
                                                    selected = app.featured,
                                                    onClick = { viewModel.updateAppFlags(app, !app.featured, app.trending, app.recommended) },
                                                    label = { Text("Featured") },
                                                )
                                                FilterChip(
                                                    selected = app.trending,
                                                    onClick = { viewModel.updateAppFlags(app, app.featured, !app.trending, app.recommended) },
                                                    label = { Text("Trending") },
                                                )
                                                FilterChip(
                                                    selected = app.recommended,
                                                    onClick = { viewModel.updateAppFlags(app, app.featured, app.trending, !app.recommended) },
                                                    label = { Text("Rec.") },
                                                )
                                            }
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                if (app.approvalStatus != "published") {
                                                    Button(onClick = { viewModel.approveAndPublishApp(app) }) { Text(strings.publish) }
                                                } else {
                                                    OutlinedButton(onClick = { viewModel.unpublishApp(app) }) { Text(strings.unpublish) }
                                                }
                                                OutlinedButton(onClick = { rejectTargetApp = app }) { Text(strings.reject) }
                                                IconButton(onClick = { viewModel.deleteApp(app) }) {
                                                    Icon(Icons.Rounded.Delete, contentDescription = strings.delete, tint = MaterialTheme.colorScheme.error)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 2: Developer Management (Payment Codes + Approval + Payment Proof + Free Quota)
                2 -> {
                    var codeDraft by remember { mutableStateOf(viewModel.generateCodePreview()) }
                    var codeLabel by remember { mutableStateOf("") }
                    var codeEmail by remember { mutableStateOf("") }
                    var codeAmountStr by remember(currentSettings.developerFeeAmount) {
                        mutableStateOf(
                            if (currentSettings.developerFeeAmount > 0.0) currentSettings.developerFeeAmount.toLong().toString()
                            else "0"
                        )
                    }
                    var codeCurrency by remember(currentSettings.developerFeeCurrency) {
                        mutableStateOf(currentSettings.developerFeeCurrency.ifBlank { "PKR" })
                    }
                    var codeFreeLimitStr by remember { mutableStateOf("-1") }
                    var codeExpiryDaysStr by remember { mutableStateOf("30") }
                    var codeAutoApprove by remember { mutableStateOf(true) }
                    var codeFeeExempt by remember { mutableStateOf(false) }

                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        item {
                            Card(
                                shape = RoundedCornerShape(18.dp),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            ) {
                                Column(
                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                    modifier = Modifier.padding(14.dp),
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Rounded.Key, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            text = "Generate Unique Payment Code",
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                        )
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        OutlinedTextField(
                                            value = codeDraft,
                                            onValueChange = { codeDraft = it.uppercase().filter { ch -> ch.isLetterOrDigit() || ch == '-' }.take(32) },
                                            label = { Text("Unique Code") },
                                            singleLine = true,
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("admin_payment_code_input"),
                                        )
                                        IconButton(
                                            onClick = { codeDraft = viewModel.generateCodePreview() },
                                            modifier = Modifier.testTag("admin_refresh_payment_code_button"),
                                        ) {
                                            Icon(Icons.Rounded.Refresh, contentDescription = "Generate new code")
                                        }
                                    }
                                    OutlinedTextField(
                                        value = codeLabel,
                                        onValueChange = { codeLabel = it.take(80) },
                                        label = { Text("Label / Note (Optional)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                    OutlinedTextField(
                                        value = codeEmail,
                                        onValueChange = { codeEmail = it.take(200) },
                                        label = { Text("Lock to Developer Email (Optional)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                        OutlinedTextField(
                                            value = codeAmountStr,
                                            onValueChange = { s -> if (s.all { it.isDigit() }) codeAmountStr = s.take(9) },
                                            label = { Text("Amount") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f),
                                        )
                                        OutlinedTextField(
                                            value = codeCurrency,
                                            onValueChange = { codeCurrency = it.uppercase().take(12) },
                                            label = { Text("Currency") },
                                            singleLine = true,
                                            modifier = Modifier.weight(0.7f),
                                        )
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                        OutlinedTextField(
                                            value = codeFreeLimitStr,
                                            onValueChange = { s ->
                                                if (s.isEmpty() || s == "-" || s.toLongOrNull() != null) codeFreeLimitStr = s.take(5)
                                            },
                                            label = { Text("Free Limit (-1)") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f),
                                        )
                                        OutlinedTextField(
                                            value = codeExpiryDaysStr,
                                            onValueChange = { s -> if (s.all { it.isDigit() }) codeExpiryDaysStr = s.take(4) },
                                            label = { Text("Expiry Days") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                    ToggleLine("Auto-approve developer on redeem", codeAutoApprove) { codeAutoApprove = it }
                                    ToggleLine("Fee Exempt (VIP)", codeFeeExempt) { codeFeeExempt = it }
                                    Button(
                                        enabled = !busy && codeDraft.trim().length >= 8,
                                        onClick = {
                                            viewModel.createPaymentCode(
                                                customCode = codeDraft,
                                                label = codeLabel,
                                                amount = codeAmountStr.toDoubleOrNull() ?: 0.0,
                                                currency = codeCurrency.ifBlank { "PKR" },
                                                feeExempt = codeFeeExempt,
                                                freeAppLimit = codeFreeLimitStr.toLongOrNull()?.coerceIn(-1L, 1000L) ?: -1L,
                                                autoApproveDeveloper = codeAutoApprove,
                                                assignedEmail = codeEmail,
                                                expiresInDays = codeExpiryDaysStr.toIntOrNull()?.coerceIn(0, 3650) ?: 30,
                                            ) { created ->
                                                clipboard.setText(AnnotatedString(created))
                                                codeDraft = viewModel.generateCodePreview()
                                                codeLabel = ""
                                                codeEmail = ""
                                            }
                                        },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                            .testTag("admin_create_payment_code_button"),
                                    ) {
                                        Text("Create & Copy Code")
                                    }
                                }
                            }
                        }
                        item {
                            Text(
                                text = "Payment Codes (${paymentCodes.size})",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                        if (paymentCodes.isEmpty()) {
                            item {
                                Text(
                                    text = "No payment codes generated yet.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        } else {
                            items(paymentCodes, key = { "pc_${it.docId}" }) { pc ->
                                val isExpired = pc.status == "active" &&
                                    pc.expiresAt != null &&
                                    pc.expiresAt.toDate().time <= System.currentTimeMillis()
                                val displayStatus = if (isExpired) "expired" else pc.status
                                val codeKey = pc.code.ifBlank { pc.docId }
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    tonalElevation = 1.dp,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        verticalArrangement = Arrangement.spacedBy(4.dp),
                                        modifier = Modifier.padding(12.dp),
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = codeKey,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    fontWeight = FontWeight.Bold,
                                                )
                                                Text(
                                                    text = buildString {
                                                        append("${pc.currency} ${pc.amount.toLong()}")
                                                        if (pc.autoApproveDeveloper) append(" • Auto-approve")
                                                        if (pc.feeExempt) append(" • VIP")
                                                        if (pc.label.isNotBlank()) append(" • ${pc.label}")
                                                    },
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                            StatusPill(displayStatus)
                                        }
                                        if (pc.assignedEmail.isNotBlank()) {
                                            Text("Locked to: ${pc.assignedEmail}", style = MaterialTheme.typography.labelSmall)
                                        }
                                        if (pc.usedByEmail.isNotBlank()) {
                                            Text("Used by: ${pc.usedByEmail}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                        }
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.End,
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            IconButton(onClick = { clipboard.setText(AnnotatedString(codeKey)) }) {
                                                Icon(Icons.Rounded.ContentCopy, contentDescription = "Copy payment code")
                                            }
                                            if (pc.status == "active") {
                                                TextButton(onClick = { viewModel.revokePaymentCode(codeKey) }) {
                                                    Text("Revoke")
                                                }
                                            } else if (pc.status == "revoked") {
                                                TextButton(onClick = { viewModel.reactivatePaymentCode(codeKey) }) {
                                                    Text("Reactivate")
                                                }
                                            }
                                            IconButton(onClick = { viewModel.deletePaymentCode(codeKey) }) {
                                                Icon(Icons.Rounded.Delete, contentDescription = "Delete payment code", tint = MaterialTheme.colorScheme.error)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        item {
                            Text(
                                text = "Developers (${devs.size})",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                        if (devs.isEmpty()) {
                            item { EmptyStateCard(title = "No developer registrations", subtitle = "Submitted developer applications appear here.") }
                        } else {
                            items(devs, key = { it.docId }) { dev ->
                                var feeExemptDraft by remember(dev.docId, dev.feeExempt) { mutableStateOf(dev.feeExempt) }
                                var limitDraft by remember(dev.docId, dev.freeAppLimitOverride) {
                                    mutableStateOf(dev.freeAppLimitOverride.toString())
                                }
                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    tonalElevation = 1.dp,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(dev.developerName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                                Text("${dev.fullName} • ${dev.email} • ${dev.country}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                            StatusPill(dev.status)
                                        }
                                        Text(dev.description, style = MaterialTheme.typography.bodySmall)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            if (dev.status != "approved") {
                                                Button(onClick = { viewModel.setDeveloperStatus(dev, "approved") }) { Text(strings.approve) }
                                            }
                                            if (dev.status != "rejected") {
                                                OutlinedButton(onClick = { viewModel.setDeveloperStatus(dev, "rejected", "Please update registration details.") }) { Text(strings.reject) }
                                            }
                                            if (dev.status != "suspended") {
                                                TextButton(onClick = { viewModel.setDeveloperStatus(dev, "suspended", "Suspended by Super Admin.") }) { Text(strings.suspend) }
                                            }
                                        }
                                        Surface(
                                            shape = RoundedCornerShape(12.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                                    Text(
                                                        text = "Payment & Quota",
                                                        style = MaterialTheme.typography.labelLarge,
                                                        fontWeight = FontWeight.Bold,
                                                        modifier = Modifier.weight(1f),
                                                    )
                                                    StatusPill(if (dev.feeExempt) "exempt" else dev.paymentStatus)
                                                }
                                                if (dev.paymentCodeUsed.isNotBlank()) {
                                                    Text(
                                                        text = "Verified via code: ${dev.paymentCodeUsed}",
                                                        style = MaterialTheme.typography.labelMedium,
                                                        fontWeight = FontWeight.SemiBold,
                                                        color = MaterialTheme.colorScheme.primary,
                                                    )
                                                }
                                                if (dev.paymentReference.isNotBlank() || dev.paymentProofUrl.startsWith("https://")) {
                                                    Text(
                                                        text = "Method: ${dev.paymentMethod.ifBlank { "—" }} • Ref: ${dev.paymentReference.ifBlank { "—" }} • ${dev.paymentCurrency} ${dev.paymentAmount.toLong()}",
                                                        style = MaterialTheme.typography.bodySmall,
                                                    )
                                                }
                                                if (dev.paymentProofUrl.startsWith("https://")) {
                                                    TextButton(
                                                        onClick = { uriHandler.openUri(dev.paymentProofUrl) },
                                                        modifier = Modifier.testTag("admin_view_receipt_${dev.docId}"),
                                                    ) {
                                                        Text("Open Payment Receipt")
                                                    }
                                                }
                                                if (dev.paymentStatus == "pending_verification" || dev.paymentStatus == "rejected") {
                                                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                        item {
                                                            Button(onClick = { viewModel.verifyDeveloperPayment(dev, approveToo = true) }) {
                                                                Text("Verify & Approve")
                                                            }
                                                        }
                                                        item {
                                                            OutlinedButton(onClick = { viewModel.verifyDeveloperPayment(dev, approveToo = false) }) {
                                                                Text("Verify Only")
                                                            }
                                                        }
                                                        item {
                                                            TextButton(onClick = { rejectPaymentDev = dev }) {
                                                                Text("Reject Proof")
                                                            }
                                                        }
                                                    }
                                                }
                                                ToggleLine("Fee Exempt (Unlimited)", feeExemptDraft) { feeExemptDraft = it }
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                    modifier = Modifier.fillMaxWidth(),
                                                ) {
                                                    OutlinedTextField(
                                                        value = limitDraft,
                                                        onValueChange = { s ->
                                                            if (s.isEmpty() || s == "-" || s.toLongOrNull() != null) {
                                                                limitDraft = s
                                                            }
                                                        },
                                                        label = { Text("Free Limit (-1 = global)") },
                                                        singleLine = true,
                                                        modifier = Modifier.weight(1f),
                                                    )
                                                    Button(
                                                        onClick = {
                                                            val parsed = limitDraft.toLongOrNull()?.coerceIn(-1L, 1000L) ?: -1L
                                                            viewModel.updateDeveloperQuota(dev, feeExemptDraft, parsed)
                                                        },
                                                        modifier = Modifier.height(48.dp),
                                                    ) {
                                                        Text("Save Quota")
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 3: User Management
                3 -> {
                    var q by remember { mutableStateOf("") }
                    val filteredUsers = users.filter {
                        q.isBlank() || it.displayName.contains(q, ignoreCase = true) || it.email.contains(q, ignoreCase = true)
                    }
                    Column(modifier = Modifier.fillMaxSize()) {
                        OutlinedTextField(
                            value = q,
                            onValueChange = { q = it },
                            label = { Text("Search users") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth().padding(16.dp),
                        )
                        LazyColumn(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            items(filteredUsers, key = { it.docId }) { u ->
                                Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(14.dp)) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(u.displayName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                            Text(u.email, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            Spacer(Modifier.height(4.dp))
                                            StatusPill(u.accountStatus)
                                        }
                                        if (u.accountStatus == "active") {
                                            OutlinedButton(onClick = { viewModel.setUserStatus(u, "suspended") }) { Text(strings.suspend) }
                                        } else {
                                            Button(onClick = { viewModel.setUserStatus(u, "active") }) { Text(strings.restore) }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 4: Dynamic Categories & Banners CRUD
                4 -> {
                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        item {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Text("Categories (${categories.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                OutlinedButton(onClick = {
                                    editingCategory = null
                                    showAddCategoryDialog = true
                                }) {
                                    Icon(Icons.Rounded.Add, contentDescription = null)
                                    Text("Add")
                                }
                            }
                        }
                        items(categories, key = { "cat_${it.docId}" }) { cat ->
                            Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(12.dp)) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${cat.nameEn} / ${cat.nameUr}", style = MaterialTheme.typography.titleSmall)
                                        Text(
                                            buildString {
                                                append("key: ${cat.iconKey} • order: ${cat.sortOrder}")
                                                if (cat.bannerUrl.startsWith("https://")) append(" • Image set")
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Switch(
                                        checked = cat.active,
                                        onCheckedChange = {
                                            viewModel.saveCategory(cat.docId, cat.nameEn, cat.nameUr, cat.iconKey, cat.sortOrder, it, cat.bannerUrl)
                                        },
                                    )
                                    IconButton(
                                        onClick = {
                                            editingCategory = cat
                                            showAddCategoryDialog = true
                                        },
                                        modifier = Modifier.testTag("admin_edit_category_${cat.docId}"),
                                    ) {
                                        Icon(Icons.Rounded.Edit, contentDescription = "Edit category")
                                    }
                                    IconButton(onClick = { viewModel.deleteCategory(cat.docId) }) {
                                        Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
                                    }
                                }
                            }
                        }
                        item {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Text("Banners (${banners.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                OutlinedButton(onClick = {
                                    editingBanner = null
                                    showAddBannerDialog = true
                                }) {
                                    Icon(Icons.Rounded.Add, contentDescription = null)
                                    Text("Add")
                                }
                            }
                        }
                        items(banners, key = { "ban_${it.docId}" }) { b ->
                            Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(12.dp)) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(b.titleEn, style = MaterialTheme.typography.titleSmall)
                                        Text(
                                            buildString {
                                                append(b.subtitleEn)
                                                if (b.destinationType != "none") append(" • ${b.destinationType}")
                                                if (b.imageUrl.startsWith("https://")) append(" • Image set")
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Switch(
                                        checked = b.active,
                                        onCheckedChange = {
                                            viewModel.saveBanner(b.docId, b.titleEn, b.titleUr, b.subtitleEn, b.subtitleUr, b.artworkKey, b.destinationType, b.destinationId, it, b.imageUrl)
                                        },
                                    )
                                    IconButton(
                                        onClick = {
                                            editingBanner = b
                                            showAddBannerDialog = true
                                        },
                                        modifier = Modifier.testTag("admin_edit_banner_${b.docId}"),
                                    ) {
                                        Icon(Icons.Rounded.Edit, contentDescription = "Edit banner")
                                    }
                                    IconButton(onClick = { viewModel.deleteBanner(b.docId) }) {
                                        Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
                                    }
                                }
                            }
                        }
                        item {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 8.dp),
                            ) {
                                Text(
                                    text = "Pages (${pages.size})",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.weight(1f),
                                )
                                TextButton(
                                    enabled = !busy,
                                    onClick = { viewModel.seedDefaultPages() },
                                    modifier = Modifier.testTag("admin_seed_pages_button"),
                                ) {
                                    Text("Defaults")
                                }
                                OutlinedButton(
                                    onClick = {
                                        editingPage = null
                                        showPageDialog = true
                                    },
                                    modifier = Modifier.testTag("admin_add_page_button"),
                                ) {
                                    Icon(Icons.Rounded.Add, contentDescription = null)
                                    Text("Add")
                                }
                            }
                        }
                        if (pages.isEmpty()) {
                            item {
                                Text(
                                    text = "No dynamic pages yet. Tap Defaults to load starter pages or Add to create a custom page.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        } else {
                            items(pages, key = { "page_${it.docId.ifBlank { it.slug }}" }) { pg ->
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.padding(12.dp),
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(pg.titleEn, style = MaterialTheme.typography.titleSmall)
                                            Text(
                                                text = buildString {
                                                    append("/${pg.slug} • ${pg.placement}")
                                                    if (pg.showInMenu) append(" • menu")
                                                    if (!pg.active) append(" • hidden")
                                                },
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                        Switch(
                                            checked = pg.active,
                                            onCheckedChange = { isNowActive ->
                                                viewModel.saveStorePage(
                                                    pageId = pg.docId.ifBlank { pg.slug },
                                                    slug = pg.slug,
                                                    titleEn = pg.titleEn,
                                                    titleUr = pg.titleUr,
                                                    summaryEn = pg.summaryEn,
                                                    summaryUr = pg.summaryUr,
                                                    bodyEn = pg.bodyEn,
                                                    bodyUr = pg.bodyUr,
                                                    coverImageUrl = pg.coverImageUrl,
                                                    externalUrl = pg.externalUrl,
                                                    placement = pg.placement,
                                                    showInMenu = pg.showInMenu,
                                                    sortOrder = pg.sortOrder,
                                                    active = isNowActive,
                                                )
                                            },
                                            modifier = Modifier.testTag("admin_toggle_page_${pg.slug}"),
                                        )
                                        IconButton(
                                            onClick = {
                                                editingPage = pg
                                                showPageDialog = true
                                            },
                                            modifier = Modifier.testTag("admin_edit_page_${pg.slug}"),
                                        ) {
                                            Icon(Icons.Rounded.Edit, contentDescription = "Edit page")
                                        }
                                        IconButton(
                                            onClick = { deleteConfirmPage = pg },
                                            modifier = Modifier.testTag("admin_delete_page_${pg.slug}"),
                                        ) {
                                            Icon(
                                                Icons.Rounded.Delete,
                                                contentDescription = "Delete page",
                                                tint = MaterialTheme.colorScheme.error,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 5: Safety (Reports + Review Moderation)
                5 -> {
                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        item { Text("Reports (${reports.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
                        if (reports.isEmpty()) {
                            item { Text("No open reports.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        } else {
                            items(reports, key = { "rep_${it.docId}" }) { rep ->
                                Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text("${rep.targetName} (${rep.reason})", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                            StatusPill(rep.status)
                                        }
                                        Text(rep.details, style = MaterialTheme.typography.bodySmall)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Button(onClick = { viewModel.resolveReport(rep.docId, "resolved", "Action taken by Super Admin") }) { Text("Resolve") }
                                            OutlinedButton(onClick = { viewModel.resolveReport(rep.docId, "dismissed", "No policy violation found") }) { Text("Dismiss") }
                                        }
                                    }
                                }
                            }
                        }
                        item { Text("Reviews (${reviews.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
                        items(reviews, key = { "rev_${it.docId}" }) { rev ->
                            Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text("${rev.appName} • ${rev.rating}★", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                        StatusPill(rev.status)
                                    }
                                    Text("${rev.userName}: ${rev.comment}", style = MaterialTheme.typography.bodySmall)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        TextButton(onClick = { viewModel.moderateReview(rev.docId, "hidden") }) { Text("Hide") }
                                        TextButton(onClick = { viewModel.moderateReview(rev.docId, "removed") }) { Text("Remove") }
                                        TextButton(onClick = { viewModel.moderateReview(rev.docId, "active") }) { Text("Restore") }
                                    }
                                }
                            }
                        }
                    }
                }

                // 6: Broadcast Notifications
                6 -> {
                    var target by remember { mutableStateOf("all_users") }
                    var type by remember { mutableStateOf("developer_announcement") }
                    var title by remember { mutableStateOf("") }
                    var body by remember { mutableStateOf("") }
                    Column(
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState())
                            .padding(16.dp),
                    ) {
                        Text("Send Marketplace Notification", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(listOf("all_users" to "All Users", "all_developers" to "All Developers")) { (k, label) ->
                                FilterChip(selected = target == k, onClick = { target = k }, label = { Text(label) })
                            }
                        }
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(listOf("new_app", "app_update", "featured_app", "maintenance_alert", "security_alert", "developer_announcement")) { t ->
                                FilterChip(selected = type == t, onClick = { type = t }, label = { Text(t.replace('_', ' ')) })
                            }
                        }
                        OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Message Body") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                        Button(
                            enabled = title.isNotBlank() && body.isNotBlank(),
                            onClick = {
                                viewModel.sendNotification(target, type, title, body)
                                title = ""
                                body = ""
                            },
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) { Text("Send Notification") }
                    }
                }

                // 7: Global Branding, Developer Fee, Free Quota & System Settings
                7 -> {
                    var storeName by remember(currentSettings) { mutableStateOf(currentSettings.storeName) }
                    var storeLogoUrl by remember(currentSettings) { mutableStateOf(currentSettings.storeLogoUrl) }
                    var storeFaviconUrl by remember(currentSettings) { mutableStateOf(currentSettings.storeFaviconUrl) }
                    var primaryColorHex by remember(currentSettings) { mutableStateOf(currentSettings.primaryColorHex) }
                    var storeTaglineEn by remember(currentSettings) { mutableStateOf(currentSettings.storeTaglineEn) }
                    var storeTaglineUr by remember(currentSettings) { mutableStateOf(currentSettings.storeTaglineUr) }
                    var footerText by remember(currentSettings) { mutableStateOf(currentSettings.footerText) }
                    var supportWhatsapp by remember(currentSettings) { mutableStateOf(currentSettings.supportWhatsapp) }
                    var websiteUrl by remember(currentSettings) { mutableStateOf(currentSettings.websiteUrl) }
                    var storeDesc by remember(currentSettings) { mutableStateOf(currentSettings.storeDescription) }
                    var contactEmail by remember(currentSettings) { mutableStateOf(currentSettings.contactEmail) }
                    var privacyUrl by remember(currentSettings) { mutableStateOf(currentSettings.privacyPolicyUrl) }
                    var termsUrl by remember(currentSettings) { mutableStateOf(currentSettings.termsUrl) }
                    var maintenance by remember(currentSettings) { mutableStateOf(currentSettings.maintenanceMode) }
                    var regOpen by remember(currentSettings) { mutableStateOf(currentSettings.registrationsOpen) }
                    var dlEnabled by remember(currentSettings) { mutableStateOf(currentSettings.downloadsEnabled) }

                    var devFeeEnabled by remember(currentSettings) { mutableStateOf(currentSettings.developerFeeEnabled) }
                    var devFeeAmountStr by remember(currentSettings) {
                        mutableStateOf(
                            if (currentSettings.developerFeeAmount > 0.0) currentSettings.developerFeeAmount.toLong().toString()
                            else "0"
                        )
                    }
                    var devFeeCurrency by remember(currentSettings) { mutableStateOf(currentSettings.developerFeeCurrency) }
                    var devFeeAccountTitle by remember(currentSettings) { mutableStateOf(currentSettings.developerFeeAccountTitle) }
                    var devFeeAccountNumber by remember(currentSettings) { mutableStateOf(currentSettings.developerFeeAccountNumber) }
                    var devFeeInstructions by remember(currentSettings) { mutableStateOf(currentSettings.developerFeeInstructions) }

                    var freeAppModeEnabled by remember(currentSettings) { mutableStateOf(currentSettings.freeAppModeEnabled) }
                    var defaultFreeAppLimitStr by remember(currentSettings) { mutableStateOf(currentSettings.defaultFreeAppLimit.toString()) }

                    val logoPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
                        if (uri != null) {
                            viewModel.uploadBrandingLogo(uri) { url -> storeLogoUrl = url }
                        }
                    }
                    val faviconPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
                        if (uri != null) {
                            viewModel.uploadCatalogImage(uri, "branding", "Browser tab icon") { url -> storeFaviconUrl = url }
                        }
                    }

                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        item {
                            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(14.dp)) {
                                    Text("Global Branding", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        BarqBrandBadge(size = 48.dp, logoUrl = storeLogoUrl)
                                        OutlinedButton(
                                            enabled = !busy,
                                            onClick = {
                                                logoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                            },
                                            modifier = Modifier.weight(1f).testTag("admin_upload_logo_button"),
                                        ) {
                                            Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Upload Logo (Cloudinary)")
                                        }
                                    }
                                    OutlinedTextField(value = storeLogoUrl, onValueChange = { storeLogoUrl = it }, label = { Text("Store Logo HTTPS URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        BarqBrandBadge(size = 36.dp, logoUrl = storeFaviconUrl.ifBlank { storeLogoUrl })
                                        OutlinedButton(
                                            enabled = !busy,
                                            onClick = {
                                                faviconPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                            },
                                            modifier = Modifier.weight(1f).testTag("admin_upload_favicon_button"),
                                        ) {
                                            Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Upload Tab Icon / Favicon")
                                        }
                                    }
                                    OutlinedTextField(value = storeFaviconUrl, onValueChange = { storeFaviconUrl = it }, label = { Text("Browser Tab Icon (Favicon) HTTPS URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    Text(
                                        text = "Note: Browser tab icon, logo, colors, name, banners, category images, footer, WhatsApp, and website update live everywhere. Changing the Android home-screen app icon requires rebuilding the APK.",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    OutlinedTextField(value = storeName, onValueChange = { storeName = it }, label = { Text("Store Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = primaryColorHex, onValueChange = { primaryColorHex = it }, label = { Text("Brand Color Hex (e.g. #047857)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = storeTaglineEn, onValueChange = { storeTaglineEn = it }, label = { Text("Tagline (English)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = storeTaglineUr, onValueChange = { storeTaglineUr = it }, label = { Text("Tagline (Urdu)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = footerText, onValueChange = { footerText = it }, label = { Text("Footer Text") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = supportWhatsapp, onValueChange = { supportWhatsapp = it }, label = { Text("Support WhatsApp") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = websiteUrl, onValueChange = { websiteUrl = it }, label = { Text("Website HTTPS URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                }
                            }
                        }
                        item {
                            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(14.dp)) {
                                    Text("Developer Registration Fee", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    ToggleLine("Require Developer Fee", devFeeEnabled) { devFeeEnabled = it }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedTextField(
                                            value = devFeeAmountStr,
                                            onValueChange = { devFeeAmountStr = it.filter { ch -> ch.isDigit() || ch == '.' } },
                                            label = { Text("Fee Amount") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f),
                                        )
                                        OutlinedTextField(
                                            value = devFeeCurrency,
                                            onValueChange = { devFeeCurrency = it },
                                            label = { Text("Currency") },
                                            singleLine = true,
                                            modifier = Modifier.width(100.dp),
                                        )
                                    }
                                    OutlinedTextField(value = devFeeAccountTitle, onValueChange = { devFeeAccountTitle = it }, label = { Text("Account Title") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = devFeeAccountNumber, onValueChange = { devFeeAccountNumber = it }, label = { Text("Account / IBAN / Wallet #") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = devFeeInstructions, onValueChange = { devFeeInstructions = it }, label = { Text("Payment Instructions") }, minLines = 2, modifier = Modifier.fillMaxWidth())
                                }
                            }
                        }
                        item {
                            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(14.dp)) {
                                    Text("Free App Publishing Control", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    ToggleLine("Enable Free App Quota", freeAppModeEnabled) { freeAppModeEnabled = it }
                                    OutlinedTextField(
                                        value = defaultFreeAppLimitStr,
                                        onValueChange = { defaultFreeAppLimitStr = it.filter(Char::isDigit) },
                                        label = { Text("Default Free Apps per Developer") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            }
                        }
                        item {
                            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(14.dp)) {
                                    Text("General Store Controls", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    OutlinedTextField(value = storeDesc, onValueChange = { storeDesc = it }, label = { Text("Store Description") }, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = contactEmail, onValueChange = { contactEmail = it }, label = { Text("Contact Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = privacyUrl, onValueChange = { privacyUrl = it }, label = { Text("Privacy Policy URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = termsUrl, onValueChange = { termsUrl = it }, label = { Text("Terms URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    ToggleLine("Maintenance Mode", maintenance) { maintenance = it }
                                    ToggleLine("Registrations Open", regOpen) { regOpen = it }
                                    ToggleLine("Downloads Enabled", dlEnabled) { dlEnabled = it }
                                }
                            }
                        }
                        item {
                            Button(
                                onClick = {
                                    viewModel.saveSettings(
                                        currentSettings.copy(
                                            storeName = storeName,
                                            storeLogoUrl = storeLogoUrl,
                                            storeFaviconUrl = storeFaviconUrl,
                                            primaryColorHex = primaryColorHex,
                                            storeTaglineEn = storeTaglineEn,
                                            storeTaglineUr = storeTaglineUr,
                                            footerText = footerText,
                                            supportWhatsapp = supportWhatsapp,
                                            websiteUrl = websiteUrl,
                                            storeDescription = storeDesc,
                                            contactEmail = contactEmail,
                                            privacyPolicyUrl = privacyUrl,
                                            termsUrl = termsUrl,
                                            maintenanceMode = maintenance,
                                            registrationsOpen = regOpen,
                                            downloadsEnabled = dlEnabled,
                                            developerFeeEnabled = devFeeEnabled,
                                            developerFeeAmount = devFeeAmountStr.toDoubleOrNull() ?: 0.0,
                                            developerFeeCurrency = devFeeCurrency,
                                            developerFeeAccountTitle = devFeeAccountTitle,
                                            developerFeeAccountNumber = devFeeAccountNumber,
                                            developerFeeInstructions = devFeeInstructions,
                                            freeAppModeEnabled = freeAppModeEnabled,
                                            defaultFreeAppLimit = defaultFreeAppLimitStr.toLongOrNull() ?: 0L,
                                        )
                                    )
                                },
                                modifier = Modifier.fillMaxWidth().height(50.dp).testTag("admin_save_settings_button"),
                            ) { Text("Save Branding, Fee & Settings") }
                        }
                        item { Text("Audit Logs (${auditLogs.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
                        items(auditLogs, key = { it.docId }) { log ->
                            Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text("${log.action} • ${log.targetCollection}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                    Text(log.summary, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (rejectTargetApp != null) {
        val target = rejectTargetApp!!
        var reason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { rejectTargetApp = null },
            title = { Text("Reject ${target.appName}") },
            text = { OutlinedTextField(value = reason, onValueChange = { reason = it }, label = { Text("Rejection Reason") }, minLines = 2) },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    onClick = {
                        viewModel.rejectApp(target, reason)
                        rejectTargetApp = null
                    },
                ) { Text(strings.reject) }
            },
            dismissButton = { TextButton(onClick = { rejectTargetApp = null }) { Text(strings.cancel) } },
        )
    }

    if (rejectPaymentDev != null) {
        val targetDev = rejectPaymentDev!!
        var reason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { rejectPaymentDev = null },
            title = { Text("Reject Payment (${targetDev.developerName})") },
            text = { OutlinedTextField(value = reason, onValueChange = { reason = it }, label = { Text("Rejection Reason") }, minLines = 2) },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    onClick = {
                        viewModel.rejectDeveloperPayment(targetDev, reason)
                        rejectPaymentDev = null
                    },
                ) { Text(strings.reject) }
            },
            dismissButton = { TextButton(onClick = { rejectPaymentDev = null }) { Text(strings.cancel) } },
        )
    }

    if (showAddCategoryDialog) {
        val editing = editingCategory
        var nameEn by remember(editing) { mutableStateOf(editing?.nameEn ?: "") }
        var nameUr by remember(editing) { mutableStateOf(editing?.nameUr ?: "") }
        var iconKey by remember(editing) { mutableStateOf(editing?.iconKey ?: "apps") }
        var bannerUrl by remember(editing) { mutableStateOf(editing?.bannerUrl ?: "") }
        var sortOrderStr by remember(editing) { mutableStateOf((editing?.sortOrder ?: categories.size.toLong()).toString()) }
        var active by remember(editing) { mutableStateOf(editing?.active ?: true) }
        val catImagePicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            if (uri != null) {
                viewModel.uploadCatalogImage(uri, "categories", "Category image") { url -> bannerUrl = url }
            }
        }
        AlertDialog(
            onDismissRequest = {
                showAddCategoryDialog = false
                editingCategory = null
            },
            title = { Text(if (editing == null) "Add Category" else "Edit Category") },
            text = {
                Column(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                ) {
                    OutlinedTextField(value = nameEn, onValueChange = { nameEn = it }, label = { Text("English Name *") }, singleLine = true)
                    OutlinedTextField(value = nameUr, onValueChange = { nameUr = it }, label = { Text("Urdu Name") }, singleLine = true)
                    OutlinedTextField(value = iconKey, onValueChange = { iconKey = it }, label = { Text("Icon Key (games, islamic, tools…)") }, singleLine = true)
                    OutlinedTextField(
                        value = sortOrderStr,
                        onValueChange = { sortOrderStr = it.filter(Char::isDigit) },
                        label = { Text("Sort Order") },
                        singleLine = true,
                    )
                    OutlinedButton(
                        enabled = !busy,
                        onClick = {
                            catImagePicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        modifier = Modifier.fillMaxWidth().testTag("admin_upload_category_image_button"),
                    ) {
                        Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Upload Category Image")
                    }
                    OutlinedTextField(value = bannerUrl, onValueChange = { bannerUrl = it }, label = { Text("Category Image HTTPS URL") }, singleLine = true)
                    ToggleLine("Active", active) { active = it }
                }
            },
            confirmButton = {
                Button(enabled = nameEn.isNotBlank() && !busy, onClick = {
                    viewModel.saveCategory(
                        id = editing?.docId,
                        nameEn = nameEn,
                        nameUr = nameUr,
                        iconKey = iconKey,
                        sortOrder = sortOrderStr.toLongOrNull() ?: categories.size.toLong(),
                        active = active,
                        bannerUrl = bannerUrl,
                    )
                    showAddCategoryDialog = false
                    editingCategory = null
                }) { Text(strings.save) }
            },
            dismissButton = {
                TextButton(onClick = {
                    showAddCategoryDialog = false
                    editingCategory = null
                }) { Text(strings.cancel) }
            },
        )
    }

    if (showAddBannerDialog) {
        val editing = editingBanner
        var titleEn by remember(editing) { mutableStateOf(editing?.titleEn ?: "") }
        var titleUr by remember(editing) { mutableStateOf(editing?.titleUr ?: "") }
        var subEn by remember(editing) { mutableStateOf(editing?.subtitleEn ?: "") }
        var subUr by remember(editing) { mutableStateOf(editing?.subtitleUr ?: "") }
        var artwork by remember(editing) { mutableStateOf(editing?.artworkKey ?: "featured") }
        var imageUrl by remember(editing) { mutableStateOf(editing?.imageUrl ?: "") }
        var destType by remember(editing) { mutableStateOf(editing?.destinationType ?: "none") }
        var destId by remember(editing) { mutableStateOf(editing?.destinationId ?: "") }
        var active by remember(editing) { mutableStateOf(editing?.active ?: true) }
        val bannerImagePicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            if (uri != null) {
                viewModel.uploadCatalogImage(uri, "banners", "Banner image") { url -> imageUrl = url }
            }
        }
        val urlInvalid = destType == "url" && destId.isNotBlank() && !destId.trim().startsWith("https://")
        AlertDialog(
            onDismissRequest = {
                showAddBannerDialog = false
                editingBanner = null
            },
            title = { Text(if (editing == null) "Add Promotional Banner" else "Edit Banner") },
            text = {
                Column(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                ) {
                    OutlinedTextField(value = titleEn, onValueChange = { titleEn = it }, label = { Text("Title (English) *") }, singleLine = true)
                    OutlinedTextField(value = titleUr, onValueChange = { titleUr = it }, label = { Text("Title (Urdu)") }, singleLine = true)
                    OutlinedTextField(value = subEn, onValueChange = { subEn = it }, label = { Text("Subtitle (English)") })
                    OutlinedTextField(value = subUr, onValueChange = { subUr = it }, label = { Text("Subtitle (Urdu)") })
                    OutlinedButton(
                        enabled = !busy,
                        onClick = {
                            bannerImagePicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        modifier = Modifier.fillMaxWidth().testTag("admin_upload_banner_image_button"),
                    ) {
                        Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Upload Banner Image")
                    }
                    OutlinedTextField(value = imageUrl, onValueChange = { imageUrl = it }, label = { Text("Banner Image HTTPS URL") }, singleLine = true)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(listOf("featured", "islamic", "games")) { art ->
                            FilterChip(selected = artwork == art, onClick = { artwork = art }, label = { Text(art) })
                        }
                    }
                    Text("Click Destination", style = MaterialTheme.typography.labelMedium)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(listOf("none", "app", "category", "url")) { dt ->
                            FilterChip(selected = destType == dt, onClick = { destType = dt }, label = { Text(dt) })
                        }
                    }
                    if (destType != "none") {
                        OutlinedTextField(
                            value = destId,
                            onValueChange = { destId = it },
                            isError = urlInvalid,
                            label = {
                                Text(
                                    when (destType) {
                                        "url" -> "HTTPS URL"
                                        "category" -> "Category ID"
                                        else -> "App ID"
                                    }
                                )
                            },
                            supportingText = if (urlInvalid) {
                                { Text("Must start with https://") }
                            } else null,
                            singleLine = true,
                        )
                    }
                    ToggleLine("Active", active) { active = it }
                }
            },
            confirmButton = {
                Button(
                    enabled = titleEn.isNotBlank() && !busy && !urlInvalid,
                    onClick = {
                        viewModel.saveBanner(
                            id = editing?.docId,
                            titleEn = titleEn,
                            titleUr = titleUr,
                            subtitleEn = subEn,
                            subtitleUr = subUr.ifBlank { subEn },
                            artworkKey = artwork,
                            destinationType = destType,
                            destinationId = destId,
                            active = active,
                            imageUrl = imageUrl,
                        )
                        showAddBannerDialog = false
                        editingBanner = null
                    },
                ) { Text(strings.save) }
            },
            dismissButton = {
                TextButton(onClick = {
                    showAddBannerDialog = false
                    editingBanner = null
                }) { Text(strings.cancel) }
            },
        )
    }

    if (showPageDialog) {
        val editing = editingPage
        StorePageEditorDialog(
            editing = editing,
            lockSlug = editing != null,
            defaultSortOrder = pages.size.toLong(),
            defaultPlacement = "legal",
            busy = busy,
            onUploadCoverImage = { uri, onUploaded ->
                viewModel.uploadCatalogImage(uri, "pages", "Page cover", onUploaded)
            },
            onDismiss = {
                showPageDialog = false
                editingPage = null
            },
            onSave = { draft ->
                viewModel.saveStorePage(
                    pageId = draft.pageId,
                    slug = draft.slug,
                    titleEn = draft.titleEn,
                    titleUr = draft.titleUr,
                    summaryEn = draft.summaryEn,
                    summaryUr = draft.summaryUr,
                    bodyEn = draft.bodyEn,
                    bodyUr = draft.bodyUr,
                    coverImageUrl = draft.coverImageUrl,
                    externalUrl = draft.externalUrl,
                    placement = draft.placement,
                    showInMenu = draft.showInMenu,
                    sortOrder = draft.sortOrder,
                    active = draft.active,
                )
                showPageDialog = false
                editingPage = null
            },
        )
    }

    deleteConfirmPage?.let { target ->
        StorePageDeleteDialog(
            target = target,
            onDismiss = { deleteConfirmPage = null },
            onConfirm = {
                viewModel.deleteStorePage(target.docId.ifBlank { target.slug })
                deleteConfirmPage = null
            },
        )
    }
}

@Composable
private fun KpiTile(label: String, value: String, modifier: Modifier = Modifier) {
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
private fun ToggleLine(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
