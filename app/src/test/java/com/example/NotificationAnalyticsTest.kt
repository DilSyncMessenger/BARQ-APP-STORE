package com.example

import com.example.model.BarqNotificationChannels
import com.example.model.BarqNotificationExtras
import com.example.model.BarqNotificationTopics
import com.example.model.NotificationFilterGroup
import com.example.model.NotificationPreferences
import com.example.model.NotificationType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class NotificationAnalyticsTest {

    @Test
    fun mapsAllNineRequiredNotificationTypesAndLegacyAliases() {
        assertEquals(NotificationType.NEW_APP, NotificationType.fromWire("new_app"))
        assertEquals(NotificationType.APP_UPDATE, NotificationType.fromWire("app_update"))
        assertEquals(NotificationType.FEATURED_APP, NotificationType.fromWire("featured_app"))
        assertEquals(NotificationType.DEVELOPER_APPROVAL, NotificationType.fromWire("developer_approval"))
        assertEquals(NotificationType.DEVELOPER_REJECTION, NotificationType.fromWire("developer_rejection"))
        assertEquals(NotificationType.APP_APPROVAL, NotificationType.fromWire("app_approval"))
        assertEquals(NotificationType.APP_APPROVAL, NotificationType.fromWire("approval"))
        assertEquals(NotificationType.APP_REJECTION, NotificationType.fromWire("app_rejection"))
        assertEquals(NotificationType.APP_REJECTION, NotificationType.fromWire("rejection"))
        assertEquals(NotificationType.SECURITY_ALERT, NotificationType.fromWire("security_alert"))
        assertEquals(NotificationType.MAINTENANCE_ALERT, NotificationType.fromWire("maintenance_alert"))
        assertEquals(NotificationType.ANNOUNCEMENT, NotificationType.fromWire("developer_announcement"))
        assertEquals(NotificationType.ANNOUNCEMENT, NotificationType.fromWire("unknown_custom"))
    }

    @Test
    fun securityAlertsRemainMandatoryEvenWhenPushDisabled() {
        val disabled = NotificationPreferences(
            pushEnabled = false,
            newApps = false,
            appUpdates = false,
            featuredApps = false,
            developerStatus = false,
            appStatus = false,
            securityAlerts = false,
            maintenanceAlerts = false,
        )

        val normalized = disabled.normalized()
        assertTrue(normalized.securityAlerts)
        assertTrue(normalized.shouldDeliver(NotificationType.SECURITY_ALERT))
        assertFalse(normalized.shouldDeliver(NotificationType.NEW_APP))
        assertFalse(normalized.shouldDeliver(NotificationType.APP_UPDATE))
        assertFalse(normalized.shouldDeliver(NotificationType.FEATURED_APP))
        assertFalse(normalized.shouldDeliver(NotificationType.DEVELOPER_APPROVAL))
        assertFalse(normalized.shouldDeliver(NotificationType.APP_APPROVAL))
        assertFalse(normalized.shouldDeliver(NotificationType.MAINTENANCE_ALERT))
    }

    @Test
    fun firestoreMapRoundTripLocksSecurityAlertsTrue() {
        val raw = mapOf(
            "pushEnabled" to true,
            "newApps" to false,
            "appUpdates" to true,
            "featuredApps" to false,
            "developerStatus" to true,
            "appStatus" to false,
            "securityAlerts" to false,
            "maintenanceAlerts" to true,
        )
        val parsed = NotificationPreferences.fromFirestoreMap(raw)
        assertTrue(parsed.securityAlerts)
        assertFalse(parsed.newApps)
        assertTrue(parsed.appUpdates)
        assertFalse(parsed.featuredApps)
        assertTrue(parsed.developerStatus)
        assertFalse(parsed.appStatus)
        assertTrue(parsed.maintenanceAlerts)
        assertEquals(true, parsed.toFirestoreMap()["securityAlerts"])
    }

    @Test
    fun desiredTopicsReflectDeveloperRoleAndPreferences() {
        val prefs = NotificationPreferences(
            pushEnabled = true,
            newApps = true,
            appUpdates = false,
            featuredApps = true,
            developerStatus = true,
            appStatus = true,
            maintenanceAlerts = false,
        )

        val (userSub, userUnsub) = prefs.desiredTopics(isDeveloper = false)
        assertTrue(userSub.contains(BarqNotificationTopics.SECURITY_ALERTS))
        assertTrue(userSub.contains(BarqNotificationTopics.ALL_USERS))
        assertTrue(userSub.contains(BarqNotificationTopics.NEW_APPS))
        assertTrue(userSub.contains(BarqNotificationTopics.FEATURED_APPS))
        assertTrue(userUnsub.contains(BarqNotificationTopics.APP_UPDATES))
        assertTrue(userUnsub.contains(BarqNotificationTopics.MAINTENANCE_ALERTS))
        assertTrue(userUnsub.contains(BarqNotificationTopics.ALL_DEVELOPERS))

        val (devSub, _) = prefs.desiredTopics(isDeveloper = true)
        assertTrue(devSub.contains(BarqNotificationTopics.ALL_DEVELOPERS))
    }

    @Test
    fun notificationChannelsAndFilterGroupsAreConsistent() {
        assertEquals(BarqNotificationChannels.SECURITY, NotificationType.SECURITY_ALERT.channelId)
        assertEquals(BarqNotificationChannels.UPDATES, NotificationType.APP_UPDATE.channelId)
        assertEquals(BarqNotificationChannels.NEW_APPS, NotificationType.NEW_APP.channelId)
        assertEquals(BarqNotificationChannels.FEATURED, NotificationType.FEATURED_APP.channelId)
        assertEquals(BarqNotificationChannels.ACCOUNT_STATUS, NotificationType.DEVELOPER_APPROVAL.channelId)
        assertEquals(BarqNotificationChannels.ACCOUNT_STATUS, NotificationType.APP_REJECTION.channelId)
        assertEquals(BarqNotificationChannels.MAINTENANCE, NotificationType.MAINTENANCE_ALERT.channelId)

        assertEquals(NotificationFilterGroup.SECURITY, NotificationType.SECURITY_ALERT.filterGroup)
        assertEquals(NotificationFilterGroup.UPDATES, NotificationType.APP_UPDATE.filterGroup)
        assertEquals(NotificationFilterGroup.STATUS, NotificationType.APP_APPROVAL.filterGroup)

        assertEquals("extra_notification_id", BarqNotificationExtras.EXTRA_NOTIFICATION_ID)
        assertEquals("extra_related_app_id", BarqNotificationExtras.EXTRA_RELATED_APP_ID)
        assertEquals("extra_notification_type", BarqNotificationExtras.EXTRA_NOTIFICATION_TYPE)
    }
}
