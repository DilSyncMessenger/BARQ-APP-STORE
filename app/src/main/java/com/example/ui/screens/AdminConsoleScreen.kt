package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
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
import androidx.compose.material.icons.rounded.Delete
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.SystemSettings
import com.example.ui.components.AppIconAvatar
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.MetricBarChart
import com.example.ui.components.StatusPill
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
    val reviews by viewModel.allReviews.collectAsStateWithLifecycle()
    val reports by viewModel.allReports.collectAsStateWithLifecycle()
    val auditLogs by viewModel.auditLogs.collectAsStateWithLifecycle()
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

    var rejectTargetApp by remember { mutableStateOf<AppListing?>(null) }
    var showAddCategoryDialog by remember { mutableStateOf(false) }
    var showAddBannerDialog by remember { mutableStateOf(false) }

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

                // 2: Developer Management
                2 -> {
                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (devs.isEmpty()) {
                            item { EmptyStateCard(title = "No developer registrations", subtitle = "Submitted developer applications appear here.") }
                        } else {
                            items(devs, key = { it.docId }) { dev ->
                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = MaterialTheme.colorScheme.surface,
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
                                OutlinedButton(onClick = { showAddCategoryDialog = true }) {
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
                                        Text("key: ${cat.iconKey} • order: ${cat.sortOrder}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Switch(
                                        checked = cat.active,
                                        onCheckedChange = { viewModel.saveCategory(cat.docId, cat.nameEn, cat.nameUr, cat.iconKey, cat.sortOrder, it) },
                                    )
                                    IconButton(onClick = { viewModel.deleteCategory(cat.docId) }) {
                                        Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
                                    }
                                }
                            }
                        }
                        item {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Text("Banners (${banners.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                OutlinedButton(onClick = { showAddBannerDialog = true }) {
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
                                        Text(b.subtitleEn, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Switch(
                                        checked = b.active,
                                        onCheckedChange = { viewModel.saveBanner(b.docId, b.titleEn, b.titleUr, b.subtitleEn, b.subtitleUr, b.artworkKey, b.destinationType, b.destinationId, it) },
                                    )
                                    IconButton(onClick = { viewModel.deleteBanner(b.docId) }) {
                                        Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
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

                // 7: System Settings & Audit Logs
                7 -> {
                    var storeName by remember(currentSettings) { mutableStateOf(currentSettings.storeName) }
                    var storeDesc by remember(currentSettings) { mutableStateOf(currentSettings.storeDescription) }
                    var contactEmail by remember(currentSettings) { mutableStateOf(currentSettings.contactEmail) }
                    var privacyUrl by remember(currentSettings) { mutableStateOf(currentSettings.privacyPolicyUrl) }
                    var termsUrl by remember(currentSettings) { mutableStateOf(currentSettings.termsUrl) }
                    var maintenance by remember(currentSettings) { mutableStateOf(currentSettings.maintenanceMode) }
                    var regOpen by remember(currentSettings) { mutableStateOf(currentSettings.registrationsOpen) }
                    var dlEnabled by remember(currentSettings) { mutableStateOf(currentSettings.downloadsEnabled) }

                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedTextField(value = storeName, onValueChange = { storeName = it }, label = { Text("Store Name") }, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = storeDesc, onValueChange = { storeDesc = it }, label = { Text("Store Description") }, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = contactEmail, onValueChange = { contactEmail = it }, label = { Text("Contact Email") }, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = privacyUrl, onValueChange = { privacyUrl = it }, label = { Text("Privacy Policy URL") }, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = termsUrl, onValueChange = { termsUrl = it }, label = { Text("Terms URL") }, modifier = Modifier.fillMaxWidth())
                                ToggleLine("Maintenance Mode", maintenance) { maintenance = it }
                                ToggleLine("Registrations Open", regOpen) { regOpen = it }
                                ToggleLine("Downloads Enabled", dlEnabled) { dlEnabled = it }
                                Button(
                                    onClick = {
                                        viewModel.saveSettings(
                                            currentSettings.copy(
                                                storeName = storeName,
                                                storeDescription = storeDesc,
                                                contactEmail = contactEmail,
                                                privacyPolicyUrl = privacyUrl,
                                                termsUrl = termsUrl,
                                                maintenanceMode = maintenance,
                                                registrationsOpen = regOpen,
                                                downloadsEnabled = dlEnabled,
                                            )
                                        )
                                    },
                                    modifier = Modifier.fillMaxWidth().height(50.dp),
                                ) { Text("Save System Settings") }
                            }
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

    if (showAddCategoryDialog) {
        var nameEn by remember { mutableStateOf("") }
        var nameUr by remember { mutableStateOf("") }
        var iconKey by remember { mutableStateOf("apps") }
        AlertDialog(
            onDismissRequest = { showAddCategoryDialog = false },
            title = { Text("Add Category") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = nameEn, onValueChange = { nameEn = it }, label = { Text("English Name *") })
                    OutlinedTextField(value = nameUr, onValueChange = { nameUr = it }, label = { Text("Urdu Name") })
                    OutlinedTextField(value = iconKey, onValueChange = { iconKey = it }, label = { Text("Icon Key (games, islamic, tools…)") })
                }
            },
            confirmButton = {
                Button(enabled = nameEn.isNotBlank(), onClick = {
                    viewModel.saveCategory(null, nameEn, nameUr, iconKey, categories.size.toLong(), true)
                    showAddCategoryDialog = false
                }) { Text(strings.save) }
            },
            dismissButton = { TextButton(onClick = { showAddCategoryDialog = false }) { Text(strings.cancel) } },
        )
    }

    if (showAddBannerDialog) {
        var titleEn by remember { mutableStateOf("") }
        var titleUr by remember { mutableStateOf("") }
        var subEn by remember { mutableStateOf("") }
        var artwork by remember { mutableStateOf("featured") }
        AlertDialog(
            onDismissRequest = { showAddBannerDialog = false },
            title = { Text("Add Promotional Banner") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = titleEn, onValueChange = { titleEn = it }, label = { Text("Title (English) *") })
                    OutlinedTextField(value = titleUr, onValueChange = { titleUr = it }, label = { Text("Title (Urdu)") })
                    OutlinedTextField(value = subEn, onValueChange = { subEn = it }, label = { Text("Subtitle") })
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(listOf("featured", "islamic", "games")) { art ->
                            FilterChip(selected = artwork == art, onClick = { artwork = art }, label = { Text(art) })
                        }
                    }
                }
            },
            confirmButton = {
                Button(enabled = titleEn.isNotBlank(), onClick = {
                    viewModel.saveBanner(null, titleEn, titleUr, subEn, subEn, artwork, "none", "", true)
                    showAddBannerDialog = false
                }) { Text(strings.save) }
            },
            dismissButton = { TextButton(onClick = { showAddBannerDialog = false }) { Text(strings.cancel) } },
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
