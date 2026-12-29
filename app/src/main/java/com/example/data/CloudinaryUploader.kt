package com.example.data

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit

class CloudinaryUploader(
    private val context: Context,
    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .build(),
) {
    companion object {
        const val CLOUD_NAME = "ddsesjnz7"
        const val UPLOAD_PRESET = "ml_default"
        const val IMAGE_UPLOAD_URL = "https://api.cloudinary.com/v1_1/$CLOUD_NAME/image/upload"
        private const val MAX_IMAGE_BYTES = 5 * 1024 * 1024
        private val ALLOWED_MIME_TYPES = setOf("image/png", "image/jpeg", "image/webp")
    }

    suspend fun uploadImage(uri: Uri, folder: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val mimeType = resolveMimeType(uri)
                ?: throw IllegalArgumentException("Only PNG, JPEG, or WebP images are permitted.")

            val fileName = resolveFileName(uri, mimeType)
            val bytes = readLimitedBytes(uri, MAX_IMAGE_BYTES)

            val safeFolder = folder.trim('/').replace(Regex("[^a-zA-Z0-9_/-]"), "_")
                .ifBlank { "uploads" }

            val requestBody = MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("upload_preset", UPLOAD_PRESET)
                .addFormDataPart("folder", "barq-app-store/android/$safeFolder")
                .addFormDataPart(
                    "file",
                    fileName,
                    bytes.toRequestBody(mimeType.toMediaType()),
                )
                .build()

            val request = Request.Builder()
                .url(IMAGE_UPLOAD_URL)
                .post(requestBody)
                .build()

            client.newCall(request).execute().use { response ->
                val rawBody = response.body?.string().orEmpty()
                val json = runCatching { JSONObject(rawBody) }.getOrNull()
                if (!response.isSuccessful) {
                    val apiError = json?.optJSONObject("error")?.optString("message").orEmpty()
                    throw IllegalStateException(
                        apiError.ifBlank { "Cloudinary upload failed (${response.code})." },
                    )
                }
                val secureUrl = json?.optString("secure_url").orEmpty()
                if (!secureUrl.startsWith("https://")) {
                    throw IllegalStateException("Cloudinary did not return a valid HTTPS URL.")
                }
                secureUrl
            }
        }
    }

    private fun resolveMimeType(uri: Uri): String? {
        val raw = context.contentResolver.getType(uri)?.lowercase()
        if (raw == "image/jpg") return "image/jpeg"
        if (raw in ALLOWED_MIME_TYPES) return raw

        val lowerName = uri.lastPathSegment?.lowercase().orEmpty()
        return when {
            lowerName.endsWith(".png") -> "image/png"
            lowerName.endsWith(".webp") -> "image/webp"
            lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg") -> "image/jpeg"
            else -> null
        }
    }

    private fun resolveFileName(uri: Uri, mimeType: String): String {
        val ext = when (mimeType) {
            "image/png" -> "png"
            "image/webp" -> "webp"
            else -> "jpg"
        }
        val queriedName = runCatching {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        }.getOrNull()
        val base = queriedName?.replace(Regex("[^a-zA-Z0-9._-]"), "_")?.take(60)
        return if (!base.isNullOrBlank()) base else "upload_${System.currentTimeMillis()}.$ext"
    }

    private fun readLimitedBytes(uri: Uri, maxBytes: Int): ByteArray {
        val input = context.contentResolver.openInputStream(uri)
            ?: throw IllegalStateException("Unable to open selected image.")
        return input.use { stream ->
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(16 * 1024)
            var total = 0
            while (true) {
                val read = stream.read(buffer)
                if (read <= 0) break
                total += read
                if (total > maxBytes) {
                    throw IllegalArgumentException("Image exceeds max size (5 MB).")
                }
                out.write(buffer, 0, read)
            }
            if (total == 0) {
                throw IllegalArgumentException("Selected image file is empty.")
            }
            out.toByteArray()
        }
    }
}
