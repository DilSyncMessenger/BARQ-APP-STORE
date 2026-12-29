package com.example.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsNone
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.example.i18n.LocalBarqStrings
import com.example.model.NotificationFilterGroup
import com.example.model.NotificationPreferences
import com.example.model.NotificationType
import com.example.model.StoreNotification
import com.example.model.SystemSettings
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.StatusPill
import java.text.SimpleDateFormat
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationsScreen(
    notifications: List<StoreNotification>,
    readNotificationIds: Set<String> = emptySet(),
    notificationPrefs: NotificationPreferences = NotificationPreferences(),
    onUpdatePrefs: (NotificationPreferences) -> Unit = {},
    onMarkRead: (String) -> Unit = {},
    onMarkAllRead: () -> Unit = {},
    onOpenRelatedApp: (String) -> Unit = {},
    onBack: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    val context = LocalContext.current
    BackHandler(onBack = onBack)

    var selectedFilter by remember { mutableStateOf(NotificationFilterGroup.ALL) }
    var showPrefsDialog by remember { mutableStateOf(false) }

    var hasPostPermission by remember {
        mutableStateOf(
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS,
                ) == PackageManager.PERMISSION_GRANTED
        )
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        hasPostPermission = granted
    }

    val unreadCount = remember(notifications, readNotificationIds) {
        notifications.count { it.docId !in readNotificationIds }
    }

    val filtered = remember(notifications, selectedFilter) {
        if (selectedFilter == NotificationFilterGroup.ALL) {
            notifications
        } else {
            notifications.filter { NotificationType.fromWire(it.type).filterGroup == selectedFilter }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(strings.notifications)
                        if (unreadCount > 0) {
                            Spacer(Modifier.width(8.dp))
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary,
                            ) {
                                Text(
                                    text = "$unreadCount",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onPrimary,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                                )
                            }
                        }
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("notifications_back_button")) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    if (unreadCount > 0) {
                        IconButton(
                            onClick = onMarkAllRead,
                            modifier = Modifier.testTag("notifications_mark_all_read"),
                        ) {
                            Icon(Icons.Rounded.DoneAll, contentDescription = strings.markAllRead)
                        }
                    }
                    IconButton(
                        onClick = { showPrefsDialog = true },
                        modifier = Modifier.testTag("notifications_preferences_button"),
                    ) {
                        Icon(Icons.Rounded.Settings, contentDescription = strings.notificationPreferences)
                    }
                },
            )
        },
    ) { padding ->
        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasPostPermission) {
                item {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("notifications_permission_banner"),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(14.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.NotificationsActive,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(28.dp),
                            )
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = strings.enableNotificationsTitle,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                                Text(
                                    text = strings.enableNotificationsBody,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            Button(
                                onClick = { permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) },
                                modifier = Modifier.testTag("notifications_allow_button"),
                            ) {
                                Text(strings.allowNotifications)
                            }
                        }
                    }
                }
            }

            item {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                ) {
                    NotificationFilterGroup.entries.forEach { group ->
                        FilterChip(
                            selected = selectedFilter == group,
                            onClick = { selectedFilter = group },
                            label = { Text(if (strings.isUrdu) group.labelUr else group.labelEn) },
                            modifier = Modifier.testTag("notif_filter_${group.key}"),
                        )
                    }
                }
            }

            if (filtered.isEmpty()) {
                item {
                    EmptyStateCard(
                        icon = Icons.Rounded.NotificationsNone,
                        title = "You're all caught up",
                        subtitle = "App approvals, updates, security alerts, and announcements appear here.",
                    )
                }
            } else {
                items(filtered, key = { it.docId }) { n ->
                    val isUnread = n.docId !in readNotificationIds
                    val dateText = n.createdAt?.toDate()?.let {
                        SimpleDateFormat("MMM d, HH:mm", Locale.getDefault()).format(it)
                    } ?: ""
                    val hasRelatedApp = n.relatedAppId.isNotBlank()
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = if (isUnread) {
                            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f)
                        } else {
                            MaterialTheme.colorScheme.surface
                        },
                        tonalElevation = if (isUnread) 2.dp else 1.dp,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .clickable {
                                if (isUnread) onMarkRead(n.docId)
                                if (hasRelatedApp) onOpenRelatedApp(n.relatedAppId)
                            }
                            .testTag("notification_item_${n.docId}"),
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (isUnread) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(MaterialTheme.colorScheme.primary),
                                    )
                                    Spacer(Modifier.width(8.dp))
                                }
                                StatusPill(n.type)
                                Spacer(Modifier.weight(1f))
                                Text(
                                    text = dateText,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = n.title,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = if (isUnread) FontWeight.Bold else FontWeight.SemiBold,
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = n.body,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            if (hasRelatedApp) {
                                Spacer(Modifier.height(8.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        imageVector = Icons.Rounded.OpenInNew,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(14.dp),
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = if (strings.isUrdu) "ایپ دیکھیں" else "View app details",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showPrefsDialog) {
        NotificationPreferencesDialog(
            initialPrefs = notificationPrefs,
            onSave = { updated ->
                showPrefsDialog = false
                onUpdatePrefs(updated)
            },
            onDismiss = { showPrefsDialog = false },
        )
    }
}

@Composable
private fun NotificationPreferencesDialog(
    initialPrefs: NotificationPreferences,
    onSave: (NotificationPreferences) -> Unit,
    onDismiss: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    var draft by remember(initialPrefs) { mutableStateOf(initialPrefs.normalized()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(strings.notificationPreferences) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                PrefToggleRow(
                    title = strings.pushNotificationsMaster,
                    subtitle = "Master switch for optional store push alerts",
                    checked = draft.pushEnabled,
                    enabled = true,
                    testTag = "pref_push_enabled",
                    onCheckedChange = { draft = draft.copy(pushEnabled = it) },
                )
                HorizontalDivider()
                PrefToggleRow(
                    title = if (strings.isUrdu) "نئی شائع شدہ ایپس" else "New Apps Published",
                    subtitle = "Alerts when newly reviewed apps go live",
                    checked = draft.newApps,
                    enabled = draft.pushEnabled,
                    testTag = "pref_new_apps",
                    onCheckedChange = { draft = draft.copy(newApps = it) },
                )
                PrefToggleRow(
                    title = if (strings.isUrdu) "ایپ اپ ڈیٹس" else "App Updates Available",
                    subtitle = "Version updates and release notes",
                    checked = draft.appUpdates,
                    enabled = draft.pushEnabled,
                    testTag = "pref_app_updates",
                    onCheckedChange = { draft = draft.copy(appUpdates = it) },
                )
                PrefToggleRow(
                    title = if (strings.isUrdu) "نمایاں ایپس" else "Featured App Announcements",
                    subtitle = "Editorial picks and store spotlights",
                    checked = draft.featuredApps,
                    enabled = draft.pushEnabled,
                    testTag = "pref_featured_apps",
                    onCheckedChange = { draft = draft.copy(featuredApps = it) },
                )
                PrefToggleRow(
                    title = if (strings.isUrdu) "ڈویلپر منظوری کی حیثیت" else "Developer Approval & Status",
                    subtitle = "Account approval or rejection decisions",
                    checked = draft.developerStatus,
                    enabled = draft.pushEnabled,
                    testTag = "pref_dev_status",
                    onCheckedChange = { draft = draft.copy(developerStatus = it) },
                )
                PrefToggleRow(
                    title = if (strings.isUrdu) "ایپ منظوری کی حیثیت" else "App Approval & Rejection",
                    subtitle = "Review results for your submitted apps",
                    checked = draft.appStatus,
                    enabled = draft.pushEnabled,
                    testTag = "pref_app_status",
                    onCheckedChange = { draft = draft.copy(appStatus = it) },
                )
                PrefToggleRow(
                    title = if (strings.isUrdu) "مینٹیننس الرٹس" else "Maintenance Alerts",
                    subtitle = "Scheduled store maintenance notices",
                    checked = draft.maintenanceAlerts,
                    enabled = draft.pushEnabled,
                    testTag = "pref_maintenance",
                    onCheckedChange = { draft = draft.copy(maintenanceAlerts = it) },
                )
                HorizontalDivider()
                PrefToggleRow(
                    title = if (strings.isUrdu) "سیکیورٹی الرٹس (لازمی)" else "Security Alerts (Required)",
                    subtitle = strings.securityAlertsLocked,
                    checked = true,
                    enabled = false,
                    locked = true,
                    testTag = "pref_security_alerts",
                    onCheckedChange = {},
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(draft.normalized()) },
                modifier = Modifier.testTag("notif_prefs_save_button"),
            ) {
                Text(strings.save)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(strings.cancel) }
        },
    )
}

@Composable
private fun PrefToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    enabled: Boolean,
    locked: Boolean = false,
    testTag: String,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.SemiBold,
                )
                if (locked) {
                    Spacer(Modifier.width(6.dp))
                    Icon(
                        imageVector = Icons.Rounded.Lock,
                        contentDescription = "Mandatory",
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(14.dp),
                    )
                }
            }
            Text(
                text = subtitle,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Spacer(Modifier.width(8.dp))
        Switch(
            checked = checked,
            enabled = enabled,
            onCheckedChange = onCheckedChange,
            modifier = Modifier.testTag(testTag),
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LegalComplianceScreen(
    settings: SystemSettings,
    onBack: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    BackHandler(onBack = onBack)

    val sections = listOf(
        "Privacy Policy" to "We collect only essential authentication and marketplace interaction data (Google profile ID, submitted reviews, downloads, favorites, and developer submission metadata). Contact: ${settings.contactEmail}. Policy URL: ${settings.privacyPolicyUrl}",
        "Terms of Service" to "Users download and install third-party Android APK packages at their own discretion via the Android Package Installer. Always verify developer trust before authorizing installation. Terms URL: ${settings.termsUrl}",
        "Developer Agreement" to "All developers must confirm ownership or legal distribution rights before submitting any application. Manipulated APKs, unauthorized clones, or misleading metadata lead to immediate suspension.",
        "Copyright & DMCA Policy" to "Report intellectual property violations via any app's Report action. Super Admin reviews reports and removes infringing listings with immutable audit logs.",
        "Malware & Security Policy" to "Every app submission records SHA-256 checksums, minimum SDK, permissions, and signing certificate details. Zero malware or deceptive behavior is permitted on Barq App Store.",
        "Content Guidelines" to "Reviews, descriptions, icons, and screenshots must remain respectful, accurate, and free of spam or abusive content.",
        "Data Deletion Rights" to "You may remove your profile document at any time via Profile → Delete Account. Audit logs and safety reports remain immutable where required for platform integrity.",
    )

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(strings.legalCompliance) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
    ) { padding ->
        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            items(sections) { (title, body) ->
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(6.dp))
                        Text(body, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}
