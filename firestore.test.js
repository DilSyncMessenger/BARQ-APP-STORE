const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_user_1";
const BOB_UID = "bob_dev_2";
const CAROL_UID = "carol_dev_3";
const MOD_ADMIN_UID = "mod_admin_4";
const ADMIN_UID = "admin_super_3";
const ADMIN_EMAIL = "barqappofficial@gmail.com";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  if (testEnv) await testEnv.clearFirestore();
});

const past = () => new Date(Date.now() - 5000);

function adminDb() {
  return testEnv
    .authenticatedContext(ADMIN_UID, {
      email: ADMIN_EMAIL,
      email_verified: true,
    })
    .firestore();
}

function baseAppPayload(developerId, overrides = {}) {
  const ts = past();
  return {
    appName: "Barq Utility",
    packageName: "com.barq.utility",
    developerId,
    developerName: "Barq Studio",
    categoryId: "tools",
    categoryName: "Tools",
    appIconUrl: "",
    screenshots: [],
    shortDescription: "Fast Android utility app",
    fullDescription: "A verified fast utility app built for Barq App Store.",
    whatsNew: "Initial release",
    versionName: "1.0.0",
    versionCode: 2,
    minimumSdk: 24,
    apkDownloadUrl: "https://example.com/app.apk",
    apkSha256: "abc123",
    signingCertificateFingerprint: "",
    fileSize: 1024000,
    privacyPolicyUrl: "https://barqstore.app/privacy",
    supportEmail: ADMIN_EMAIL,
    permissionsList: [],
    approvalStatus: "pending",
    publicationStatus: "unpublished",
    featured: false,
    trending: false,
    recommended: false,
    rightsConfirmed: true,
    totalDownloads: 0,
    averageRating: 0,
    reviewCount: 0,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

test("Unauthenticated users cannot read or write marketplace data", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(
    db.collection("apps").where("approvalStatus", "==", "published").get()
  );
  await assertFails(
    db.collection("categories").where("active", "==", true).get()
  );
  await assertFails(db.collection("users").doc(ALICE_UID).get());
});

test("User profile isolation and anti-privilege-escalation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = past();

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Alice",
      email: "alice@example.com",
      photoUrl: "",
      role: "user",
      accountStatus: "active",
      preferredLanguage: "en",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Cross-user read denied
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());

  // Self role escalation denied
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      role: "super_admin",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
});

