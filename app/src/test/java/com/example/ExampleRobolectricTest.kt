package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.data.isFirebaseInitialized
import com.example.data.safeFirebaseAuth
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

  @Test
  fun `read string from context`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val appName = context.getString(R.string.app_name)
    assertTrue("Expected non-blank app_name", appName.isNotBlank())
  }

  @Test
  fun `safeFirebaseAuth does not crash when Firebase is uninitialized`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val initialized = isFirebaseInitialized(context)
    val auth = safeFirebaseAuth(context)
    if (!initialized) {
      assertNull("Expected null FirebaseAuth when FirebaseApp is not configured", auth)
    }
  }
}
