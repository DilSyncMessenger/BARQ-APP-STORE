package com.example.model

enum class NotificationFilterGroup(val key: String, val labelEn: String, val labelUr: String) {
    ALL("all", "All", "تمام"),
    APPS("apps", "New Apps", "نئی ایپس"),
    UPDATES("updates", "Updates", "اپ ڈیٹس"),
    FEATURED("featured", "Featured", "نمایاں"),
    STATUS("status", "Status", "اسٹیٹس"),
    SECURITY("security", "Security", "سیکیورٹی"),
}

enum class NotificationType(
    val wireValue: String,
    val labelEn: String,
    val labelUr: String,
    val channelId: String,
    val prefKey: String?,
    val filterGroup: NotificationFilterGroup,
    val isMandatory: Boolean = false,
) {
    NEW_APP(
        wireValue = "new_app",
        labelEn = "New App Published",
        labelUr = "نئی ایپ شائع",
        channelId = BarqNotificationChannels.NEW_APPS,
        prefKey = "newApps",
        filterGroup = NotificationFilterGroup.APPS,
    ),
    APP_UPDATE(
        wireValue = "app_update",
        labelEn = "App Update Available",
        labelUr = "اپ ڈیٹ دستیاب",
        channelId = BarqNotificationChannels.UPDATES,
        prefKey = "appUpdates",
        filterGroup = NotificationFilterGroup.UPDATES,
    ),
    FEATURED_APP(
        wireValue = "featured_app",
        labelEn = "Featured App",
        labelUr = "نمایاں ایپ",
        channelId = BarqNotificationChannels.FEATURED,
        prefKey = "featuredApps",
        filterGroup = NotificationFilterGroup.FEATURED,
    ),
    DEVELOPER_APPROVAL(
        wireValue = "developer_approval",
        labelEn = "Developer Approved",
        labelUr = "ڈویلپر منظور",
        channelId = BarqNotificationChannels.ACCOUNT_STATUS,
        prefKey = "developerStatus",
        filterGroup = NotificationFilterGroup.STATUS,
    ),
    DEVELOPER_REJECTION(
        wireValue = "developer_rejection",
        labelEn = "Developer Rejected",
        labelUr = "ڈویلپر مسترد",
        channelId = BarqNotificationChannels.ACCOUNT_STATUS,
        prefKey = "developerStatus",
        filterGroup = NotificationFilterGroup.STATUS,
    ),
    APP_APPROVAL(
        wireValue = "app_approval",
        labelEn = "App Approved",
        labelUr = "ایپ منظور",
        channelId = BarqNotificationChannels.ACCOUNT_STATUS,
        prefKey = "appStatus",
        filterGroup = NotificationFilterGroup.STATUS,
    ),
    APP_REJECTION(
        wireValue = "app_rejection",
        labelEn = "App Rejected",
        labelUr = "ایپ مسترد",
        channelId = BarqNotificationChannels.ACCOUNT_STATUS,
        prefKey = "appStatus",
        filterGroup = NotificationFilterGroup.STATUS,
    ),
    SECURITY_ALERT(
        wireValue = "security_alert",
        labelEn = "Security Alert",
        labelUr = "سیکیورٹی الرٹ",
        channelId = BarqNotificationChannels.SECURITY,
        prefKey = "securityAlerts",
        filterGroup = NotificationFilterGroup.SECURITY,
        isMandatory = true,
    ),
    MAINTENANCE_ALERT(
        wireValue = "maintenance_alert",
        labelEn = "Maintenance Alert",
        labelUr = "مینٹیننس الرٹ",
        channelId = BarqNotificationChannels.MAINTENANCE,
        prefKey = "maintenanceAlerts",
        filterGroup = NotificationFilterGroup.SECURITY,
    ),
    ANNOUNCEMENT(
        wireValue = "developer_announcement",
        labelEn = "Announcement",
        labelUr = "اعلان",
        channelId = BarqNotificationChannels.ANNOUNCEMENTS,
        prefKey = null,
        filterGroup = NotificationFilterGroup.ALL,
    );

    companion object {
        fun fromWire(raw: String?): NotificationType {
            return when (raw?.trim()?.lowercase()) {
                "new_app" -> NEW_APP
                "app_update" -> APP_UPDATE
                "featured_app" -> FEATURED_APP
                "developer_approval" -> DEVELOPER_APPROVAL
                "developer_rejection" -> DEVELOPER_REJECTION
                "app_approval", "approval" -> APP_APPROVAL
                "app_rejection", "rejection" -> APP_REJECTION
                "security_alert" -> SECURITY_ALERT
                "maintenance_alert" -> MAINTENANCE_ALERT
                else -> ANNOUNCEMENT
            }
        }
    }
}

