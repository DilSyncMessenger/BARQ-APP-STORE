package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.i18n.LocalBarqStrings
import com.example.model.AppListing
import com.example.model.StoreCategory
import com.example.ui.components.AppRowCard
import com.example.ui.components.EmptyStateCard
import com.example.viewmodel.AppSortOption
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchScreen(
    allApps: List<AppListing>,
    categories: List<StoreCategory>,
    initialCategoryId: String? = null,
    filterAndSort: (List<AppListing>, String, String?, AppSortOption) -> List<AppListing>,
    onAppClick: (AppListing) -> Unit,
    onBack: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    var query by remember { mutableStateOf("") }
    var debouncedQuery by remember { mutableStateOf("") }
    var selectedCategoryId by remember(initialCategoryId) { mutableStateOf(initialCategoryId) }
    var selectedSort by remember { mutableStateOf(AppSortOption.POPULAR) }

    BackHandler(onBack = onBack)

    LaunchedEffect(query) {
        if (query.isEmpty()) {
            debouncedQuery = ""
        } else {
            delay(180L)
            debouncedQuery = query
        }
    }

    val results = remember(allApps, debouncedQuery, selectedCategoryId, selectedSort) {
        filterAndSort(allApps, debouncedQuery, selectedCategoryId, selectedSort)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(strings.searchTitle) },
                navigationIcon = {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("search_back_button")) {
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
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text(strings.searchHint) },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                trailingIcon = {
                    if (query.isNotEmpty()) {
                        IconButton(onClick = { query = "" }) {
                            Icon(Icons.Rounded.Close, contentDescription = "Clear")
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .testTag("search_input_field"),
            )

            Spacer(Modifier.height(10.dp))

            // Sort Filter Chips
            val sortOptions = listOf(
                AppSortOption.POPULAR to strings.sortPopular,
                AppSortOption.DOWNLOADED to strings.sortDownloaded,
                AppSortOption.RATED to strings.sortRated,
                AppSortOption.NEWEST to strings.sortNewest,
                AppSortOption.UPDATED to strings.sortUpdated,
            )
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(sortOptions) { (option, label) ->
                    FilterChip(
                        selected = selectedSort == option,
                        onClick = { selectedSort = option },
                        label = { Text(label) },
                    )
                }
            }

            // Category Filter Chips
            if (categories.isNotEmpty()) {
                Spacer(Modifier.height(4.dp))
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    item {
                        FilterChip(
                            selected = selectedCategoryId == null || selectedCategoryId == "all_apps",
                            onClick = { selectedCategoryId = null },
                            label = { Text(strings.filterAll) },
                        )
                    }
                    items(categories.filterNot { it.docId == "all_apps" }, key = { it.docId }) { cat ->
                        FilterChip(
                            selected = selectedCategoryId == cat.docId,
                            onClick = {
                                selectedCategoryId = if (selectedCategoryId == cat.docId) null else cat.docId
                            },
                            label = { Text(cat.localizedName(strings.isUrdu)) },
                        )
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            LazyColumn(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item {
                    Text(
                        text = "${results.size} result${if (results.size == 1) "" else "s"}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (results.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = Icons.Rounded.Search,
                            title = "No matching apps found",
                            subtitle = "Try another keyword, developer name, package name, or category filter.",
                        )
                    }
                } else {
                    items(results, key = { it.docId }) { app ->
                        AppRowCard(app = app, onClick = { onAppClick(app) })
                    }
                }
            }
        }
    }
}
