package com.example.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.MainActivity
import com.example.R
import com.example.data.MarketplaceRepository
import com.example.data.PreferencesRepository
import com.example.model.BarqNotificationChannels
import com.example.model.BarqNotificationExtras
import com.example.model.NotificationPreferences
import com.example.model.NotificationType
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class BarqMessagingService : FirebaseMessagingService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannels(this)
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.d(TAG, "FCM token refreshed")
        val user = Firebase.auth.currentUser ?: return
        serviceScope.launch {
            runCatching {
                val db = FirebaseFirestore.getInstance(getString(R.string.firestore_database_id))
                val repo = MarketplaceRepository(db)
                repo.registerFcmToken(
                    userId = user.uid,
                    token = token,
                    appVersion = getAppVersionName(),
                )
            }.onFailure { err ->
                Log.w(TAG, "Failed to persist refreshed FCM token", err)
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        ensureNotificationChannels(this)

        val data = message.data
        val rawType = data["type"] ?: "developer_announcement"
        val type = NotificationType.fromWire(rawType)
        val title = message.notification?.title?.takeIf { it.isNotBlank() }
            ?: data["title"]?.takeIf { it.isNotBlank() }
            ?: "Barq App Store"
        val body = message.notification?.body?.takeIf { it.isNotBlank() }
            ?: data["body"]?.takeIf { it.isNotBlank() }
            ?: ""
        val notificationId = data["notificationId"] ?: message.messageId ?: System.currentTimeMillis().toString()
        val relatedAppId = data["relatedAppId"].orEmpty()

        if (body.isBlank()) return

        serviceScope.launch {
            val prefs = runCatching {
                PreferencesRepository(applicationContext).notificationPreferencesFlow.first()
            }.getOrDefault(NotificationPreferences())

            if (!prefs.shouldDeliver(type)) {
                Log.d(TAG, "Suppressed notification type=${type.wireValue} due to user preferences")
                return@launch
            }
            showSystemNotification(
                context = applicationContext,
                type = type,
                notificationId = notificationId,
                title = title,
                body = body,
                relatedAppId = relatedAppId,
            )
        }
    }

    private fun getAppVersionName(): String = runCatching {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0"
    }.getOrDefault("1.0")

    companion object {
        private const val TAG = "BarqFCM"

        fun ensureNotificationChannels(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            val channels = listOf(
                NotificationChannel(
                    BarqNotificationChannels.SECURITY,
                    "Security Alerts",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "Critical account and APK safety alerts (always delivered)"
                },
                NotificationChannel(
                    BarqNotificationChannels.UPDATES,
                    "App Updates",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = "Notifications when installed or saved apps release a new version"
                },
                NotificationChannel(
                    BarqNotificationChannels.NEW_APPS,
                    "New Apps Published",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = "Freshly reviewed and published applications on Barq App Store"
                },
                NotificationChannel(
                    BarqNotificationChannels.FEATURED,
                    "Featured Apps",
                    NotificationManager.IMPORTANCE_LOW,
                ).apply {
                    description = "Editorial highlights and featured app announcements"
                },
                NotificationChannel(
                    BarqNotificationChannels.ACCOUNT_STATUS,
                    "Approval & Review Status",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "Developer and app approval or rejection decisions"
                },
                NotificationChannel(
                    BarqNotificationChannels.MAINTENANCE,
                    "Maintenance Alerts",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "Scheduled store maintenance and service status updates"
                },
                NotificationChannel(
                    BarqNotificationChannels.ANNOUNCEMENTS,
                    "Store Announcements",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = "General updates and custom notices from Barq App Store"
                },
            )
            manager.createNotificationChannels(channels)
        }

        fun showSystemNotification(
            context: Context,
            type: NotificationType,
            notificationId: String,
            title: String,
            body: String,
            relatedAppId: String,
        ) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS,
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) return
            }

            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra(BarqNotificationExtras.EXTRA_NOTIFICATION_ID, notificationId)
                putExtra(BarqNotificationExtras.EXTRA_NOTIFICATION_TYPE, type.wireValue)
                if (relatedAppId.isNotBlank()) {
                    putExtra(BarqNotificationExtras.EXTRA_RELATED_APP_ID, relatedAppId)
                }
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                notificationId.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

            val priority = if (type == NotificationType.SECURITY_ALERT ||
                type == NotificationType.MAINTENANCE_ALERT ||
                type == NotificationType.APP_APPROVAL ||
                type == NotificationType.APP_REJECTION ||
                type == NotificationType.DEVELOPER_APPROVAL ||
                type == NotificationType.DEVELOPER_REJECTION
            ) {
                NotificationCompat.PRIORITY_HIGH
            } else {
                NotificationCompat.PRIORITY_DEFAULT
            }

            val notification = NotificationCompat.Builder(context, type.channelId)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(priority)
                .setContentIntent(pendingIntent)
                .build()

            runCatching {
                NotificationManagerCompat.from(context).notify(notificationId.hashCode(), notification)
            }.onFailure { err ->
                Log.w(TAG, "Unable to display notification", err)
            }
        }

        fun syncFcmTopics(prefs: NotificationPreferences, isDeveloper: Boolean) {
            runCatching {
                val messaging = FirebaseMessaging.getInstance()
                val (subscribe, unsubscribe) = prefs.desiredTopics(isDeveloper)
                subscribe.forEach { topic ->
                    messaging.subscribeToTopic(topic)
                }
                unsubscribe.forEach { topic ->
                    messaging.unsubscribeFromTopic(topic)
                }
            }.onFailure { err ->
                Log.w(TAG, "Topic sync skipped: ${err.localizedMessage}")
            }
        }
    }
}
