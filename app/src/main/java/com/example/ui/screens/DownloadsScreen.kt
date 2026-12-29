package com.example.ui.screens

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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Storage
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.DownloadStatus
import com.example.data.StorageSummary
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.DownloadRecord
import com.example.model.FavoriteApp
import com.example.ui.components.AppIconAvatar
import com.example.ui.components.AppRowCard
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.OfflineBanner
import com.example.ui.components.StatusPill
import com.example.ui.components.formatFileSize
import com.example.viewmodel.ActiveDownloadState
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun DownloadsScreen(
    downloads: List<DownloadRecord>,
    favorites: List<FavoriteApp>,
    recentlyViewedIds: List<String>,
    publishedApps: List<AppListing>,
    activeDownloads: Map<String, ActiveDownloadState>,
    storageSummary: StorageSummary = StorageSummary(0L, 0L, 0),
    isOnline: Boolean = true,
    onAppClick: (AppListing) -> Unit,
    onInstallClick: (AppListing) -> Unit,
    onPauseDownload: (String) -> Unit = {},
    onResumeDownload: (AppListing) -> Unit = {},
    onRetryDownload: (AppListing) -> Unit = {},
    onCancelDownload: (String) -> Unit = {},
    onDeleteLocalApk: (String, Long) -> Unit = { _, _ -> },
    onCleanupStorage: () -> Unit = {},
    onDownloadUpdate: (AppListing) -> Unit = {},
) {
    val strings = LocalBarqStrings.current
    var selectedTab by remember { mutableIntStateOf(0) }
    val dateFormatter = remember { SimpleDateFormat("MMM d, yyyy • HH:mm", Locale.getDefault()) }

    val appMap = remember(publishedApps) { publishedApps.associateBy { it.docId } }
    val favoriteAppsList = favorites.mapNotNull { appMap[it.appId] }
    val recentAppsList = recentlyViewedIds.mapNotNull { appMap[it] }
    val updatesAvailable = downloads.mapNotNull { dl ->
        val latest = appMap[dl.appId] ?: return@mapNotNull null
        if (latest.versionCode > dl.versionCode) latest to dl else null
    }.distinctBy { it.first.docId }

    val tabs = listOf(
        "${strings.downloadHistory} (${downloads.size})",
        "${strings.favoriteApps} (${favoriteAppsList.size})",
        "${strings.recentlyViewed} (${recentAppsList.size})",
        "${strings.availableUpdates} (${updatesAvailable.size})",
    )

    Column(modifier = Modifier.fillMaxSize()) {
        Text(
            text = strings.myLibrary,
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
        )
        if (!isOnline) {
            OfflineBanner(
                message = strings.offlineBanner,
                modifier = Modifier.padding(bottom = 8.dp),
            )
        }
        PrimaryScrollableTabRow(selectedTabIndex = selectedTab) {
            tabs.forEachIndexed { idx, label ->
                Tab(
                    selected = selectedTab == idx,
                    onClick = { selectedTab = idx },
                    text = { Text(label) },
                )
            }
        }
        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            // Device Storage Summary Card on Downloads tab
            if (selectedTab == 0) {
                item {
                    StorageSummaryCard(
                        summary = storageSummary,
                        onCleanup = onCleanupStorage,
                    )
                }
            }

            // Live Queue Cards (Waiting, Downloading, Paused, Failed, Cancelled)
            val liveQueue = activeDownloads.values
                .filter { !it.isCompleted }
                .sortedByDescending { it.updatedAtMs }
            if (liveQueue.isNotEmpty()) {
                items(liveQueue, key = { "live_${it.appId}" }) { state ->
                    val app = appMap[state.appId]
                    ActiveDownloadCard(
                        state = state,
                        formattedDate = dateFormatter.format(Date(state.updatedAtMs)),
                        onPause = { onPauseDownload(state.appId) },
                        onResume = { if (app != null) onResumeDownload(app) },
                        onRetry = { if (app != null) onRetryDownload(app) },
                        onCancel = { onCancelDownload(state.appId) },
                    )
                }
            }

            when (selectedTab) {
                0 -> {
                    if (downloads.isEmpty() && liveQueue.isEmpty()) {
                        item {
                            EmptyStateCard(
                                icon = Icons.Rounded.Download,
                                title = strings.emptyDownloadsTitle,
                                subtitle = strings.emptyDownloadsSubtitle,
                            )
                        }
                    } else {
                        items(downloads, key = { it.docId }) { dl ->
                            val matchingApp = appMap[dl.appId]
                            val dlDate = (dl.updatedAt ?: dl.createdAt)?.toDate()?.let { dateFormatter.format(it) } ?: "—"
                            val statusEnum = DownloadStatus.fromWire(dl.status)
                            val sizeText = when {
                                dl.bytesDownloaded > 0L && dl.fileSize > 0L && dl.bytesDownloaded < dl.fileSize ->
                                    "${formatFileSize(dl.bytesDownloaded)} / ${formatFileSize(dl.fileSize)}"
                                dl.fileSize > 0L -> formatFileSize(dl.fileSize)
                                else -> formatFileSize(dl.bytesDownloaded)
                            }
                            Surface(
                                shape = RoundedCornerShape(18.dp),
                                color = MaterialTheme.colorScheme.surface,
                                tonalElevation = 1.dp,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        AppIconAvatar(appName = dl.appName, iconUrl = dl.appIconUrl, size = 50.dp)
                                        Spacer(Modifier.width(12.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = dl.appName,
                                                style = MaterialTheme.typography.titleSmall,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                            Text(
                                                text = "v${dl.versionName} • $sizeText",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                            Text(
                                                text = dlDate,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                            Spacer(Modifier.height(6.dp))
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                StatusPill(dl.status)
                                                if (dl.sha256Verified) StatusPill("verified")
                                            }
                                        }
                                    }
                                    if (dl.errorMessage.isNotBlank() && (statusEnum == DownloadStatus.FAILED || statusEnum == DownloadStatus.CANCELLED)) {
                                        Spacer(Modifier.height(6.dp))
                                        Text(
                                            text = dl.errorMessage,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.error,
                                        )
                                    }
                                    Spacer(Modifier.height(8.dp))
                                    Row(
                                        horizontalArrangement = Arrangement.End,
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        if (statusEnum == DownloadStatus.COMPLETED || statusEnum == DownloadStatus.INSTALLED) {
                                            TextButton(
                                                onClick = { onDeleteLocalApk(dl.appId, dl.versionCode) },
                                                modifier = Modifier.testTag("download_delete_${dl.appId}"),
                                            ) {
                                                Icon(Icons.Rounded.DeleteOutline, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text(strings.delete)
                                            }
                                        }
                                        if (matchingApp != null && (statusEnum == DownloadStatus.FAILED || statusEnum == DownloadStatus.CANCELLED || statusEnum == DownloadStatus.PAUSED)) {
                                            TextButton(
                                                onClick = { onRetryDownload(matchingApp) },
                                                modifier = Modifier.testTag("download_retry_${dl.appId}"),
                                            ) {
                                                Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text(strings.retry)
                                            }
                                        }
                                        if (matchingApp != null) {
                                            TextButton(
                                                onClick = { onInstallClick(matchingApp) },
                                                modifier = Modifier.testTag("download_open_${dl.appId}"),
                                            ) {
                                                Text(if (statusEnum == DownloadStatus.COMPLETED) strings.install else strings.open)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                1 -> {
                    if (favoriteAppsList.isEmpty()) {
                        item {
                            EmptyStateCard(
                                icon = Icons.Rounded.Bookmark,
                                title = strings.emptyFavoritesTitle,
                                subtitle = strings.emptyFavoritesSubtitle,
                            )
                        }
                    } else {
                        items(favoriteAppsList, key = { it.docId }) { app ->
                            AppRowCard(app = app, onClick = { onAppClick(app) })
                        }
                    }
                }
                2 -> {
                    if (recentAppsList.isEmpty()) {
                        item {
                            EmptyStateCard(
                                icon = Icons.Rounded.History,
                                title = "No recently viewed apps",
                                subtitle = "Apps you inspect in the marketplace will appear here.",
                            )
                        }
                    } else {
                        items(recentAppsList, key = { it.docId }) { app ->
                            AppRowCard(app = app, onClick = { onAppClick(app) })
                        }
                    }
                }
                3 -> {
                    if (updatesAvailable.isEmpty()) {
                        item {
                            EmptyStateCard(
                                icon = Icons.Rounded.SystemUpdate,
                                title = "All downloaded apps are up to date",
                                subtitle = "New approved versions released by developers will appear here.",
                            )
                        }
                    } else {
                        items(updatesAvailable, key = { it.first.docId }) { (latest, oldDl) ->
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = MaterialTheme.colorScheme.surface,
                                tonalElevation = 2.dp,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.padding(14.dp),
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        AppIconAvatar(appName = latest.appName, iconUrl = latest.appIconUrl, size = 52.dp)
                                        Spacer(Modifier.width(12.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            StatusPill(strings.updateAvailable)
                                            Spacer(Modifier.height(4.dp))
                                            Text(latest.appName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                            Text(
                                                text = "${strings.currentVersionLabel}: v${oldDl.versionName} → ${strings.newVersionLabel}: v${latest.versionName}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.primary,
                                            )
                                        }
                                    }
                                    if (latest.whatsNew.isNotBlank()) {
                                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Text(strings.whatsNew, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                                            Text(
                                                text = latest.whatsNew,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 3,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                        }
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                        OutlinedButton(
                                            onClick = { onAppClick(latest) },
                                            modifier = Modifier.weight(1f),
                                        ) {
                                            Text(strings.appInfo)
                                        }
                                        Button(
                                            onClick = { onDownloadUpdate(latest) },
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("update_download_${latest.docId}"),
                                        ) {
                                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text(strings.downloadUpdate)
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
}

@Composable
private fun StorageSummaryCard(
    summary: StorageSummary,
    onCleanup: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 1.dp,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("storage_summary_card"),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(14.dp),
        ) {
            Icon(
                imageVector = Icons.Rounded.Storage,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(26.dp),
            )
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(strings.storageTitle, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(
                    text = "Available: ${formatFileSize(summary.availableBytes)} • APKs: ${formatFileSize(summary.usedByDownloadsBytes)} (${summary.cachedFileCount})",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (summary.usedByDownloadsBytes > 0L) {
                TextButton(
                    onClick = onCleanup,
                    modifier = Modifier.testTag("storage_cleanup_button"),
                ) {
                    Text(strings.cleanUp)
                }
            }
        }
    }
}

@Composable
private fun ActiveDownloadCard(
    state: ActiveDownloadState,
    formattedDate: String,
    onPause: () -> Unit,
    onResume: () -> Unit,
    onRetry: () -> Unit,
    onCancel: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    val sizeLabel = if (state.totalBytes > 0L) {
        "${formatFileSize(state.bytesRead)} / ${formatFileSize(state.totalBytes)}"
    } else {
        formatFileSize(state.bytesRead)
    }
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.42f),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("active_download_card_${state.appId}"),
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AppIconAvatar(appName = state.appName.ifBlank { state.appId }, iconUrl = state.appIconUrl, size = 44.dp)
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = state.appName.ifBlank { state.appId },
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = "v${state.versionName} • $formattedDate",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                StatusPill(state.status.wireValue)
            }
            Spacer(Modifier.height(10.dp))
            LinearProgressIndicator(
                progress = { state.progress.coerceIn(0f, 1f) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(7.dp)
                    .clip(RoundedCornerShape(4.dp)),
            )
            Spacer(Modifier.height(6.dp))
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "${(state.progress * 100).toInt()}% • $sizeLabel",
                    style = MaterialTheme.typography.labelSmall,
                    modifier = Modifier.weight(1f),
                )
                if (state.isDownloading) {
                    IconButton(onClick = onPause, modifier = Modifier.testTag("pause_download_${state.appId}")) {
                        Icon(Icons.Rounded.Pause, contentDescription = strings.pause)
                    }
                    IconButton(onClick = onCancel, modifier = Modifier.testTag("cancel_download_${state.appId}")) {
                        Icon(Icons.Rounded.Close, contentDescription = strings.cancel)
                    }
                } else if (state.isPaused) {
                    IconButton(onClick = onResume, modifier = Modifier.testTag("resume_download_${state.appId}")) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = strings.resume)
                    }
                    IconButton(onClick = onCancel, modifier = Modifier.testTag("cancel_download_${state.appId}")) {
                        Icon(Icons.Rounded.Close, contentDescription = strings.cancel)
                    }
                } else if (state.isFailed || state.isCancelled) {
                    IconButton(onClick = onRetry, modifier = Modifier.testTag("retry_download_${state.appId}")) {
                        Icon(Icons.Rounded.Refresh, contentDescription = strings.retry)
                    }
                }
            }
            if (!state.error.isNullOrBlank()) {
                Text(
                    text = state.error,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }
        }
    }
}