test("Unverified email spoofing admin is strictly rejected", async () => {
  const spoofDb = testEnv
    .authenticatedContext("attacker_uid", {
      email: ADMIN_EMAIL,
      email_verified: false,
    })
    .firestore();

  const ts = past();
  await assertFails(
    spoofDb.collection("categories").doc("games").set({
      nameEn: "Games",
      nameUr: "گیمز",
      iconKey: "games",
      sortOrder: 0,
      active: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );
});

test("Super Admin vs regular Admin RBAC separation on admin_users and users.role", async () => {
  const superDb = adminDb();
  const ts = past();

  // Super Admin creates a regular admin and Alice user
  await assertSucceeds(
    superDb.collection("admin_users").doc(MOD_ADMIN_UID).set({
      adminId: MOD_ADMIN_UID,
      email: "mod@barqstore.app",
      displayName: "Moderator",
      level: "admin",
      mfaRequired: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Alice",
      email: "alice@example.com",
      role: "user",
      accountStatus: "active",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  const modDb = testEnv.authenticatedContext(MOD_ADMIN_UID).firestore();

  // Regular admin CAN suspend a user
  await assertSucceeds(
    modDb.collection("users").doc(ALICE_UID).update({
      accountStatus: "suspended",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Regular admin CANNOT change users.role
  await assertFails(
    modDb.collection("users").doc(ALICE_UID).update({
      role: "super_admin",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Regular admin CANNOT create/promote admin_users
  await assertFails(
    modDb.collection("admin_users").doc(ALICE_UID).set({
      adminId: ALICE_UID,
      email: "alice@example.com",
      level: "super_admin",
      createdAt: ts,
    })
  );
});

test("Developer registration requires pending status and prevents self-approval", async () => {
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = past();

  // Cannot self-register directly as approved
  await assertFails(
    bobDb.collection("developers").doc(BOB_UID).set({
      developerId: BOB_UID,
      fullName: "Bob Dev",
      developerName: "Bob Studio",
      email: "bob@example.com",
      country: "Pakistan",
      description: "Building quality Android apps.",
      status: "approved",
      accountStatus: "approved",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Valid pending registration succeeds with accountStatus parity
  await assertSucceeds(
    bobDb.collection("developers").doc(BOB_UID).set({
      developerId: BOB_UID,
      fullName: "Bob Dev",
      developerName: "Bob Studio",
      email: "bob@example.com",
      country: "Pakistan",
      description: "Building quality Android apps.",
      status: "pending",
      accountStatus: "pending",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Developer cannot self-approve
  await assertFails(
    bobDb.collection("developers").doc(BOB_UID).update({
      status: "approved",
      accountStatus: "approved",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
});

test("package_registry atomic duplicate lock and developer app update guards", async () => {
  const superDb = adminDb();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const carolDb = testEnv.authenticatedContext(CAROL_UID).firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = past();

  // Seed approved developers Bob and Carol (register as pending, then Super Admin approves)
  for (const [devDb, uid, name] of [
    [bobDb, BOB_UID, "Bob Studio"],
    [carolDb, CAROL_UID, "Carol Studio"],
  ]) {
    await assertSucceeds(
      devDb.collection("developers").doc(uid).set({
        developerId: uid,
        fullName: name,
        developerName: name,
        email: `${uid}@example.com`,
        country: "Pakistan",
        description: "Verified Android studio.",
        status: "pending",
        accountStatus: "pending",
        createdAt: ts,
        updatedAt: ts,
      })
    );
    await assertSucceeds(
      superDb.collection("developers").doc(uid).update({
        status: "approved",
        accountStatus: "approved",
        updatedAt: new Date(Date.now() - 2000),
      })
    );
  }

  // Unapproved regular user cannot reserve a package name
  await assertFails(
    aliceDb.collection("package_registry").doc("com_barq_utility").set({
      packageName: "com.barq.utility",
      appId: "app_fake",
      developerId: ALICE_UID,
      createdAt: ts,
    })
  );

  // Bob reserves com.barq.utility once
  await assertSucceeds(
    bobDb.collection("package_registry").doc("com_barq_utility").set({
      packageName: "com.barq.utility",
      appId: "app_bob",
      developerId: BOB_UID,
      createdAt: ts,
    })
  );

  // Carol cannot overwrite Bob's package lock
  await assertFails(
    carolDb.collection("package_registry").doc("com_barq_utility").set({
      packageName: "com.barq.utility",
      appId: "app_carol",
      developerId: CAROL_UID,
      createdAt: ts,
    })
  );

  // Bob cannot update or delete his own lock
  await assertFails(
    bobDb.collection("package_registry").doc("com_barq_utility").update({
      appId: "app_other",
    })
  );
  await assertFails(
    bobDb.collection("package_registry").doc("com_barq_utility").delete()
  );

  // Bob creates pending app (versionCode 2)
  await assertSucceeds(
    bobDb.collection("apps").doc("app_bob").set(baseAppPayload(BOB_UID))
  );

  // Approved developer Bob CAN bump versionCode 2 -> 3 while keeping status pending
  await assertSucceeds(
    bobDb.collection("apps").doc("app_bob").update({
      versionCode: 3,
      versionName: "1.1.0",
      updatedAt: new Date(Date.now() - 1500),
    })
  );

  // Bob cannot downgrade versionCode
  await assertFails(
    bobDb.collection("apps").doc("app_bob").update({
      versionCode: 2,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Bob cannot self-publish
  await assertFails(
    bobDb.collection("apps").doc("app_bob").update({
      approvalStatus: "published",
      publicationStatus: "published",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Suspend Bob -> Bob can NO LONGER push updates to his own app
  await assertSucceeds(
    superDb.collection("developers").doc(BOB_UID).update({
      status: "suspended",
      accountStatus: "suspended",
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    bobDb.collection("apps").doc("app_bob").update({
      versionCode: 3,
      versionName: "1.1.0",
      updatedAt: new Date(Date.now() - 200),
    })
  );
});

test("Verified Super Admin can manage apps, users get +1 download only, audit logs are immutable", async () => {
  const db = adminDb();
  const ts = past();

  await assertSucceeds(
    db.collection("categories").doc("tools").set({
      nameEn: "Tools",
      nameUr: "ٹولز",
      iconKey: "tools",
      sortOrder: 1,
      active: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    db
      .collection("apps")
      .doc("app_one")
      .set(
        baseAppPayload(ADMIN_UID, {
          approvalStatus: "published",
          publicationStatus: "published",
          featured: true,
          recommended: true,
          publishedAt: ts,
        })
      )
  );

  // Regular user can list published apps and increment download counter by +1
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  await assertSucceeds(
    aliceDb.collection("apps").where("approvalStatus", "==", "published").get()
  );
  await assertSucceeds(
    aliceDb.collection("apps").doc("app_one").update({
      totalDownloads: 1,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Regular user cannot inflate downloads by +100 or change featured flag
  await assertFails(
    aliceDb.collection("apps").doc("app_one").update({
      totalDownloads: 100,
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    aliceDb.collection("apps").doc("app_one").update({
      featured: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Unfiltered apps query denied for regular user
  await assertFails(aliceDb.collection("apps").get());

  // Audit logs can be created by admin but NEVER updated or deleted
  await assertSucceeds(
    db.collection("audit_logs").doc("log_1").set({
      actorId: ADMIN_UID,
      actorEmail: ADMIN_EMAIL,
      action: "PUBLISH_APP",
      targetCollection: "apps",
      targetId: "app_one",
      summary: "Published Barq Utility",
      createdAt: ts,
    })
  );
  await assertFails(
    db.collection("audit_logs").doc("log_1").update({
      summary: "Tampered",
    })
  );
  await assertFails(db.collection("audit_logs").doc("log_1").delete());
});

test("security_scans are server-write-only and isolated to owning developer and admins", async () => {
  const superDb = adminDb();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const carolDb = testEnv.authenticatedContext(CAROL_UID).firestore();

  // Seed scan doc via rules-disabled admin context (simulating Cloud Functions Admin SDK)
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection("security_scans").doc("scan_bob_1").set({
      appId: "app_bob",
      developerId: BOB_UID,
      validApkStructure: true,
      sha256: "0".repeat(64),
      malwareScanStatus: "provider_unconfigured",
      passedRequiredChecks: true,
      scannedAt: past(),
    });
  });

  // Owning developer and Super Admin CAN read
  await assertSucceeds(bobDb.collection("security_scans").doc("scan_bob_1").get());
  await assertSucceeds(superDb.collection("security_scans").doc("scan_bob_1").get());

  // Cross-developer read is DENIED
  await assertFails(carolDb.collection("security_scans").doc("scan_bob_1").get());

  // Even Super Admin CANNOT forge, overwrite, or delete scan results from client SDK
  await assertFails(
    superDb.collection("security_scans").doc("scan_fake").set({
      appId: "app_bob",
      developerId: BOB_UID,
      passedRequiredChecks: true,
    })
  );
  await assertFails(
    superDb.collection("security_scans").doc("scan_bob_1").update({
      malwareScanStatus: "clean",
    })
  );
  await assertFails(
    superDb.collection("security_scans").doc("scan_bob_1").delete()
  );
});

test("Phase 6 download statuses allowed, invalid statuses & client counted tampering denied", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = past();

  const baseDl = (status, extra = {}) => ({
    userId: ALICE_UID,
    appId: "app_one",
    appName: "Barq Utility",
    packageName: "com.barq.utility",
    appIconUrl: "",
    versionName: "1.0.0",
    versionCode: 2,
    fileSize: 1024000,
    sha256Verified: false,
    counted: false,
    bytesDownloaded: 0,
    errorMessage: "",
    status,
    createdAt: ts,
    updatedAt: ts,
    ...extra,
  });

  // Valid lifecycle statuses succeed
  const ref = aliceDb.collection("downloads").doc(`${ALICE_UID}_app_one_v2`);
  await assertSucceeds(ref.set(baseDl("waiting")));
  for (const st of ["downloading", "paused", "cancelled", "failed", "completed", "installed"]) {
    await assertSucceeds(
      ref.update({
        status: st,
        bytesDownloaded: st === "completed" ? 1024000 : 512000,
        sha256Verified: st === "completed" || st === "installed",
        updatedAt: new Date(Date.now() - 500),
      })
    );
  }

  // Client CANNOT tamper with server-owned counted flag
  await assertFails(
    ref.update({
      counted: true,
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // Client CANNOT create a record with counted: true
  await assertFails(
    aliceDb.collection("downloads").doc(`${ALICE_UID}_app_two_v1`).set(
      baseDl("completed", { counted: true })
    )
  );

  // Invalid status denied
  await assertFails(
    aliceDb.collection("downloads").doc(`${ALICE_UID}_app_bad_v1`).set(
      baseDl("silent_install")
    )
  );
});

test("Phase 7 FCM tokens, notification prefs, read states, campaigns & analytics security", async () => {
  const superDb = adminDb();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = past();

  // Alice creates profile with notificationPrefs + lastActiveAt
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Alice",
      email: "alice@example.com",
      role: "user",
      accountStatus: "active",
      notificationPrefs: {
        pushEnabled: true,
        newApps: true,
        appUpdates: true,
        featuredApps: false,
        developerStatus: true,
        appStatus: true,
        securityAlerts: true,
        maintenanceAlerts: true,
      },
      lastActiveAt: ts,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Alice can store & update her own FCM device token
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("devices").doc("dev_hash_1").set({
      token: "fcm_token_example_1234567890_abcdef",
      platform: "android",
      appVersion: "1.0",
      updatedAt: ts,
    })
  );

  // Bob CANNOT read Alice's FCM device token
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("devices").doc("dev_hash_1").get()
  );

  // Admin cannot even read raw client device tokens directly
  await assertFails(
    superDb.collection("users").doc(ALICE_UID).collection("devices").doc("dev_hash_1").get()
  );

  // Alice can mark notifications read privately; Bob cannot read/write Alice's state
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("notification_state").doc("notif_1").set({
      notificationId: "notif_1",
      read: true,
      readAt: ts,
    })
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("notification_state").doc("notif_1").get()
  );

  // All Phase 7 notification types accepted for Admin
  for (const type of [
    "new_app",
    "app_update",
    "featured_app",
    "developer_approval",
    "developer_rejection",
    "app_approval",
    "app_rejection",
    "security_alert",
    "maintenance_alert",
  ]) {
    await assertSucceeds(
      superDb.collection("notifications").doc(`n_${type}`).set({
        recipientId: "all_users",
        targetAudience: "all_users",
        type,
        title: `Test ${type}`,
        body: "Automated rules check",
        senderId: ADMIN_UID,
        createdAt: ts,
      })
    );
  }

  // Regular user CANNOT forge notifications
  await assertFails(
    aliceDb.collection("notifications").doc("n_spoof").set({
      recipientId: "all_users",
      type: "security_alert",
      title: "Fake alert",
      body: "Spoof",
      senderId: ALICE_UID,
      createdAt: ts,
    })
  );

  // notification_campaigns & analytics_daily are strictly server-write-only
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection("notification_campaigns").doc("camp_1").set({
      targetAudience: "all_users",
      type: "featured_app",
      title: "Spotlight",
      body: "Featured app",
      senderId: ADMIN_UID,
      createdAt: ts,
    });
    await ctx.firestore().collection("analytics_daily").doc("2026-12-29").set({
      downloads: 42,
    });
  });

  await assertSucceeds(superDb.collection("notification_campaigns").doc("camp_1").get());
  await assertSucceeds(superDb.collection("analytics_daily").doc("2026-12-29").get());
  await assertFails(aliceDb.collection("notification_campaigns").doc("camp_1").get());
  await assertFails(bobDb.collection("analytics_daily").doc("2026-12-29").get());
  await assertFails(
    superDb.collection("analytics_daily").doc("2026-12-29").set({ downloads: 999999 })
  );
  await assertFails(
    superDb.collection("notification_campaigns").doc("camp_fake").set({
      targetAudience: "all_users",
      type: "security_alert",
      title: "Fake",
      body: "Fake",
      senderId: ADMIN_UID,
      createdAt: ts,
    })
  );
});

test("Phase 8 hardening: bootstrap_lock privacy, rate_limits lockout & APK path ownership", async () => {
  const superDb = adminDb();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = past();

  // Seed bootstrap_lock and rate_limits via Admin SDK bypass
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection("system_settings").doc("bootstrap_lock").set({
      superAdminUid: ADMIN_UID,
      storeName: "Barq App Store",
    });
    await ctx.firestore().collection("system_settings").doc("global").set({
      storeName: "Barq App Store",
      storeDescription: "Verified store",
      contactEmail: ADMIN_EMAIL,
      privacyPolicyUrl: "",
      termsUrl: "",
      maintenanceMode: false,
      registrationsOpen: true,
      downloadsEnabled: true,
      defaultLanguage: "en",
      updatedAt: ts,
    });
    await ctx.firestore().collection("rate_limits").doc("alice_submit_review").set({
      count: 5,
      windowStart: Date.now(),
    });
  });

  // Regular users CAN read global settings, CANNOT read bootstrap_lock or list system_settings
  await assertSucceeds(aliceDb.collection("system_settings").doc("global").get());
  await assertFails(aliceDb.collection("system_settings").doc("bootstrap_lock").get());
  await assertFails(aliceDb.collection("system_settings").get());

  // Admins CAN read bootstrap_lock
  await assertSucceeds(superDb.collection("system_settings").doc("bootstrap_lock").get());

  // rate_limits are strictly server-only (even Super Admin cannot read/tamper)
  await assertFails(aliceDb.collection("rate_limits").doc("alice_submit_review").get());
  await assertFails(superDb.collection("rate_limits").doc("alice_submit_review").get());
  await assertFails(
    superDb.collection("rate_limits").doc("alice_submit_review").set({ count: 0 })
  );

  // Register and approve Bob as developer
  await assertSucceeds(
    bobDb.collection("developers").doc(BOB_UID).set({
      developerId: BOB_UID,
      fullName: "Bob Dev",
      developerName: "Bob Studio",
      email: "bob@example.com",
      country: "Pakistan",
      description: "Verified Android studio.",
      status: "pending",
      accountStatus: "pending",
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(
    superDb.collection("developers").doc(BOB_UID).update({
      status: "approved",
      accountStatus: "approved",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Bob CANNOT reference another developer's APK storage path or path traversal
  await assertFails(
    bobDb.collection("apps").doc("app_evil_cross").set(
      baseAppPayload(BOB_UID, {
        apkStoragePath: `apks/${CAROL_UID}/app_carol/stolen.apk`,
      })
    )
  );
  await assertFails(
    bobDb.collection("apps").doc("app_evil_trav").set(
      baseAppPayload(BOB_UID, {
        apkStoragePath: `apks/${BOB_UID}/../${CAROL_UID}/evil.apk`,
      })
    )
  );

  // Bob CAN reference his own valid APK storage path
  await assertSucceeds(
    bobDb.collection("apps").doc("app_bob_valid").set(
      baseAppPayload(BOB_UID, {
        apkStoragePath: `apks/${BOB_UID}/app_bob_valid/release_v1.apk`,
      })
    )
  );
});