data class NotificationPreferences(
    val pushEnabled: Boolean = true,
    val newApps: Boolean = true,
    val appUpdates: Boolean = true,
    val featuredApps: Boolean = true,
    val developerStatus: Boolean = true,
    val appStatus: Boolean = true,
    val securityAlerts: Boolean = true, // Always mandatory for account & APK safety
    val maintenanceAlerts: Boolean = true,
) {
    fun normalized(): NotificationPreferences = copy(securityAlerts = true)

    fun shouldDeliver(type: NotificationType): Boolean {
        if (type.isMandatory) return true
        if (!pushEnabled) return false
        return when (type) {
            NotificationType.NEW_APP -> newApps
            NotificationType.APP_UPDATE -> appUpdates
            NotificationType.FEATURED_APP -> featuredApps
            NotificationType.DEVELOPER_APPROVAL, NotificationType.DEVELOPER_REJECTION -> developerStatus
            NotificationType.APP_APPROVAL, NotificationType.APP_REJECTION -> appStatus
            NotificationType.SECURITY_ALERT -> true
            NotificationType.MAINTENANCE_ALERT -> maintenanceAlerts
            NotificationType.ANNOUNCEMENT -> true
        }
    }

    fun desiredTopics(isDeveloper: Boolean): Pair<Set<String>, Set<String>> {
        val subscribe = mutableSetOf<String>(BarqNotificationTopics.SECURITY_ALERTS)
        val unsubscribe = mutableSetOf<String>()

        fun assign(topic: String, enabled: Boolean) {
            if (enabled) subscribe.add(topic) else unsubscribe.add(topic)
        }

        assign(BarqNotificationTopics.ALL_USERS, pushEnabled)
        assign(BarqNotificationTopics.NEW_APPS, pushEnabled && newApps)
        assign(BarqNotificationTopics.APP_UPDATES, pushEnabled && appUpdates)
        assign(BarqNotificationTopics.FEATURED_APPS, pushEnabled && featuredApps)
        assign(BarqNotificationTopics.MAINTENANCE_ALERTS, pushEnabled && maintenanceAlerts)
        assign(BarqNotificationTopics.ALL_DEVELOPERS, isDeveloper && pushEnabled && (developerStatus || appStatus))

        return subscribe to unsubscribe
    }

    fun toFirestoreMap(): Map<String, Boolean> = mapOf(
        "pushEnabled" to pushEnabled,
        "newApps" to newApps,
        "appUpdates" to appUpdates,
        "featuredApps" to featuredApps,
        "developerStatus" to developerStatus,
        "appStatus" to appStatus,
        "securityAlerts" to true,
        "maintenanceAlerts" to maintenanceAlerts,
    )

    companion object {
        fun fromFirestoreMap(map: Map<String, Boolean>?): NotificationPreferences {
            if (map == null) return NotificationPreferences()
            return NotificationPreferences(
                pushEnabled = map["pushEnabled"] ?: true,
                newApps = map["newApps"] ?: true,
                appUpdates = map["appUpdates"] ?: true,
                featuredApps = map["featuredApps"] ?: true,
                developerStatus = map["developerStatus"] ?: true,
                appStatus = map["appStatus"] ?: true,
                securityAlerts = true,
                maintenanceAlerts = map["maintenanceAlerts"] ?: true,
            )
        }
    }
}

object BarqNotificationChannels {
    const val NEW_APPS = "barq_new_apps"
    const val UPDATES = "barq_app_updates"
    const val FEATURED = "barq_featured_apps"
    const val ACCOUNT_STATUS = "barq_account_status"
    const val SECURITY = "barq_security_alerts"
    const val MAINTENANCE = "barq_maintenance_alerts"
    const val ANNOUNCEMENTS = "barq_announcements"
}

object BarqNotificationTopics {
    const val ALL_USERS = "barq_all_users"
    const val ALL_DEVELOPERS = "barq_all_developers"
    const val NEW_APPS = "barq_new_apps"
    const val APP_UPDATES = "barq_app_updates"
    const val FEATURED_APPS = "barq_featured_apps"
    const val SECURITY_ALERTS = "barq_security_alerts"
    const val MAINTENANCE_ALERTS = "barq_maintenance_alerts"
}

object BarqNotificationExtras {
    const val EXTRA_NOTIFICATION_ID = "extra_notification_id"
    const val EXTRA_RELATED_APP_ID = "extra_related_app_id"
    const val EXTRA_NOTIFICATION_TYPE = "extra_notification_type"
}
