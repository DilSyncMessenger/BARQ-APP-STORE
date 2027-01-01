package com.example.ui.screens

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Category
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.StoreCategory
import com.example.model.UiState
import com.example.ui.components.AppRowCard
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.OfflineBanner
import com.example.ui.components.SectionHeader
import com.example.ui.components.categoryIconFor
import com.example.ui.theme.Emerald600
import com.example.ui.theme.Emerald900

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CategoriesScreen(
    categoriesState: UiState<List<StoreCategory>>,
    publishedApps: List<AppListing>,
    initialSelectedCategory: StoreCategory? = null,
    isAdmin: Boolean,
    isOnline: Boolean = true,
    isRefreshing: Boolean = false,
    onRefresh: () -> Unit = {},
    onAppClick: (AppListing) -> Unit,
    onOpenAdminConsole: () -> Unit,
    onClearInitialCategory: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    var selectedCategory by remember(initialSelectedCategory) { mutableStateOf(initialSelectedCategory) }

    if (selectedCategory != null) {
        val cat = selectedCategory!!
        BackHandler {
            selectedCategory = null
            onClearInitialCategory()
        }
        val catApps = if (cat.docId == "all_apps") publishedApps else publishedApps.filter { it.categoryId == cat.docId }
        val popular = catApps.sortedByDescending { it.totalDownloads }
        val latest = catApps.sortedByDescending { it.createdAt?.seconds ?: 0L }

        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text(cat.localizedName(strings.isUrdu)) },
                    navigationIcon = {
                        IconButton(onClick = {
                            selectedCategory = null
                            onClearInitialCategory()
                        }) {
                            Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                        }
                    },
                )
            },
        ) { padding ->
            PullToRefreshBox(
                isRefreshing = isRefreshing,
                onRefresh = onRefresh,
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
            ) {
            LazyColumn(
                contentPadding = PaddingValues(bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                if (!isOnline) {
                    item { OfflineBanner(strings.offlineBanner) }
                }
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp)
                            .clip(RoundedCornerShape(22.dp))
                            .background(Brush.linearGradient(listOf(Emerald900, Emerald600))),
                    ) {
                        if (cat.bannerUrl.startsWith("https://")) {
                            AsyncImage(
                                model = cat.bannerUrl,
                                contentDescription = cat.localizedName(strings.isUrdu),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.matchParentSize(),
                            )
                            Box(
                                modifier = Modifier
                                    .matchParentSize()
                                    .background(
                                        Brush.horizontalGradient(
                                            listOf(
                                                Emerald900.copy(alpha = 0.88f),
                                                Emerald600.copy(alpha = 0.52f),
                                            )
                                        )
                                    )
                            )
                        }
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(20.dp),
                        ) {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = Color.White.copy(alpha = 0.2f),
                                modifier = Modifier.size(56.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = categoryIconFor(cat.iconKey),
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(30.dp),
                                    )
                                }
                            }
                            Spacer(Modifier.width(16.dp))
                            Column {
                                Text(
                                    text = cat.localizedName(strings.isUrdu),
                                    style = MaterialTheme.typography.headlineMedium,
                                    color = Color.White,
                                )
                                Text(
                                    text = "${catApps.size} published app${if (catApps.size == 1) "" else "s"}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Color.White.copy(alpha = 0.9f),
                                )
                            }
                        }
                    }
                }
                if (catApps.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = categoryIconFor(cat.iconKey),
                            title = "No apps in this category yet",
                            subtitle = "Approved apps assigned to ${cat.localizedName(strings.isUrdu)} will appear here.",
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                    }
                } else {
                    item { SectionHeader(strings.popularApps) }
                    items(popular, key = { "pop_${it.docId}" }) { app ->
                        AppRowCard(
                            app = app,
                            onClick = { onAppClick(app) },
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                    }
                    item { SectionHeader(strings.latestApps) }
                    items(latest, key = { "lat_${it.docId}" }) { app ->
                        AppRowCard(
                            app = app,
                            onClick = { onAppClick(app) },
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                    }
                }
            }
            }
        }
        return
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Text(
            text = strings.categories,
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
        when (categoriesState) {
            is UiState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
            is UiState.Error -> EmptyStateCard(
                icon = Icons.Rounded.Category,
                title = "Failed to load categories",
                subtitle = categoriesState.message,
                modifier = Modifier.padding(16.dp),
            )
            is UiState.Success -> {
                val categories = categoriesState.data
                if (categories.isEmpty()) {
                    EmptyStateCard(
                        icon = Icons.Rounded.Category,
                        title = strings.emptyCategoriesTitle,
                        subtitle = strings.emptyCategoriesSubtitle,
                        actionLabel = if (isAdmin) strings.adminConsole else null,
                        onAction = if (isAdmin) onOpenAdminConsole else null,
                        modifier = Modifier.padding(16.dp),
                    )
                } else {
                    PullToRefreshBox(
                        isRefreshing = isRefreshing,
                        onRefresh = onRefresh,
                        modifier = Modifier.fillMaxSize(),
                    ) {
                    LazyVerticalGrid(
                        columns = GridCells.Adaptive(minSize = 156.dp),
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(categories, key = { it.docId }) { category ->
                            val count = if (category.docId == "all_apps") {
                                publishedApps.size
                            } else {
                                publishedApps.count { it.categoryId == category.docId }
                            }
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = MaterialTheme.colorScheme.surface,
                                tonalElevation = 1.dp,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { selectedCategory = category },
                            ) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier
                                            .size(44.dp)
                                            .clip(RoundedCornerShape(14.dp))
                                            .background(MaterialTheme.colorScheme.primaryContainer),
                                    ) {
                                        if (category.bannerUrl.startsWith("https://")) {
                                            AsyncImage(
                                                model = category.bannerUrl,
                                                contentDescription = category.localizedName(strings.isUrdu),
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.fillMaxSize(),
                                            )
                                        } else {
                                            Icon(
                                                imageVector = categoryIconFor(category.iconKey),
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(24.dp),
                                            )
                                        }
                                    }
                                    Spacer(Modifier.height(12.dp))
                                    Text(
                                        text = category.localizedName(strings.isUrdu),
                                        style = MaterialTheme.typography.titleSmall,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = "$count app${if (count == 1) "" else "s"}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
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
