package com.example.ui.components

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.i18n.LocalBarqStrings
import com.example.model.StorePageRecord

data class StorePageDraft(
    val pageId: String?,
    val slug: String,
    val titleEn: String,
    val titleUr: String,
    val summaryEn: String,
    val summaryUr: String,
    val bodyEn: String,
    val bodyUr: String,
    val coverImageUrl: String,
    val externalUrl: String,
    val placement: String,
    val showInMenu: Boolean,
    val sortOrder: Long,
    val active: Boolean,
)

@Composable
fun StorePageEditorDialog(
    editing: StorePageRecord?,
    lockSlug: Boolean,
    defaultSortOrder: Long,
    defaultPlacement: String = "legal",
    busy: Boolean,
    onUploadCoverImage: ((Uri, (String) -> Unit) -> Unit)? = null,
    onDismiss: () -> Unit,
    onSave: (StorePageDraft) -> Unit,
) {
    val strings = LocalBarqStrings.current
    var titleEn by remember(editing) { mutableStateOf(editing?.titleEn ?: "") }
    var titleUr by remember(editing) { mutableStateOf(editing?.titleUr ?: "") }
    var slug by remember(editing) { mutableStateOf(editing?.slug ?: "") }
    var slugTouched by remember(editing, lockSlug) { mutableStateOf(lockSlug || !editing?.slug.isNullOrBlank()) }
    var summaryEn by remember(editing) { mutableStateOf(editing?.summaryEn ?: "") }
    var summaryUr by remember(editing) { mutableStateOf(editing?.summaryUr ?: "") }
    var bodyEn by remember(editing) { mutableStateOf(editing?.bodyEn ?: "") }
    var bodyUr by remember(editing) { mutableStateOf(editing?.bodyUr ?: "") }
    var coverImageUrl by remember(editing) { mutableStateOf(editing?.coverImageUrl ?: "") }
    var externalUrl by remember(editing) { mutableStateOf(editing?.externalUrl ?: "") }
    var placement by remember(editing, defaultPlacement) { mutableStateOf(editing?.placement ?: defaultPlacement) }
    var sortOrder by remember(editing, defaultSortOrder) {
        mutableStateOf((editing?.sortOrder ?: defaultSortOrder).toString())
    }
    var showInMenu by remember(editing) { mutableStateOf(editing?.showInMenu ?: true) }
    var active by remember(editing) { mutableStateOf(editing?.active ?: true) }

    val cleanSlug = slug.trim().lowercase().replace(Regex("[^a-z0-9-]+"), "-").trim('-')
    val slugValid = Regex("^[a-z0-9-]{2,80}$").matches(cleanSlug)
    val coverInvalid = coverImageUrl.isNotBlank() && !coverImageUrl.trim().startsWith("https://")
    val extInvalid = externalUrl.isNotBlank() && !externalUrl.trim().startsWith("https://")

    val pageCoverPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null && onUploadCoverImage != null) {
            onUploadCoverImage(uri) { secureUrl -> coverImageUrl = secureUrl }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(if (lockSlug) "Edit Store Page" else "Add Store Page")
        },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.verticalScroll(rememberScrollState()),
            ) {
                OutlinedTextField(
                    value = titleEn,
                    onValueChange = {
                        titleEn = it
                        if (!slugTouched && !lockSlug) {
                            slug = it.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').take(80)
                        }
                    },
                    label = { Text("Title (English) *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("page_editor_title_en_input"),
                )
                OutlinedTextField(
                    value = titleUr,
                    onValueChange = { titleUr = it },
                    label = { Text("Title (Urdu)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("page_editor_title_ur_input"),
                )
                OutlinedTextField(
                    value = slug,
                    onValueChange = {
                        slugTouched = true
                        slug = it.lowercase().replace(Regex("[^a-z0-9-]+"), "-").take(80)
                    },
                    enabled = !lockSlug,
                    isError = slug.isNotBlank() && !slugValid,
                    label = { Text("Slug / URL ID *") },
                    supportingText = {
                        Text(
                            if (lockSlug) "Slug is locked after creation"
                            else if (slug.isNotBlank() && !slugValid) "Use 2-80 lowercase letters, numbers, or hyphens"
                            else "Example: privacy-policy, about-us"
                        )
                    },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("page_editor_slug_input"),
                )
                Text("Placement", style = MaterialTheme.typography.labelMedium)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("legal", "developer", "footer", "home", "all")) { p ->
                        FilterChip(
                            selected = placement == p,
                            onClick = { placement = p },
                            label = { Text(p) },
                        )
                    }
                }
                OutlinedTextField(
                    value = sortOrder,
                    onValueChange = { sortOrder = it.filter(Char::isDigit).take(4) },
                    label = { Text("Sort Order (0-1000)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = summaryEn,
                    onValueChange = { summaryEn = it },
                    label = { Text("Short Summary (English)") },
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = summaryUr,
                    onValueChange = { summaryUr = it },
                    label = { Text("Short Summary (Urdu)") },
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = bodyEn,
                    onValueChange = { bodyEn = it },
                    label = { Text("Page Content (English)") },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth().testTag("page_editor_body_en_input"),
                )
                OutlinedTextField(
                    value = bodyUr,
                    onValueChange = { bodyUr = it },
                    label = { Text("Page Content (Urdu)") },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth(),
                )
                if (onUploadCoverImage != null) {
                    OutlinedButton(
                        enabled = !busy,
                        onClick = {
                            pageCoverPicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        },
                        modifier = Modifier.fillMaxWidth().testTag("page_editor_upload_cover_button"),
                    ) {
                        Icon(Icons.Rounded.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Upload Cover Image")
                    }
                }
                OutlinedTextField(
                    value = coverImageUrl,
                    onValueChange = { coverImageUrl = it },
                    isError = coverInvalid,
                    label = { Text("Cover Image HTTPS URL") },
                    supportingText = if (coverInvalid) { { Text("Must start with https://") } } else null,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = externalUrl,
                    onValueChange = { externalUrl = it },
                    isError = extInvalid,
                    label = { Text("External Link HTTPS URL (optional)") },
                    supportingText = if (extInvalid) { { Text("Must start with https://") } } else null,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                PageToggleRow("Published (Active)", active) { active = it }
                PageToggleRow("Show in Menu / Footer", showInMenu) { showInMenu = it }
            }
        },
        confirmButton = {
            Button(
                enabled = titleEn.isNotBlank() && slugValid && !coverInvalid && !extInvalid && !busy,
                onClick = {
                    onSave(
                        StorePageDraft(
                            pageId = if (lockSlug) editing?.docId?.ifBlank { editing.slug } else null,
                            slug = cleanSlug,
                            titleEn = titleEn.trim(),
                            titleUr = titleUr.trim(),
                            summaryEn = summaryEn.trim(),
                            summaryUr = summaryUr.trim(),
                            bodyEn = bodyEn.trim(),
                            bodyUr = bodyUr.trim(),
                            coverImageUrl = coverImageUrl.trim(),
                            externalUrl = externalUrl.trim(),
                            placement = placement,
                            showInMenu = showInMenu,
                            sortOrder = (sortOrder.toLongOrNull() ?: 0L).coerceIn(0L, 1000L),
                            active = active,
                        )
                    )
                },
                modifier = Modifier.testTag("page_editor_save_button"),
            ) {
                Text(strings.save)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(strings.cancel)
            }
        },
    )
}

@Composable
fun StorePageDeleteDialog(
    target: StorePageRecord,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit,
) {
    val strings = LocalBarqStrings.current
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Delete Page?") },
        text = { Text("Delete \"${target.titleEn}\" (/${target.slug}) permanently from all store surfaces?") },
        confirmButton = {
            Button(
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                onClick = onConfirm,
                modifier = Modifier.testTag("page_delete_confirm_button"),
            ) {
                Text("Delete")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(strings.cancel)
            }
        },
    )
}

@Composable
private fun PageToggleRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
