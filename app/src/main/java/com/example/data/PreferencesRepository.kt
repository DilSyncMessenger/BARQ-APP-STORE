package com.example.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.example.model.NotificationPreferences
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.barqDataStore: DataStore<Preferences> by preferencesDataStore(name = "barq_prefs")

data class UserPreferences(
    val languageCode: String = "en",
    val themeMode: String = "system",
    val onboardingCompleted: Boolean = false,
    val recentlyViewedIds: List<String> = emptyList(),
    val notificationPreferences: NotificationPreferences = NotificationPreferences(),
)

class PreferencesRepository(private val context: Context) {
    private object Keys {
        val LANGUAGE = stringPreferencesKey("language_code")
        val THEME = stringPreferencesKey("theme_mode")
        val ONBOARDING_DONE = booleanPreferencesKey("onboarding_completed")
        val RECENTLY_VIEWED = stringPreferencesKey("recently_viewed_ids")
        val PUSH_ENABLED = booleanPreferencesKey("notif_push_enabled")
        val NEW_APPS = booleanPreferencesKey("notif_new_apps")
        val APP_UPDATES = booleanPreferencesKey("notif_app_updates")
        val FEATURED_APPS = booleanPreferencesKey("notif_featured_apps")
        val DEV_STATUS = booleanPreferencesKey("notif_developer_status")
        val APP_STATUS = booleanPreferencesKey("notif_app_status")
        val MAINTENANCE_ALERTS = booleanPreferencesKey("notif_maintenance_alerts")
    }

    val notificationPreferencesFlow: Flow<NotificationPreferences> = context.applicationContext.barqDataStore.data.map { prefs ->
        NotificationPreferences(
            pushEnabled = prefs[Keys.PUSH_ENABLED] ?: true,
            newApps = prefs[Keys.NEW_APPS] ?: true,
            appUpdates = prefs[Keys.APP_UPDATES] ?: true,
            featuredApps = prefs[Keys.FEATURED_APPS] ?: true,
            developerStatus = prefs[Keys.DEV_STATUS] ?: true,
            appStatus = prefs[Keys.APP_STATUS] ?: true,
            securityAlerts = true, // Mandatory
            maintenanceAlerts = prefs[Keys.MAINTENANCE_ALERTS] ?: true,
        )
    }

    val preferencesFlow: Flow<UserPreferences> = context.applicationContext.barqDataStore.data.map { prefs ->
        UserPreferences(
            languageCode = prefs[Keys.LANGUAGE] ?: "en",
            themeMode = prefs[Keys.THEME] ?: "system",
            onboardingCompleted = prefs[Keys.ONBOARDING_DONE] ?: false,
            recentlyViewedIds = prefs[Keys.RECENTLY_VIEWED]
                ?.split(",")
                ?.filter { it.isNotBlank() }
                ?: emptyList(),
            notificationPreferences = NotificationPreferences(
                pushEnabled = prefs[Keys.PUSH_ENABLED] ?: true,
                newApps = prefs[Keys.NEW_APPS] ?: true,
                appUpdates = prefs[Keys.APP_UPDATES] ?: true,
                featuredApps = prefs[Keys.FEATURED_APPS] ?: true,
                developerStatus = prefs[Keys.DEV_STATUS] ?: true,
                appStatus = prefs[Keys.APP_STATUS] ?: true,
                securityAlerts = true,
                maintenanceAlerts = prefs[Keys.MAINTENANCE_ALERTS] ?: true,
            ),
        )
    }

    suspend fun setLanguage(languageCode: String) {
        context.applicationContext.barqDataStore.edit { prefs ->
            prefs[Keys.LANGUAGE] = if (languageCode == "ur") "ur" else "en"
        }
    }

    suspend fun setThemeMode(mode: String) {
        val normalized = if (mode in listOf("light", "dark", "system")) mode else "system"
        context.applicationContext.barqDataStore.edit { prefs ->
            prefs[Keys.THEME] = normalized
        }
    }

    suspend fun setOnboardingCompleted(done: Boolean) {
        context.applicationContext.barqDataStore.edit { prefs ->
            prefs[Keys.ONBOARDING_DONE] = done
        }
    }

    suspend fun setRecentlyViewedIds(ids: List<String>) {
        val serialized = ids.filter { it.isNotBlank() }.distinct().take(20).joinToString(",")
        context.applicationContext.barqDataStore.edit { prefs ->
            prefs[Keys.RECENTLY_VIEWED] = serialized
        }
    }

    suspend fun setNotificationPreferences(value: NotificationPreferences) {
        val normalized = value.normalized()
        context.applicationContext.barqDataStore.edit { prefs ->
            prefs[Keys.PUSH_ENABLED] = normalized.pushEnabled
            prefs[Keys.NEW_APPS] = normalized.newApps
            prefs[Keys.APP_UPDATES] = normalized.appUpdates
            prefs[Keys.FEATURED_APPS] = normalized.featuredApps
            prefs[Keys.DEV_STATUS] = normalized.developerStatus
            prefs[Keys.APP_STATUS] = normalized.appStatus
            prefs[Keys.MAINTENANCE_ALERTS] = normalized.maintenanceAlerts
        }
    }
}
