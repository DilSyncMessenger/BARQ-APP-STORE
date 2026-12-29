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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForwardIos
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Gavel
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.i18n.LocalBarqStrings
import com.example.model.UserProfile
import com.example.ui.components.StatusPill
import com.example.ui.theme.Emerald100
import com.example.ui.theme.Emerald700
import com.example.ui.theme.Emerald900
import com.google.firebase.auth.FirebaseUser

@Composable
fun ProfileSettingsScreen(
    firebaseUser: FirebaseUser?,
    userProfile: UserProfile?,
    isAdmin: Boolean,
    developerStatus: String?,
    languageCode: String,
    themeMode: String,
    onLanguageChange: (String) -> Unit,
    onThemeModeChange: (String) -> Unit,
    onUpdateProfileName: (String) -> Unit,
    onOpenDeveloperPortal: () -> Unit,
    onOpenAdminConsole: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenLegal: () -> Unit,
    onDeleteAccount: () -> Unit,
    onSignOut: () -> Unit,
    unreadNotificationCount: Int = 0,
) {
    val strings = LocalBarqStrings.current
    var showEditDialog by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }

    val displayName = userProfile?.displayName?.ifBlank { null }
        ?: firebaseUser?.displayName?.ifBlank { null }
        ?: firebaseUser?.email?.substringBefore("@")
        ?: "Barq User"
    val email = firebaseUser?.email ?: userProfile?.email ?: ""
    val photoUrl = firebaseUser?.photoUrl?.toString() ?: userProfile?.photoUrl ?: ""

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        item {
            Text(
                text = strings.navProfile,
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
            )
        }

        // Profile Hero Card
        item {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 2.dp,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(16.dp),
                ) {
                    if (photoUrl.startsWith("https://")) {
                        AsyncImage(
                            model = photoUrl,
                            contentDescription = displayName,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(60.dp)
                                .clip(CircleShape),
                        )
                    } else {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .size(60.dp)
                                .clip(CircleShape)
                                .background(Emerald700),
                        ) {
                            Text(
                                text = displayName.firstOrNull()?.uppercase() ?: "B",
                                style = MaterialTheme.typography.headlineMedium,
                                color = Color.White,
                            )
                        }
                    }
                    Spacer(Modifier.width(14.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(email, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            if (isAdmin) StatusPill("super_admin")
                            if (developerStatus != null) StatusPill("dev_$developerStatus")
                            if (!isAdmin && developerStatus == null) StatusPill(userProfile?.accountStatus ?: "active")
                        }
                    }
                    IconButton(
                        onClick = { showEditDialog = true },
                        modifier = Modifier.testTag("profile_edit_button"),
                    ) {
                        Icon(Icons.Rounded.Edit, contentDescription = strings.edit, modifier = Modifier.size(20.dp))
                    }
                }
            }
        }

        // Workspaces: Developer Portal + Super Admin Console
        item {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 1.dp,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column {
                    ProfileRow(
                        icon = Icons.Rounded.Code,
                        title = strings.developerPortal,
                        subtitle = when (developerStatus) {
                            "approved" -> "Manage your apps, versions & analytics"
                            "pending" -> "Registration pending admin approval"
                            else -> "Register to submit Android APKs"
                        },
                        onClick = onOpenDeveloperPortal,
                        testTag = "profile_developer_portal",
                    )
                    if (isAdmin) {
                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                        ProfileRow(
                            icon = Icons.Rounded.AdminPanelSettings,
                            title = strings.adminConsole,
                            subtitle = "Approvals, categories, banners, users & audit logs",
                            tint = Emerald900,
                            badgeBg = Emerald100,
                            onClick = onOpenAdminConsole,
                            testTag = "profile_admin_console",
                        )
                    }
                    HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                    ProfileRow(
                        icon = Icons.Rounded.Notifications,
                        title = strings.notifications,
                        subtitle = if (unreadNotificationCount > 0) {
                            "$unreadNotificationCount ${strings.unreadCountLabel} • preferences & alerts"
                        } else {
                            "Preferences, store announcements & status alerts"
                        },
                        onClick = onOpenNotifications,
                        testTag = "profile_notifications",
                    )
                    HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                    ProfileRow(
                        icon = Icons.Rounded.Gavel,
                        title = strings.legalCompliance,
                        subtitle = "Privacy, Terms, Developer Agreement, Malware Policy",
                        onClick = onOpenLegal,
                        testTag = "profile_legal",
                    )
                }
            }
        }

        // Language & Theme Preferences
        item {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 1.dp,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Language, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text(strings.languageLabel, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = languageCode == "en",
                            onClick = { onLanguageChange("en") },
                            label = { Text("English") },
                        )
                        FilterChip(
                            selected = languageCode == "ur",
                            onClick = { onLanguageChange("ur") },
                            label = { Text("اردو (RTL)") },
                        )
                    }
                    HorizontalDivider()
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.DarkMode, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text(strings.themeLabel, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = themeMode == "system",
                            onClick = { onThemeModeChange("system") },
                            label = { Text(strings.themeSystem) },
                        )
                        FilterChip(
                            selected = themeMode == "light",
                            onClick = { onThemeModeChange("light") },
                            label = { Text(strings.themeLight) },
                        )
                        FilterChip(
                            selected = themeMode == "dark",
                            onClick = { onThemeModeChange("dark") },
                            label = { Text(strings.themeDark) },
                        )
                    }
                }
            }
        }

        // Account actions
        item {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 1.dp,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column {
                    ProfileRow(
                        icon = Icons.AutoMirrored.Rounded.Logout,
                        title = strings.signOut,
                        subtitle = "Sign out of Google on this device",
                        onClick = onSignOut,
                        testTag = "profile_sign_out",
                    )
                    HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                    ProfileRow(
                        icon = Icons.Rounded.DeleteForever,
                        title = strings.deleteAccount,
                        subtitle = "Remove your Firestore profile record",
                        tint = MaterialTheme.colorScheme.error,
                        badgeBg = MaterialTheme.colorScheme.errorContainer,
                        onClick = { showDeleteDialog = true },
                        testTag = "profile_delete_account",
                    )
                }
            }
        }
    }

    if (showEditDialog) {
        var name by remember { mutableStateOf(displayName) }
        AlertDialog(
            onDismissRequest = { showEditDialog = false },
            title = { Text("Edit Profile") },
            text = {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Display Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                Button(
                    enabled = name.trim().isNotEmpty(),
                    onClick = {
                        showEditDialog = false
                        onUpdateProfileName(name)
                    },
                ) { Text(strings.save) }
            },
            dismissButton = {
                TextButton(onClick = { showEditDialog = false }) { Text(strings.cancel) }
            },
        )
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            title = { Text(strings.deleteAccount) },
            text = { Text(strings.deleteAccountWarning) },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    onClick = {
                        showDeleteDialog = false
                        onDeleteAccount()
                    },
                ) { Text(strings.delete) }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) { Text(strings.cancel) }
            },
        )
    }
}

@Composable
private fun ProfileRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    testTag: String,
    tint: Color = MaterialTheme.colorScheme.primary,
    badgeBg: Color = MaterialTheme.colorScheme.primaryContainer,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp)
            .testTag(testTag),
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(40.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(badgeBg),
        ) {
            Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(22.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Icon(
            imageVector = Icons.AutoMirrored.Rounded.ArrowForwardIos,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(14.dp),
        )
    }
}
