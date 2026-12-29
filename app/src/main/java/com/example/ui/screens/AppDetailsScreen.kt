package com.example.ui.screens

import android.app.Activity
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.BookmarkBorder
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.InstallMobile
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.AppReview
import com.example.ui.components.AppIconAvatar
import com.example.ui.components.formatCount
import com.example.ui.components.formatFileSize
import com.example.data.ApkVerifier
import com.example.data.VerifiedApkReport
import com.example.ui.components.StatusPill
import com.example.ui.theme.Emerald100
import com.example.ui.theme.Emerald900
import com.example.ui.theme.StarGold
import com.example.viewmodel.ActiveDownloadState
import java.text.SimpleDateFormat
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppDetailsScreen(
    app: AppListing,
    currentUserId: String,
    isFavorited: Boolean,
    reviews: List<AppReview>,
    downloadState: ActiveDownloadState?,
    previousDownloadedVersion: Pair<Long, String>? = null,
    hasLocalApk: Boolean,
    isVerifyingApk: Boolean = false,
    canInstallPackages: Boolean,
    onBack: () -> Unit,
    onViewed: () -> Unit,
    onToggleFavorite: () -> Unit,
    onDownloadClick: () -> Unit,
    onPauseDownload: () -> Unit = {},
    onResumeDownload: () -> Unit = {},
    onRetryDownload: () -> Unit = {},
    onCancelDownload: () -> Unit = {},
    onVerifyBeforeInstall: ((VerifiedApkReport) -> Unit, (String) -> Unit) -> Unit = { _, _ -> },
    onCreateInstallerIntent: () -> Result<Intent> = { Result.failure(IllegalStateException("Installer unavailable")) },
    onInstallerResult: (Boolean) -> Unit = {},
    onOpenUnknownSources: () -> Unit,
    onSubmitReview: (Int, String) -> Unit,
    onDeleteReview: (String) -> Unit,
    onReportApp: (String, String) -> Unit,
    onReportReview: (AppReview) -> Unit,
) {
    val strings = LocalBarqStrings.current
    val context = LocalContext.current

    LaunchedEffect(app.docId) { onViewed() }

    BackHandler(onBack = onBack)

    var showInstallDialog by remember { mutableStateOf(false) }
    var verifiedReport by remember { mutableStateOf<VerifiedApkReport?>(null) }
    var verifyError by remember { mutableStateOf<String?>(null) }
    var showReviewDialog by remember { mutableStateOf(false) }
    var showReportDialog by remember { mutableStateOf(false) }
    var pendingDeleteReviewId by remember { mutableStateOf<String?>(null) }

    val installerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        onInstallerResult(result.resultCode == Activity.RESULT_OK)
    }

    val isPublished = ApkVerifier.isPublishedForDownload(app.approvalStatus, app.publicationStatus)
    val hasUpdate = previousDownloadedVersion != null &&
        ApkVerifier.isUpdateAvailable(previousDownloadedVersion.first, app.versionCode)

    val myReview = reviews.firstOrNull { it.userId == currentUserId }
    val computedAvg = if (reviews.isNotEmpty()) reviews.map { it.rating }.average() else app.averageRating
    val displayReviewCount = if (reviews.isNotEmpty()) reviews.size.toLong() else app.reviewCount
    val updatedText = app.updatedAt?.toDate()?.let {
        SimpleDateFormat("MMM d, yyyy", Locale.getDefault()).format(it)
    } ?: "—"

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(app.appName, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("details_back_button")) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(
                        onClick = onToggleFavorite,
                        modifier = Modifier.testTag("details_favorite_button"),
                    ) {
                        Icon(
                            imageVector = if (isFavorited) Icons.Rounded.Bookmark else Icons.Rounded.BookmarkBorder,
                            contentDescription = if (isFavorited) strings.favorited else strings.favorite,
                            tint = if (isFavorited) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                    IconButton(
                        onClick = {
                            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(
                                    Intent.EXTRA_TEXT,
                                    "Check out ${app.appName} (${app.packageName}) on Barq App Store! v${app.versionName}",
                                )
                            }
                            context.startActivity(Intent.createChooser(shareIntent, strings.share))
                        },
                        modifier = Modifier.testTag("details_share_button"),
                    ) {
                        Icon(Icons.Rounded.Share, contentDescription = strings.share)
                    }
                    IconButton(
                        onClick = { showReportDialog = true },
                        modifier = Modifier.testTag("details_report_button"),
                    ) {
                        Icon(Icons.Rounded.Flag, contentDescription = strings.report)
                    }
                },
            )
        },
    ) { padding ->
        LazyColumn(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            // Hero App Header
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    AppIconAvatar(appName = app.appName, iconUrl = app.appIconUrl, size = 80.dp)
                    Spacer(Modifier.width(16.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = app.appName,
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = app.developerName,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Medium,
                        )
                        Text(
                            text = "${app.categoryName} • v${app.versionName}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            // Stats Strip
            item {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surface,
                    tonalElevation = 1.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceEvenly,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 14.dp),
                    ) {
                        StatCell(
                            value = if (computedAvg > 0) String.format(Locale.US, "%.1f ★", computedAvg) else "New",
                            label = "$displayReviewCount ${strings.reviews}",
                        )
                        StatCell(value = formatCount(app.totalDownloads), label = strings.downloads)
                        StatCell(value = formatFileSize(app.fileSize), label = strings.size)
                        StatCell(value = "API ${app.minimumSdk}+", label = strings.minAndroid)
                    }
                }
            }

            // Update Available banner when user previously downloaded an older version
            if (hasUpdate && previousDownloadedVersion != null) {
                item {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Emerald100.copy(alpha = 0.72f),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(14.dp),
                        ) {
                            Icon(Icons.Rounded.SystemUpdate, contentDescription = null, tint = Emerald900)
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(strings.updateAvailable, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = Emerald900)
                                Text(
                                    text = "${strings.currentVersionLabel}: v${previousDownloadedVersion.second} → ${strings.newVersionLabel}: v${app.versionName}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Emerald900,
                                )
                            }
                        }
                    }
                }
            }

            // Download / Pause / Resume / Retry / Cancel / Install Action Block
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (downloadState != null && (downloadState.isDownloading || downloadState.isPaused)) {
                        LinearProgressIndicator(
                            progress = { downloadState.progress.coerceIn(0f, 1f) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(RoundedCornerShape(4.dp)),
                        )
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                            val totalText = if (downloadState.totalBytes > 0L) " / ${formatFileSize(downloadState.totalBytes)}" else ""
                            Text(
                                text = "${(downloadState.progress * 100).toInt()}% • ${formatFileSize(downloadState.bytesRead)}$totalText",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.weight(1f),
                            )
                            StatusPill(downloadState.status.wireValue)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        when {
                            downloadState?.isDownloading == true -> {
                                OutlinedButton(
                                    onClick = onPauseDownload,
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(50.dp)
                                        .testTag("details_pause_button"),
                                ) {
                                    Icon(Icons.Rounded.Pause, contentDescription = null, modifier = Modifier.size(20.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text(strings.pause)
                                }
                                OutlinedButton(
                                    onClick = onCancelDownload,
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .height(50.dp)
                                        .testTag("details_cancel_button"),
                                ) {
                                    Icon(Icons.Rounded.Close, contentDescription = strings.cancel, modifier = Modifier.size(20.dp))
                                }
                            }
                            downloadState?.isPaused == true -> {
                                Button(
                                    onClick = onResumeDownload,
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(50.dp)
                                        .testTag("details_resume_button"),
                                ) {
                                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(20.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text(strings.resume)
                                }
                                OutlinedButton(
                                    onClick = onCancelDownload,
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .height(50.dp)
                                        .testTag("details_cancel_button"),
                                ) {
                                    Icon(Icons.Rounded.Close, contentDescription = strings.cancel, modifier = Modifier.size(20.dp))
                                }
                            }
                            hasLocalApk || !downloadState?.completedFilePath.isNullOrBlank() -> {
                                Button(
                                    enabled = !isVerifyingApk,
                                    onClick = {
                                        verifyError = null
                                        onVerifyBeforeInstall(
                                            { report ->
                                                verifiedReport = report
                                                showInstallDialog = true
                                            },
                                            { errMsg ->
                                                verifyError = errMsg
                                            },
                                        )
                                    },
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(50.dp)
                                        .testTag("details_install_button"),
                                ) {
                                    Icon(Icons.Rounded.InstallMobile, contentDescription = null, modifier = Modifier.size(20.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text(if (isVerifyingApk) strings.verifyingApk else strings.install)
                                }
                            }
                            downloadState?.isFailed == true || downloadState?.isCancelled == true -> {
                                Button(
                                    enabled = isPublished,
                                    onClick = onRetryDownload,
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(50.dp)
                                        .testTag("details_retry_button"),
                                ) {
                                    Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(20.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text(strings.retry)
                                }
                            }
                            else -> {
                                Button(
                                    onClick = onDownloadClick,
                                    enabled = isPublished,
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(50.dp)
                                        .testTag("details_download_button"),
                                ) {
                                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(20.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text(if (hasUpdate) strings.downloadUpdate else strings.download)
                                }
                            }
                        }
                    }
                    if (!isPublished) {
                        Text(
                            text = "Downloads are blocked for unpublished, rejected, or suspended applications.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                    if (!verifyError.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.errorContainer,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = verifyError!!,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                modifier = Modifier.padding(12.dp),
                            )
                        }
                    }
                    // Labeled quick actions for discoverability (Save, Share, Report)
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        OutlinedButton(
                            onClick = onToggleFavorite,
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("details_quick_save_button"),
                        ) {
                            Icon(
                                imageVector = if (isFavorited) Icons.Rounded.Bookmark else Icons.Rounded.BookmarkBorder,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = if (isFavorited) strings.favorited else strings.favorite,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(
                                        Intent.EXTRA_TEXT,
                                        "Check out ${app.appName} (${app.packageName}) on Barq App Store! v${app.versionName}",
                                    )
                                }
                                context.startActivity(Intent.createChooser(shareIntent, strings.share))
                            },
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("details_quick_share_button"),
                        ) {
                            Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(strings.share, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        OutlinedButton(
                            onClick = { showReportDialog = true },
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("details_quick_report_button"),
                        ) {
                            Icon(Icons.Rounded.Flag, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(strings.report, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    if (!downloadState?.error.isNullOrBlank()) {
                        Text(
                            text = downloadState!!.error!!,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                    if (app.apkSha256.isNotBlank()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Emerald100.copy(alpha = 0.65f),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            ) {
                                Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = Emerald900, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = "${strings.sha256Verified}: ${app.apkSha256.take(16)}…",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Emerald900,
                                )
                            }
                        }
                    }
                }
            }

            // Screenshots Carousel
            if (app.screenshots.isNotEmpty()) {
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(app.screenshots) { url ->
                            AsyncImage(
                                model = url,
                                contentDescription = "${app.appName} screenshot",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .width(190.dp)
                                    .height(310.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant),
                            )
                        }
                    }
                }
            }

            // What's New
            if (app.whatsNew.isNotBlank()) {
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(strings.whatsNew, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(6.dp))
                            Text(app.whatsNew, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }

            // About this app
            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(strings.aboutApp, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(6.dp))
                        Text(app.shortDescription, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                        Spacer(Modifier.height(6.dp))
                        Text(app.fullDescription, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }

            // Technical & Security Info
            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.Security, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Spacer(Modifier.width(8.dp))
                            Text(strings.appInfo, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        }
                        InfoLine("Package", app.packageName)
                        InfoLine(strings.version, "${app.versionName} (${app.versionCode})")
                        InfoLine(strings.updated, updatedText)
                        InfoLine(strings.minAndroid, "API ${app.minimumSdk}+")
                        if (app.privacyPolicyUrl.isNotBlank()) {
                            val isHttps = app.privacyPolicyUrl.startsWith("https://")
                            InfoLine(
                                label = strings.privacyPolicy,
                                value = if (isHttps) app.privacyPolicyUrl else app.privacyPolicyUrl,
                                isLink = isHttps,
                                onClick = if (isHttps) {
                                    {
                                        runCatching {
                                            context.startActivity(
                                                Intent(Intent.ACTION_VIEW, Uri.parse(app.privacyPolicyUrl))
                                            )
                                        }
                                    }
                                } else null,
                            )
                        }
                        if (app.supportEmail.isNotBlank()) InfoLine(strings.developerContact, app.supportEmail)
                        if (app.apkSha256.isNotBlank()) InfoLine(strings.sha256Label, app.apkSha256)
                        if (app.permissionsList.isNotEmpty()) {
                            HorizontalDivider()
                            Text(strings.permissions, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                            app.permissionsList.forEach { perm ->
                                Text(
                                    text = "• ${perm.substringAfterLast('.')}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }

            // Ratings & Reviews
            item {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "${strings.ratings} (${reviews.size})",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedButton(
                        onClick = { showReviewDialog = true },
                        modifier = Modifier.testTag("details_write_review_button"),
                    ) {
                        Text(if (myReview != null) strings.updateReview else strings.writeReview)
                    }
                }
            }

            if (reviews.isEmpty()) {
                item {
                    Text(
                        text = "No reviews yet. Be the first to rate this application.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            } else {
                items(reviews, key = { it.docId }) { review ->
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = review.userName,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.weight(1f),
                                )
                                Row {
                                    repeat(5) { i ->
                                        Icon(
                                            imageVector = if (i < review.rating) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                                            contentDescription = null,
                                            tint = StarGold,
                                            modifier = Modifier.size(16.dp),
                                        )
                                    }
                                }
                                if (review.userId == currentUserId) {
                                    IconButton(
                                        onClick = { pendingDeleteReviewId = review.docId },
                                        modifier = Modifier.testTag("details_delete_review_button"),
                                    ) {
                                        Icon(Icons.Rounded.Delete, contentDescription = strings.deleteReview, modifier = Modifier.size(18.dp))
                                    }
                                } else {
                                    IconButton(onClick = { onReportReview(review) }) {
                                        Icon(Icons.Rounded.Flag, contentDescription = strings.report, modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                            if (review.comment.isNotBlank()) {
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = review.comment,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }

    // Install Confirmation Dialog (Explicit User Consent + Pre-Install Verification Report)
    if (showInstallDialog) {
        val report = verifiedReport
        AlertDialog(
            onDismissRequest = { showInstallDialog = false },
            icon = { Icon(Icons.Rounded.InstallMobile, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
            title = { Text(strings.apkInstallWarningTitle) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(strings.apkInstallWarningBody)
                    if (report != null) {
                        HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                        InfoLine("Package", report.packageName)
                        InfoLine(strings.version, "${report.versionName} (${report.versionCode})")
                        InfoLine(strings.minAndroid, "API ${report.minSdk}+ (Compatible)")
                        InfoLine(
                            "SHA-256",
                            if (report.sha256Verified) "Verified (${report.sha256.take(12)}…)" else report.sha256.take(16) + "…",
                        )
                        if (report.signingCertFingerprint.isNotBlank()) {
                            InfoLine(
                                "Signing Cert",
                                if (report.signingCertVerified) "Verified (${report.signingCertFingerprint.take(12)}…)"
                                else report.signingCertFingerprint.take(16) + "…",
                            )
                        }
                        if (report.isUpdate && report.installedVersionCode != null) {
                            Text(
                                text = "Verified update from versionCode ${report.installedVersionCode} → ${report.versionCode}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                    if (!canInstallPackages) {
                        Text(
                            text = "Note: Android requires you to enable \"Install unknown apps\" permission for Barq App Store before launching the installer.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    showInstallDialog = false
                    if (!canInstallPackages) {
                        onOpenUnknownSources()
                    } else {
                        onCreateInstallerIntent()
                            .onSuccess { intent ->
                                runCatching { installerLauncher.launch(intent) }
                                    .onFailure { err -> verifyError = err.localizedMessage ?: "Failed to open installer." }
                            }
                            .onFailure { err ->
                                verifyError = err.localizedMessage ?: "APK not found."
                            }
                    }
                }) {
                    Text(if (!canInstallPackages) "Open Permission Settings" else strings.proceedInstall)
                }
            },
            dismissButton = {
                TextButton(onClick = { showInstallDialog = false }) { Text(strings.cancel) }
            },
        )
    }

    // Review Dialog
    if (showReviewDialog) {
        var rating by remember { mutableIntStateOf(myReview?.rating?.toInt() ?: 5) }
        var comment by remember { mutableStateOf(myReview?.comment ?: "") }
        AlertDialog(
            onDismissRequest = { showReviewDialog = false },
            title = { Text(if (myReview != null) strings.updateReview else strings.writeReview) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(horizontalArrangement = Arrangement.Center, modifier = Modifier.fillMaxWidth()) {
                        (1..5).forEach { star ->
                            Icon(
                                imageVector = if (star <= rating) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                                contentDescription = "$star stars",
                                tint = StarGold,
                                modifier = Modifier
                                    .size(48.dp)
                                    .clickable { rating = star }
                                    .padding(6.dp),
                            )
                        }
                    }
                    OutlinedTextField(
                        value = comment,
                        onValueChange = { comment = it },
                        label = { Text("Share your experience") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    showReviewDialog = false
                    onSubmitReview(rating, comment)
                }) { Text(strings.submit) }
            },
            dismissButton = {
                TextButton(onClick = { showReviewDialog = false }) { Text(strings.cancel) }
            },
        )
    }

    // Report App Dialog
    if (showReportDialog) {
        val reasons = listOf(
            "malware" to "Malware",
            "fake_app" to "Fake App",
            "copyright" to "Copyright",
            "misleading" to "Misleading",
            "suspicious_permissions" to "Permissions",
            "broken_download" to "Broken Link",
        )
        var selectedReason by remember { mutableStateOf("malware") }
        var details by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showReportDialog = false },
            title = { Text("${strings.report}: ${app.appName}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(reasons) { (key, label) ->
                            FilterChip(
                                selected = selectedReason == key,
                                onClick = { selectedReason = key },
                                label = { Text(label) },
                            )
                        }
                    }
                    OutlinedTextField(
                        value = details,
                        onValueChange = { details = it },
                        label = { Text("Describe the issue") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = details.trim().length >= 3,
                    onClick = {
                        showReportDialog = false
                        onReportApp(selectedReason, details)
                    },
                ) { Text(strings.submit) }
            },
            dismissButton = {
                TextButton(onClick = { showReportDialog = false }) { Text(strings.cancel) }
            },
        )
    }
    // Delete Review Confirmation Dialog
    if (pendingDeleteReviewId != null) {
        val targetId = pendingDeleteReviewId!!
        AlertDialog(
            onDismissRequest = { pendingDeleteReviewId = null },
            title = { Text(strings.deleteReviewConfirmTitle) },
            text = { Text(strings.deleteReviewConfirmBody) },
            confirmButton = {
                Button(
                    onClick = {
                        pendingDeleteReviewId = null
                        onDeleteReview(targetId)
                    },
                ) { Text(strings.delete) }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeleteReviewId = null }) { Text(strings.cancel) }
            },
        )
    }
}

@Composable
private fun StatCell(value: String, label: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun InfoLine(
    label: String,
    value: String,
    isLink: Boolean = false,
    onClick: (() -> Unit)? = null,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(
                if (onClick != null) {
                    Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(onClick = onClick)
                        .padding(vertical = 4.dp)
                } else Modifier
            ),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.width(120.dp),
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall.copy(
                textDecoration = if (isLink) TextDecoration.Underline else TextDecoration.None,
            ),
            color = if (isLink) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.weight(1f),
        )
    }
}
