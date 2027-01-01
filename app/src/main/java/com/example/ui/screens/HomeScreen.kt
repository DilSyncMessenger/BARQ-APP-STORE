package com.example.ui.screens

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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.StoreBanner
import com.example.model.StoreCategory
import com.example.model.StorePageRecord
import com.example.model.SystemSettings
import com.example.model.UiState
import com.example.ui.components.AppCompactTile
import com.example.ui.components.AppRowCard
import com.example.ui.components.BarqBrandBadge
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.OfflineBanner
import com.example.ui.components.SectionHeader
import com.example.ui.components.bannerDrawableFor
import com.example.ui.components.categoryIconFor
import com.example.ui.theme.AmberContainerLight
import com.example.ui.theme.AmberWarning
import com.example.ui.theme.Emerald950

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    appsState: UiState<List<AppListing>>,
    categoriesState: UiState<List<StoreCategory>>,
    banners: List<StoreBanner>,
    settings: SystemSettings,
    notificationCount: Int,
    isAdmin: Boolean,
    isOnline: Boolean = true,
    isRefreshing: Boolean = false,
    onRefresh: () -> Unit = {},
    onSearchClick: () -> Unit,
    onNotificationsClick: () -> Unit,
    onAppClick: (AppListing) -> Unit,
    onCategoryClick: (StoreCategory) -> Unit,
    onSeeAllApps: () -> Unit,
    onOpenAdminConsole: () -> Unit,
    pages: List<StorePageRecord> = emptyList(),
    onPageClick: (StorePageRecord) -> Unit = {},
) {
    val strings = LocalBarqStrings.current
    val uriHandler = LocalUriHandler.current
    val apps = (appsState as? UiState.Success)?.data ?: emptyList()
    val categories = (categoriesState as? UiState.Success)?.data ?: emptyList()

    val featured = apps.filter { it.featured }.ifEmpty { apps.take(6) }
    val trending = apps.filter { it.trending }.ifEmpty { apps.sortedByDescending { it.totalDownloads }.take(8) }
    val popular = apps.sortedByDescending { it.averageRating * 10.0 + it.totalDownloads.coerceAtMost(500L) }.take(8)
    val topDownloaded = apps.sortedByDescending { it.totalDownloads }.take(5)
    val latest = apps.sortedByDescending { it.createdAt?.seconds ?: 0L }.take(6)
    val recentlyUpdated = apps.sortedByDescending { it.updatedAt?.seconds ?: 0L }.take(6)
    val recommended = apps.filter { it.recommended }.ifEmpty { apps.sortedByDescending { it.averageRating }.take(6) }

    // Fallback editorial banner list when admin hasn't seeded banners yet
    val displayBanners = banners.ifEmpty {
        listOf(
            StoreBanner(
                docId = "default_featured",
                titleEn = "Barq Verified Marketplace",
                titleUr = "برق تصدیق شدہ مارکیٹ پلیس",
                subtitleEn = "Explore reviewed Android apps & games with SHA-256 verification",
                subtitleUr = "SHA-256 تصدیق شدہ اینڈرائیڈ ایپس اور گیمز دریافت کریں",
                artworkKey = "featured",
            ),
            StoreBanner(
                docId = "default_islamic",
                titleEn = "Islamic Essentials",
                titleUr = "اسلامی ایپس",
                subtitleEn = "Curated community apps reviewed before publication",
                subtitleUr = "اشاعت سے قبل جانچی گئی منتخب کمیونٹی ایپس",
                artworkKey = "islamic",
            ),
            StoreBanner(
                docId = "default_games",
                titleEn = "Top Mobile Games",
                titleUr = "مقبول موبائل گیمز",
                subtitleEn = "Smooth direct downloads and transparent version history",
                subtitleUr = "تیز ڈاؤن لوڈ اور واضح ورژن ہسٹری",
                artworkKey = "games",
            ),
        )
    }

    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = onRefresh,
        modifier = Modifier.fillMaxSize(),
    ) {
    LazyColumn(
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        // Brand Header
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
            ) {
                BarqBrandBadge(size = 38.dp, logoUrl = settings.storeLogoUrl)
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = settings.storeName.ifBlank { strings.appName },
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    val dynamicTagline = if (strings.isUrdu) {
                        settings.storeTaglineUr.ifBlank { settings.storeTaglineEn }
                    } else {
                        settings.storeTaglineEn
                    }
                    Text(
                        text = dynamicTagline.ifBlank { strings.tagline },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(
                    onClick = onNotificationsClick,
                    modifier = Modifier.testTag("home_notifications_button"),
                ) {
                    BadgedBox(
                        badge = {
                            if (notificationCount > 0) {
                                Badge { Text(notificationCount.coerceAtMost(99).toString()) }
                            }
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Notifications,
                            contentDescription = strings.notifications,
                        )
                    }
                }
            }
        }

        // Offline Banner
        if (!isOnline) {
            item {
                OfflineBanner(
                    message = strings.offlineBanner,
                    modifier = Modifier.testTag("home_offline_banner"),
                )
            }
        }

        // Maintenance Banner
        if (settings.maintenanceMode) {
            item {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = AmberContainerLight,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(14.dp),
                    ) {
                        Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = AmberWarning)
                        Spacer(Modifier.width(10.dp))
                        Text(
                            text = strings.maintenanceBanner,
                            style = MaterialTheme.typography.bodySmall,
                            color = Emerald950,
                        )
                    }
                }
            }
        }

        // Search Bar Trigger
        item {
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 2.dp,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .height(52.dp)
                    .clickable(onClick = onSearchClick)
                    .testTag("home_search_bar"),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(horizontal = 16.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Search,
                        contentDescription = strings.searchTitle,
                        tint = MaterialTheme.colorScheme.primary,
                    )
                    Spacer(Modifier.width(12.dp))
                    Text(
                        text = strings.searchHint,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        // Promotional Banner Carousel
        item {
            val pagerState = rememberPagerState(pageCount = { displayBanners.size })
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                HorizontalPager(
                    state = pagerState,
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    pageSpacing = 12.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) { idx ->
                    val banner = displayBanners[idx]
                    val resId = bannerDrawableFor(banner.artworkKey)
                    val previewPainter = if (LocalInspectionMode.current) painterResource(resId) else null
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(168.dp)
                            .clip(RoundedCornerShape(24.dp))
                            .clickable {
                                when {
                                    banner.destinationType == "category" && banner.destinationId.isNotBlank() -> {
                                        categories.firstOrNull { it.docId == banner.destinationId }?.let(onCategoryClick)
                                    }
                                    banner.destinationType == "app" && banner.destinationId.isNotBlank() -> {
                                        apps.firstOrNull { it.docId == banner.destinationId }?.let(onAppClick)
                                    }
                                    banner.destinationType == "url" && banner.destinationId.startsWith("https://") -> {
                                        runCatching { uriHandler.openUri(banner.destinationId.trim()) }
                                    }
                                }
                            },
                    ) {
                        AsyncImage(
                            model = if (banner.imageUrl.startsWith("https://")) banner.imageUrl else resId,
                            contentDescription = banner.localizedTitle(strings.isUrdu),
                            placeholder = previewPainter,
                            error = previewPainter,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(
                                    Brush.horizontalGradient(
                                        listOf(
                                            Emerald950.copy(alpha = 0.88f),
                                            Emerald950.copy(alpha = 0.45f),
                                            Color.Transparent,
                                        )
                                    )
                                )
                        )
                        Column(
                            verticalArrangement = Arrangement.Center,
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(horizontal = 20.dp, vertical = 16.dp),
                        ) {
                            Text(
                                text = banner.localizedTitle(strings.isUrdu),
                                style = MaterialTheme.typography.headlineMedium,
                                color = Color.White,
                                modifier = Modifier.fillMaxWidth(0.72f),
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = banner.localizedSubtitle(strings.isUrdu),
                                style = MaterialTheme.typography.bodySmall,
                                color = Color.White.copy(alpha = 0.9f),
                                modifier = Modifier.fillMaxWidth(0.72f),
                            )
                        }
                    }
                }
                Row(
                    horizontalArrangement = Arrangement.Center,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    repeat(displayBanners.size) { index ->
                        val active = pagerState.currentPage == index
                        Box(
                            modifier = Modifier
                                .padding(horizontal = 3.dp)
                                .height(6.dp)
                                .width(if (active) 20.dp else 6.dp)
                                .clip(CircleShape)
                                .background(
                                    if (active) MaterialTheme.colorScheme.primary
                                    else MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                                )
                        )
                    }
                }
            }
        }

        // Dynamic Category Pills
        if (categories.isNotEmpty()) {
            item {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    items(categories, key = { it.docId }) { category ->
                        AssistChip(
                            onClick = { onCategoryClick(category) },
                            label = { Text(category.localizedName(strings.isUrdu)) },
                            leadingIcon = {
                                Icon(
                                    imageVector = categoryIconFor(category.iconKey),
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp),
                                )
                            },
                        )
                    }
                }
            }
        }

        // Loading / Error / Empty states for live Firestore apps
        when (appsState) {
            is UiState.Loading -> {
                item {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 36.dp),
                    ) {
                        CircularProgressIndicator()
                    }
                }
            }
            is UiState.Error -> {
                item {
                    EmptyStateCard(
                        title = "Unable to load apps",
                        subtitle = appsState.message,
                        modifier = Modifier.padding(horizontal = 16.dp),
                    )
                }
            }
            is UiState.Success -> {
                if (apps.isEmpty()) {
                    item {
                        EmptyStateCard(
                            title = strings.emptyAppsTitle,
                            subtitle = strings.emptyAppsSubtitle,
                            actionLabel = if (isAdmin) strings.adminConsole else null,
                            onAction = if (isAdmin) onOpenAdminConsole else null,
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                    }
                } else {
                    // Featured Apps
                    item {
                        SectionHeader(strings.featuredApps, strings.seeAll, onSeeAllApps)
                        Spacer(Modifier.height(10.dp))
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            items(featured, key = { "feat_${it.docId}" }) { app ->
                                AppCompactTile(app = app, onClick = { onAppClick(app) })
                            }
                        }
                    }

                    // Trending Now
                    if (trending.isNotEmpty()) {
                        item {
                            SectionHeader(strings.trendingApps, strings.seeAll, onSeeAllApps)
                            Spacer(Modifier.height(10.dp))
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                items(trending, key = { "trend_${it.docId}" }) { app ->
                                    AppCompactTile(app = app, onClick = { onAppClick(app) })
                                }
                            }
                        }
                    }

                    // Popular Applications
                    if (popular.isNotEmpty()) {
                        item {
                            SectionHeader(strings.popularApps, strings.seeAll, onSeeAllApps)
                            Spacer(Modifier.height(10.dp))
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                items(popular, key = { "pop_${it.docId}" }) { app ->
                                    AppCompactTile(app = app, onClick = { onAppClick(app) })
                                }
                            }
                        }
                    }

                    // Top Downloaded Ranked List
                    item {
                        SectionHeader(strings.topDownloaded, strings.seeAll, onSeeAllApps)
                    }
                    itemsIndexed(topDownloaded, key = { _, app -> "top_${app.docId}" }) { index, app ->
                        AppRowCard(
                            app = app,
                            rank = index + 1,
                            onClick = { onAppClick(app) },
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                    }

                    // Latest Releases
                    item {
                        SectionHeader(strings.latestApps, strings.seeAll, onSeeAllApps)
                        Spacer(Modifier.height(10.dp))
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            items(latest, key = { "lat_${it.docId}" }) { app ->
                                AppCompactTile(app = app, onClick = { onAppClick(app) })
                            }
                        }
                    }

                    // Recommended
                    item {
                        SectionHeader(strings.recommendedApps, strings.seeAll, onSeeAllApps)
                    }
                    items(recommended.take(4), key = { "rec_${it.docId}" }) { app ->
                        AppRowCard(
                            app = app,
                            onClick = { onAppClick(app) },
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                    }

                    // Recently Updated
                    item {
                        SectionHeader(strings.recentlyUpdated, strings.seeAll, onSeeAllApps)
                        Spacer(Modifier.height(10.dp))
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            items(recentlyUpdated, key = { "upd_${it.docId}" }) { app ->
                                AppCompactTile(app = app, onClick = { onAppClick(app) })
                            }
                        }
                    }
                }
            }
        }
        val footerPages = pages
            .filter { it.active && it.showInMenu && it.placement in listOf("footer", "home", "all") }
            .sortedBy { it.sortOrder }
        if (settings.footerText.isNotBlank() || settings.supportWhatsapp.isNotBlank() || settings.websiteUrl.startsWith("https://") || footerPages.isNotEmpty()) {
            item {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                ) {
                    if (footerPages.isNotEmpty()) {
                        LazyRow(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            contentPadding = PaddingValues(horizontal = 4.dp),
                        ) {
                            items(footerPages, key = { "fp_${it.docId.ifBlank { it.slug }}" }) { pg ->
                                Text(
                                    text = pg.localizedTitle(strings.isUrdu),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                    textDecoration = TextDecoration.Underline,
                                    modifier = Modifier
                                        .clickable {
                                            if (pg.bodyEn.isBlank() && pg.bodyUr.isBlank() && pg.externalUrl.startsWith("https://")) {
                                                runCatching { uriHandler.openUri(pg.externalUrl.trim()) }
                                            } else {
                                                onPageClick(pg)
                                            }
                                        }
                                        .padding(vertical = 12.dp, horizontal = 8.dp)
                                        .testTag("home_footer_page_${pg.slug}"),
                                )
                            }
                        }
                    }
                    if (settings.footerText.isNotBlank()) {
                        Text(
                            text = settings.footerText,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (settings.websiteUrl.startsWith("https://")) {
                            Text(
                                text = "Website",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                                textDecoration = TextDecoration.Underline,
                                modifier = Modifier
                                    .clickable {
                                        runCatching { uriHandler.openUri(settings.websiteUrl.trim()) }
                                    }
                                    .padding(vertical = 12.dp, horizontal = 6.dp)
                                    .testTag("home_footer_website"),
                            )
                        }
                        if (settings.supportWhatsapp.isNotBlank()) {
                            val digits = settings.supportWhatsapp.filter(Char::isDigit)
                            Text(
                                text = "Support: ${settings.supportWhatsapp}",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (digits.isNotBlank()) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                textDecoration = if (digits.isNotBlank()) TextDecoration.Underline else TextDecoration.None,
                                modifier = if (digits.isNotBlank()) {
                                    Modifier
                                        .clickable {
                                            runCatching { uriHandler.openUri("https://wa.me/$digits") }
                                        }
                                        .padding(vertical = 12.dp, horizontal = 6.dp)
                                        .testTag("home_footer_whatsapp")
                                } else {
                                    Modifier.padding(vertical = 12.dp, horizontal = 6.dp)
                                },
                            )
                        }
                    }
                }
            }
        }
    }
    }
}
