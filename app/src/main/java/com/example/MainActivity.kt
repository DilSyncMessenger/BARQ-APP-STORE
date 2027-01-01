package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.rounded.Category
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.data.AdminRepository
import com.example.data.ApkDownloadManager
import com.example.data.CloudinaryUploader
import com.example.data.DeveloperRepository
import com.example.data.MarketplaceRepository
import com.example.data.PreferencesRepository
import com.example.data.UserPreferences
import com.example.data.authStateFlow
import com.example.data.isSuperAdminEmail
import com.example.data.observeIsOnline
import com.example.data.performSignOut
import com.example.data.safeFirebaseAuth
import com.example.i18n.LocalBarqStrings
import com.example.i18n.stringsFor
import android.content.Intent
import com.example.model.AppListing
import com.example.model.BarqNotificationExtras
import com.example.model.NotificationPreferences
import com.example.model.StoreCategory
import com.example.model.StorePageRecord
import com.example.model.UiState
import com.example.service.BarqMessagingService
import com.example.ui.screens.AdminConsoleScreen
import com.example.ui.screens.AppDetailsScreen
import com.example.ui.screens.AuthOnboardingScreen
import com.example.ui.screens.CategoriesScreen
import com.example.ui.screens.DeveloperPortalScreen
import com.example.ui.screens.DownloadsScreen
import com.example.ui.screens.HomeScreen
import com.example.ui.screens.LegalComplianceScreen
import com.example.ui.screens.NotificationsScreen
import com.example.ui.screens.ProfileSettingsScreen
import com.example.ui.screens.SearchScreen
import com.example.ui.screens.SplashScreen
import com.example.ui.screens.StorePageReaderScreen
import com.example.ui.theme.BarqAppStoreTheme
import com.example.viewmodel.AdminViewModel
import com.example.viewmodel.BarqViewModel
import com.example.viewmodel.DeveloperViewModel
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private var pendingDeepLinkAppId = mutableStateOf<String?>(null)
    private var pendingDeepLinkNotificationId = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        BarqMessagingService.ensureNotificationChannels(this)
        captureNotificationExtras(intent)
        enableEdgeToEdge()
        setContent {
            BarqAppRoot(
                deepLinkAppId = pendingDeepLinkAppId.value,
                deepLinkNotificationId = pendingDeepLinkNotificationId.value,
                onDeepLinkHandled = {
                    pendingDeepLinkAppId.value = null
                    pendingDeepLinkNotificationId.value = null
                },
            )
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureNotificationExtras(intent)
    }

    private fun captureNotificationExtras(intent: Intent?) {
        val notifId = intent?.getStringExtra(BarqNotificationExtras.EXTRA_NOTIFICATION_ID)
        val appId = intent?.getStringExtra(BarqNotificationExtras.EXTRA_RELATED_APP_ID)
        if (!notifId.isNullOrBlank()) {
            pendingDeepLinkNotificationId.value = notifId
        }
        if (!appId.isNullOrBlank()) {
            pendingDeepLinkAppId.value = appId
        }
    }
}

private enum class MainTab { HOME, CATEGORIES, DOWNLOADS, PROFILE }

private sealed interface OverlayRoute {
    data object None : OverlayRoute
    data class Search(val initialCategoryId: String? = null) : OverlayRoute
    data class AppDetails(val app: AppListing) : OverlayRoute
    data object Notifications : OverlayRoute
    data object Legal : OverlayRoute
    data class PageReader(val page: StorePageRecord) : OverlayRoute
    data object DeveloperPortal : OverlayRoute
    data object AdminConsole : OverlayRoute
}

@Composable
private fun BarqAppRoot(
    deepLinkAppId: String? = null,
    deepLinkNotificationId: String? = null,
    onDeepLinkHandled: () -> Unit = {},
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefsRepo = remember(context) { PreferencesRepository(context) }
    val prefs by prefsRepo.preferencesFlow.collectAsStateWithLifecycle(initialValue = UserPreferences())
    val firebaseAuth = remember(context) { safeFirebaseAuth(context) }
    val currentUser by remember(firebaseAuth) { firebaseAuth?.authStateFlow() ?: flowOf(null) }
        .collectAsStateWithLifecycle(initialValue = firebaseAuth?.currentUser)

    val darkTheme = when (prefs.themeMode) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    val strings = remember(prefs.languageCode) { stringsFor(prefs.languageCode) }

    val isOnline by remember(context) { context.observeIsOnline() }
        .collectAsStateWithLifecycle(initialValue = true)
    var showSplash by remember { mutableStateOf(true) }
    var brandPrimaryHex by remember { mutableStateOf("") }
    LaunchedEffect(Unit) {
        delay(950L)
        showSplash = false
    }

    BarqAppStoreTheme(
        darkTheme = darkTheme,
        isUrdu = strings.isUrdu,
        brandPrimaryHex = brandPrimaryHex,
    ) {
        CompositionLocalProvider(LocalBarqStrings provides strings) {
            Crossfade(targetState = showSplash, label = "splash_crossfade") { splashing ->
                if (splashing) {
                    SplashScreen()
                } else {
                    val user = currentUser
                    if (user == null) {
                        AuthOnboardingScreen(
                            languageCode = prefs.languageCode,
                            onboardingCompleted = prefs.onboardingCompleted,
                            onOnboardingComplete = { scope.launch { prefsRepo.setOnboardingCompleted(true) } },
                            onLanguageChange = { lang -> scope.launch { prefsRepo.setLanguage(lang) } },
                            onAuthSuccess = {},
                        )
                    } else {
                        key(user.uid) {
                            AuthenticatedBarqApp(
                                firebaseUser = user,
                                prefs = prefs,
                                isOnline = isOnline,
                                deepLinkAppId = deepLinkAppId,
                                deepLinkNotificationId = deepLinkNotificationId,
                                onDeepLinkHandled = onDeepLinkHandled,
                                onPersistRecentlyViewed = { ids -> scope.launch { prefsRepo.setRecentlyViewedIds(ids) } },
                                onPersistNotificationPrefs = { np -> scope.launch { prefsRepo.setNotificationPreferences(np) } },
                                onLanguageChange = { lang -> scope.launch { prefsRepo.setLanguage(lang) } },
                                onThemeModeChange = { mode -> scope.launch { prefsRepo.setThemeMode(mode) } },
                                onBrandColorChanged = { brandPrimaryHex = it },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AuthenticatedBarqApp(
    firebaseUser: FirebaseUser,
    prefs: UserPreferences,
    isOnline: Boolean,
    deepLinkAppId: String?,
    deepLinkNotificationId: String?,
    onDeepLinkHandled: () -> Unit,
    onPersistRecentlyViewed: (List<String>) -> Unit,
    onPersistNotificationPrefs: (NotificationPreferences) -> Unit,
    onLanguageChange: (String) -> Unit,
    onThemeModeChange: (String) -> Unit,
    onBrandColorChanged: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val strings = LocalBarqStrings.current
    val credentialManager = remember(context) { CredentialManager.create(context) }
    val isAdmin = remember(firebaseUser) { firebaseUser.isSuperAdminEmail() }
    val uid = firebaseUser.uid

    val barqViewModel: BarqViewModel = viewModel(
        key = "barq_$uid",
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                BarqViewModel(
                    marketplaceRepo = MarketplaceRepository(db),
                    apkManager = ApkDownloadManager(app),
                    currentUserId = uid,
                    firebaseUser = firebaseUser,
                    initialLang = prefs.languageCode,
                    isAdmin = isAdmin,
                    initialRecentlyViewed = prefs.recentlyViewedIds,
                    initialNotificationPrefs = prefs.notificationPreferences,
                    onPersistRecentlyViewed = onPersistRecentlyViewed,
                    onPersistNotificationPrefs = onPersistNotificationPrefs,
                )
            }
        },
    )

    LaunchedEffect(prefs.recentlyViewedIds) {
        barqViewModel.hydrateRecentlyViewed(prefs.recentlyViewedIds)
    }
    LaunchedEffect(uid) {
        barqViewModel.touchLastActive()
        barqViewModel.syncFcmToken(BuildConfig.VERSION_NAME)
    }

    val devViewModel: DeveloperViewModel = viewModel(
        key = "dev_$uid",
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                DeveloperViewModel(
                    developerRepo = DeveloperRepository(db),
                    apkManager = ApkDownloadManager(app),
                    cloudinaryUploader = CloudinaryUploader(app),
                    currentUserId = uid,
                    isAdmin = isAdmin,
                )
            }
        },
    )

    val appsState by barqViewModel.publishedApps.collectAsStateWithLifecycle()
    val categoriesState by barqViewModel.categories.collectAsStateWithLifecycle()
    val banners by barqViewModel.banners.collectAsStateWithLifecycle()
    val storePages by barqViewModel.storePages.collectAsStateWithLifecycle()
    val settings by barqViewModel.systemSettings.collectAsStateWithLifecycle()
    val favorites by barqViewModel.favorites.collectAsStateWithLifecycle()
    val downloads by barqViewModel.downloads.collectAsStateWithLifecycle()
    val notifications by barqViewModel.notifications.collectAsStateWithLifecycle()
    val readNotificationIds by barqViewModel.readNotificationIds.collectAsStateWithLifecycle()
    val unreadNotificationCount by barqViewModel.unreadNotificationCount.collectAsStateWithLifecycle()
    val notificationPrefs by barqViewModel.notificationPrefs.collectAsStateWithLifecycle()
    val recentlyViewedIds by barqViewModel.recentlyViewedIds.collectAsStateWithLifecycle()
    val isRefreshing by barqViewModel.isRefreshing.collectAsStateWithLifecycle()
    val activeDownloads by barqViewModel.activeDownloads.collectAsStateWithLifecycle()
    val storageSummary by barqViewModel.storageSummary.collectAsStateWithLifecycle()
    val isVerifyingApk by barqViewModel.isVerifyingApk.collectAsStateWithLifecycle()
    val appReviewsMap by barqViewModel.appReviews.collectAsStateWithLifecycle()
    val userProfile by barqViewModel.userProfile.collectAsStateWithLifecycle()
    val devProfile by devViewModel.developerProfile.collectAsStateWithLifecycle()
    val snackbarMessage by barqViewModel.snackbarMessage.collectAsStateWithLifecycle()

    LaunchedEffect(devProfile) {
        barqViewModel.updateIsDeveloper(devProfile != null)
    }
    LaunchedEffect(settings.primaryColorHex) {
        onBrandColorChanged(settings.primaryColorHex)
    }
    LaunchedEffect(userProfile?.notificationPrefs, prefs.notificationPreferences) {
        barqViewModel.hydrateNotificationPrefs(prefs.notificationPreferences)
    }

    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(snackbarMessage) {
        if (!snackbarMessage.isNullOrBlank()) {
            snackbarHostState.showSnackbar(snackbarMessage!!)
            barqViewModel.clearSnackbar()
        }
    }

    var currentTab by remember { mutableStateOf(MainTab.HOME) }
    var overlay by remember { mutableStateOf<OverlayRoute>(OverlayRoute.None) }
    var initialCategoryDrill by remember { mutableStateOf<StoreCategory?>(null) }

    val publishedApps = (appsState as? UiState.Success)?.data ?: emptyList()
    val activeCategories = (categoriesState as? UiState.Success)?.data ?: emptyList()

    LaunchedEffect(deepLinkAppId, deepLinkNotificationId, publishedApps) {
        if (!deepLinkNotificationId.isNullOrBlank()) {
            barqViewModel.markNotificationRead(deepLinkNotificationId)
        }
        if (!deepLinkAppId.isNullOrBlank()) {
            val target = publishedApps.firstOrNull { it.docId == deepLinkAppId }
            if (target != null) {
                overlay = OverlayRoute.AppDetails(target)
                onDeepLinkHandled()
            } else if (appsState is UiState.Success) {
                overlay = OverlayRoute.Notifications
                onDeepLinkHandled()
            }
        } else if (!deepLinkNotificationId.isNullOrBlank()) {
            overlay = OverlayRoute.Notifications
            onDeepLinkHandled()
        }
    }

    // Full-screen secondary overlays
    when (val route = overlay) {
        is OverlayRoute.Search -> {
            SearchScreen(
                allApps = publishedApps,
                categories = activeCategories,
                initialCategoryId = route.initialCategoryId,
                filterAndSort = { apps, q, cat, sort -> barqViewModel.filterAndSortApps(apps, q, cat, sort) },
                onAppClick = { overlay = OverlayRoute.AppDetails(it) },
                onBack = { overlay = OverlayRoute.None },
            )
            return
        }
        is OverlayRoute.AppDetails -> {
            val latestApp = publishedApps.firstOrNull { it.docId == route.app.docId } ?: route.app
            val isFav = favorites.any { it.appId == latestApp.docId }
            val reviews = appReviewsMap[latestApp.docId] ?: emptyList()
            val localApk = remember(latestApp.docId, latestApp.versionCode, activeDownloads) {
                barqViewModel.getLocalApkFile(latestApp.docId, latestApp.versionCode) != null
            }
            val prevDownloaded = remember(downloads, latestApp.docId, latestApp.versionCode) {
                downloads
                    .filter { it.appId == latestApp.docId && it.versionCode < latestApp.versionCode }
                    .maxByOrNull { it.versionCode }
                    ?.let { it.versionCode to it.versionName }
            }
            AppDetailsScreen(
                app = latestApp,
                currentUserId = uid,
                isFavorited = isFav,
                reviews = reviews,
                downloadState = activeDownloads[latestApp.docId],
                previousDownloadedVersion = prevDownloaded,
                hasLocalApk = localApk,
                isVerifyingApk = isVerifyingApk == latestApp.docId,
                canInstallPackages = barqViewModel.canRequestPackageInstalls(),
                onBack = { overlay = OverlayRoute.None },
                onViewed = { barqViewModel.markAppViewed(latestApp.docId) },
                onToggleFavorite = { barqViewModel.toggleFavorite(latestApp, isFav) },
                onDownloadClick = { barqViewModel.startApkDownload(latestApp) },
                onPauseDownload = { barqViewModel.pauseDownload(latestApp.docId) },
                onResumeDownload = { barqViewModel.resumeDownload(latestApp) },
                onRetryDownload = { barqViewModel.retryDownload(latestApp) },
                onCancelDownload = { barqViewModel.cancelDownload(latestApp.docId) },
                onVerifyBeforeInstall = { onOk, onErr ->
                    barqViewModel.verifyApkBeforeInstall(latestApp, onOk, onErr)
                },
                onCreateInstallerIntent = { barqViewModel.createInstallerIntent(latestApp) },
                onInstallerResult = { installed -> barqViewModel.onInstallerResult(latestApp, installed) },
                onOpenUnknownSources = {
                    try {
                        context.startActivity(barqViewModel.unknownSourcesIntent())
                    } catch (e: Exception) {
                        barqViewModel.showMessage("Open Settings → Apps → Special app access → Install unknown apps")
                    }
                },
                onSubmitReview = { rating, comment -> barqViewModel.submitReview(latestApp, rating, comment) },
                onDeleteReview = { barqViewModel.deleteReview(it) },
                onReportApp = { reason, details -> barqViewModel.reportApp(latestApp, reason, details) },
                onReportReview = { barqViewModel.reportReview(it) },
            )
            return
        }
        OverlayRoute.Notifications -> {
            NotificationsScreen(
                notifications = notifications,
                readNotificationIds = readNotificationIds,
                notificationPrefs = notificationPrefs,
                onUpdatePrefs = { barqViewModel.updateNotificationPreferences(it) },
                onMarkRead = { barqViewModel.markNotificationRead(it) },
                onMarkAllRead = { barqViewModel.markAllNotificationsRead() },
                onOpenRelatedApp = { appId ->
                    val target = publishedApps.firstOrNull { it.docId == appId }
                    if (target != null) {
                        overlay = OverlayRoute.AppDetails(target)
                    } else {
                        barqViewModel.showMessage("That app is no longer available in the store.")
                    }
                },
                onBack = { overlay = OverlayRoute.None },
            )
            return
        }
        OverlayRoute.Legal -> {
            if (isAdmin) {
                val adminViewModel: AdminViewModel = viewModel(
                    key = "admin_$uid",
                    factory = viewModelFactory {
                        initializer {
                            val app = checkNotNull(this[APPLICATION_KEY])
                            val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                            AdminViewModel(AdminRepository(db), CloudinaryUploader(app))
                        }
                    },
                )
                val adminPages by adminViewModel.allPages.collectAsStateWithLifecycle()
                val adminBusy by adminViewModel.busy.collectAsStateWithLifecycle()
                val adminMessage by adminViewModel.message.collectAsStateWithLifecycle()
                LegalComplianceScreen(
                    settings = settings,
                    pages = storePages,
                    isAdmin = true,
                    adminPages = adminPages,
                    busy = adminBusy,
                    statusMessage = adminMessage,
                    onClearStatus = { adminViewModel.clearMessage() },
                    onSavePage = { draft ->
                        adminViewModel.saveStorePageFromLegal(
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
                    },
                    onDeletePage = { slug -> adminViewModel.deleteStorePageFromLegal(slug) },
                    onSeedDefaults = { adminViewModel.seedDefaultPages() },
                    onUploadCoverImage = { uri, onUploaded ->
                        adminViewModel.uploadCatalogImage(uri, "pages", "Page cover", onUploaded)
                    },
                    onBack = { overlay = OverlayRoute.None },
                )
            } else {
                LegalComplianceScreen(
                    settings = settings,
                    pages = storePages,
                    onBack = { overlay = OverlayRoute.None },
                )
            }
            return
        }
        is OverlayRoute.PageReader -> {
            StorePageReaderScreen(
                page = route.page,
                onBack = { overlay = OverlayRoute.None },
            )
            return
        }
        OverlayRoute.DeveloperPortal -> {
            DeveloperPortalScreen(
                viewModel = devViewModel,
                categories = activeCategories,
                settings = settings,
                userEmail = firebaseUser.email ?: "",
                userName = userProfile?.displayName ?: firebaseUser.displayName ?: "Developer",
                onBack = { overlay = OverlayRoute.None },
            )
            return
        }
        OverlayRoute.AdminConsole -> {
            if (isAdmin) {
                val adminViewModel: AdminViewModel = viewModel(
                    key = "admin_$uid",
                    factory = viewModelFactory {
                        initializer {
                            val app = checkNotNull(this[APPLICATION_KEY])
                            val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                            AdminViewModel(AdminRepository(db), CloudinaryUploader(app))
                        }
                    },
                )
                AdminConsoleScreen(
                    viewModel = adminViewModel,
                    currentSettings = settings,
                    onBack = { overlay = OverlayRoute.None },
                )
                return
            } else {
                overlay = OverlayRoute.None
            }
        }
        OverlayRoute.None -> Unit
    }

    val navItems = listOf(
        Triple(MainTab.HOME, strings.navHome, Icons.Rounded.Home to Icons.Outlined.Home),
        Triple(MainTab.CATEGORIES, strings.navCategories, Icons.Rounded.Category to Icons.Outlined.Category),
        Triple(MainTab.DOWNLOADS, strings.navDownloads, Icons.Rounded.Download to Icons.Outlined.Download),
        Triple(MainTab.PROFILE, strings.navProfile, Icons.Rounded.Person to Icons.Outlined.Person),
    )

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useRail = maxWidth >= 700.dp

        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            bottomBar = {
                if (!useRail) {
                    NavigationBar {
                        navItems.forEach { (tab, label, icons) ->
                            val selected = currentTab == tab
                            NavigationBarItem(
                                selected = selected,
                                onClick = { currentTab = tab },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) icons.first else icons.second,
                                        contentDescription = label,
                                    )
                                },
                                label = { Text(label) },
                                modifier = Modifier.testTag("nav_${tab.name.lowercase()}"),
                            )
                        }
                    }
                }
            },
        ) { padding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
            ) {
                if (useRail) {
                    NavigationRail {
                        navItems.forEach { (tab, label, icons) ->
                            val selected = currentTab == tab
                            NavigationRailItem(
                                selected = selected,
                                onClick = { currentTab = tab },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) icons.first else icons.second,
                                        contentDescription = label,
                                    )
                                },
                                label = { Text(label) },
                            )
                        }
                    }
                }

                Box(modifier = Modifier.weight(1f)) {
                    when (currentTab) {
                        MainTab.HOME -> HomeScreen(
                            appsState = appsState,
                            categoriesState = categoriesState,
                            banners = banners,
                            settings = settings,
                            notificationCount = unreadNotificationCount,
                            isAdmin = isAdmin,
                            isOnline = isOnline,
                            isRefreshing = isRefreshing,
                            onRefresh = { barqViewModel.refreshStore() },
                            onSearchClick = { overlay = OverlayRoute.Search() },
                            onNotificationsClick = { overlay = OverlayRoute.Notifications },
                            onAppClick = { overlay = OverlayRoute.AppDetails(it) },
                            onCategoryClick = { cat ->
                                initialCategoryDrill = cat
                                currentTab = MainTab.CATEGORIES
                            },
                            onSeeAllApps = { overlay = OverlayRoute.Search() },
                            onOpenAdminConsole = { overlay = OverlayRoute.AdminConsole },
                            pages = storePages,
                            onPageClick = { overlay = OverlayRoute.PageReader(it) },
                        )
                        MainTab.CATEGORIES -> CategoriesScreen(
                            categoriesState = categoriesState,
                            publishedApps = publishedApps,
                            initialSelectedCategory = initialCategoryDrill,
                            isAdmin = isAdmin,
                            isOnline = isOnline,
                            isRefreshing = isRefreshing,
                            onRefresh = { barqViewModel.refreshStore() },
                            onAppClick = { overlay = OverlayRoute.AppDetails(it) },
                            onOpenAdminConsole = { overlay = OverlayRoute.AdminConsole },
                            onClearInitialCategory = { initialCategoryDrill = null },
                        )
                        MainTab.DOWNLOADS -> DownloadsScreen(
                            downloads = downloads,
                            favorites = favorites,
                            recentlyViewedIds = recentlyViewedIds,
                            publishedApps = publishedApps,
                            activeDownloads = activeDownloads,
                            storageSummary = storageSummary,
                            isOnline = isOnline,
                            onAppClick = { overlay = OverlayRoute.AppDetails(it) },
                            onInstallClick = { app -> overlay = OverlayRoute.AppDetails(app) },
                            onPauseDownload = { barqViewModel.pauseDownload(it) },
                            onResumeDownload = { barqViewModel.resumeDownload(it) },
                            onRetryDownload = { barqViewModel.retryDownload(it) },
                            onCancelDownload = { barqViewModel.cancelDownload(it) },
                            onDeleteLocalApk = { appId, vc -> barqViewModel.deleteLocalApk(appId, vc) },
                            onCleanupStorage = { barqViewModel.cleanupStorage(includeCompleted = true) },
                            onDownloadUpdate = { app ->
                                barqViewModel.startApkDownload(app)
                                overlay = OverlayRoute.AppDetails(app)
                            },
                        )
                        MainTab.PROFILE -> ProfileSettingsScreen(
                            firebaseUser = firebaseUser,
                            userProfile = userProfile,
                            isAdmin = isAdmin,
                            developerStatus = devProfile?.status,
                            languageCode = prefs.languageCode,
                            themeMode = prefs.themeMode,
                            onLanguageChange = { lang ->
                                onLanguageChange(lang)
                                barqViewModel.updateProfile(
                                    userProfile?.displayName ?: firebaseUser.displayName ?: "Barq User",
                                    lang,
                                )
                            },
                            onThemeModeChange = onThemeModeChange,
                            onUpdateProfileName = { newName ->
                                barqViewModel.updateProfile(newName, prefs.languageCode)
                            },
                            onOpenDeveloperPortal = { overlay = OverlayRoute.DeveloperPortal },
                            onOpenAdminConsole = { overlay = OverlayRoute.AdminConsole },
                            onOpenNotifications = { overlay = OverlayRoute.Notifications },
                            onOpenLegal = { overlay = OverlayRoute.Legal },
                            onDeleteAccount = {
                                barqViewModel.deleteUserProfile {
                                    performSignOut(credentialManager, scope)
                                }
                            },
                            onSignOut = {
                                performSignOut(credentialManager, scope)
                            },
                            unreadNotificationCount = unreadNotificationCount,
                        )
                    }
                }
            }
        }
    }
}
