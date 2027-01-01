import type { Timestamp } from "firebase/firestore";

export type NavSection =
  | "dashboard"
  | "applications"
  | "pending"
  | "published"
  | "rejected"
  | "suspended"
  | "developers"
  | "users"
  | "categories"
  | "reviews"
  | "reports"
  | "banners"
  | "pages"
  | "featured"
  | "notifications"
  | "analytics"
  | "security-logs"
  | "admin-settings"
  | "system-settings";

export type UserRole =
  | "super_admin"
  | "admin"
  | "developer"
  | "user"
  | "guest";

export type ApprovalStatus =
  | "draft"
  | "pending"
  | "scanning"
  | "security_review"
  | "approved"
  | "published"
  | "rejected"
  | "suspended"
  | "archived";

export interface AppRecord {
  id: string;
  appName: string;
  packageName: string;
  developerId: string;
  developerName: string;
  categoryId: string;
  categoryName: string;
  appIconUrl?: string;
  screenshots?: string[];
  shortDescription: string;
  fullDescription: string;
  whatsNew?: string;
  versionName: string;
  versionCode: number;
  minimumSdk: number;
  apkDownloadUrl?: string;
  apkStoragePath?: string;
  apkSha256: string;
  signingCertificateFingerprint?: string;
  fileSize: number;
  privacyPolicyUrl?: string;
  supportEmail?: string;
  permissionsList?: string[];
  approvalStatus: ApprovalStatus;
  publicationStatus: "unpublished" | "published" | "suspended";
  rejectionReason?: string;
  changesRequested?: boolean;
  latestScanId?: string;
  securityScanStatus?: string;
  approvalDate?: Timestamp | null;
  approvedByAdminId?: string;
  approvedApkSha256?: string;
  approvedVersionName?: string;
  approvedVersionCode?: number;
  publishedByAdminId?: string;
  featured: boolean;
  trending: boolean;
  recommended: boolean;
  rightsConfirmed: boolean;
  totalDownloads: number;
  averageRating: number;
  reviewCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  publishedAt?: Timestamp | null;
}

export interface AppVersionRecord {
  id: string;
  appId: string;
  developerId: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  minimumSdk: number;
  whatsNew?: string;
  apkDownloadUrl?: string;
  apkStoragePath?: string;
  apkSha256: string;
  signingCertificateFingerprint?: string;
  fileSize: number;
  approvalStatus: string;
  rejectionReason?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type DeveloperPaymentStatus =
  | "unpaid"
  | "pending_verification"
  | "verified"
  | "rejected"
  | "not_required";

export interface DeveloperRecord {
  id: string;
  developerId: string;
  fullName: string;
  developerName: string;
  email: string;
  mobileNumber?: string;
  country: string;
  description: string;
  website?: string;
  profileImageUrl?: string;
  status: "pending" | "approved" | "rejected" | "suspended";
  accountStatus?: "pending" | "approved" | "rejected" | "suspended";
  rejectionReason?: string;
  paymentStatus?: DeveloperPaymentStatus;
  paymentAmount?: number;
  paymentCurrency?: string;
  paymentMethod?: "" | "bank_transfer" | "jazzcash" | "easypaisa" | "card" | "payment_code" | "other";
  paymentReference?: string;
  paymentCodeUsed?: string;
  paymentProofUrl?: string;
  paymentRejectionReason?: string;
  paymentSubmittedAt?: Timestamp | null;
  paymentVerifiedAt?: Timestamp | null;
  paymentVerifiedBy?: string;
  feeExempt?: boolean;
  freeAppLimitOverride?: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type PaymentCodeStatus = "active" | "used" | "revoked";

export interface PaymentCodeRecord {
  id: string;
  code: string;
  status: PaymentCodeStatus;
  label?: string;
  amount: number;
  currency: string;
  feeExempt: boolean;
  freeAppLimit: number;
  autoApproveDeveloper: boolean;
  assignedEmail?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
  usedBy?: string;
  usedByEmail?: string;
  usedAt?: Timestamp | null;
}

export interface UserRecord {
  id: string;
  userId: string;
  displayName: string;
  email?: string;
  photoUrl?: string;
  role: UserRole;
  accountStatus: "active" | "suspended";
  preferredLanguage?: "en" | "ur";
  lastActiveAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminUserRecord {
  id: string;
  adminId: string;
  email: string;
  displayName?: string;
  level: "super_admin" | "admin" | "moderator";
  mfaRequired?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CategoryRecord {
  id: string;
  nameEn: string;
  nameUr: string;
  iconKey: string;
  bannerUrl?: string;
  sortOrder: number;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BannerRecord {
  id: string;
  titleEn: string;
  titleUr: string;
  subtitleEn: string;
  subtitleUr: string;
  imageUrl?: string;
  artworkKey: string;
  destinationType: "app" | "category" | "none";
  destinationId?: string;
  sortOrder: number;
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type StorePagePlacement = "legal" | "footer" | "home" | "developer" | "all";

export interface StorePageRecord {
  id: string;
  slug: string;
  titleEn: string;
  titleUr?: string;
  summaryEn?: string;
  summaryUr?: string;
  bodyEn?: string;
  bodyUr?: string;
  coverImageUrl?: string;
  externalUrl?: string;
  placement: StorePagePlacement;
  showInMenu: boolean;
  sortOrder: number;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ReviewRecord {
  id: string;
  appId: string;
  appName: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  status: "active" | "hidden" | "removed";
  reportedCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ReportRecord {
  id: string;
  targetType: "app" | "review";
  targetId: string;
  targetName: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string;
  status: "open" | "investigating" | "resolved" | "dismissed";
  resolutionNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DownloadRecord {
  id: string;
  userId: string;
  appId: string;
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  fileSize: number;
  sha256Verified: boolean;
  counted?: boolean;
  developerId?: string;
  categoryName?: string;
  status: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  type: string;
  title: string;
  body: string;
  relatedAppId?: string;
  senderId: string;
  targetAudience?: string;
  campaignId?: string;
  createdAt?: Timestamp | null;
}

export interface NotificationCampaignRecord {
  id: string;
  targetAudience: string;
  recipientCount: number;
  type: string;
  title: string;
  body: string;
  relatedAppId?: string;
  fcmDelivered?: number;
  fcmFailed?: number;
  fcmMessageId?: string;
  senderId: string;
  senderEmail?: string;
  createdAt?: Timestamp | null;
}

export interface AdminAnalyticsPayload {
  generatedAt: number;
  totalDownloads: number;
  verifiedDownloadRecords: number;
  downloads24h: number;
  downloads7d: number;
  downloads30d: number;
  dailyDownloads: Array<{ date: string; downloads: number }>;
  weeklyDownloads: Array<{ week: string; downloads: number }>;
  monthlyDownloads: Array<{ month: string; downloads: number }>;
  totalUsers: number;
  newUsers7d: number;
  newUsers30d: number;
  activeUsers7d: number;
  activeUsers30d: number;
  totalDevelopers: number;
  approvedDevelopers: number;
  totalApplications: number;
  publishedApplications: number;
  averageStoreRating: number;
  totalReviews: number;
  ratingDistribution: Array<{ stars: string; count: number }>;
  topCategories: Array<{ category: string; downloads: number; appCount: number }>;
  mostPopularApps: Array<{
    appId: string;
    appName: string;
    developerName: string;
    categoryName: string;
    totalDownloads: number;
    averageRating: number;
    reviewCount: number;
    approvalStatus: string;
  }>;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp | null;
}

export interface ApprovalHistoryRecord {
  id: string;
  appId: string;
  appName: string;
  developerId: string;
  previousStatus: string;
  newStatus: string;
  reason?: string;
  actorId: string;
  actorEmail?: string;
  createdAt?: Timestamp | null;
}

export interface SystemSettingsRecord {
  storeName: string;
  storeDescription: string;
  contactEmail: string;
  privacyPolicyUrl: string;
  termsUrl: string;
  maintenanceMode: boolean;
  registrationsOpen: boolean;
  downloadsEnabled: boolean;
  defaultLanguage: "en" | "ur";
  storeLogoUrl?: string;
  storeFaviconUrl?: string;
  primaryColorHex?: string;
  storeTaglineEn?: string;
  storeTaglineUr?: string;
  footerText?: string;
  supportWhatsapp?: string;
  websiteUrl?: string;
  developerFeeEnabled?: boolean;
  developerFeeAmount?: number;
  developerFeeCurrency?: string;
  developerFeeAccountTitle?: string;
  developerFeeAccountNumber?: string;
  developerFeeInstructions?: string;
  freeAppModeEnabled?: boolean;
  defaultFreeAppLimit?: number;
  updatedAt?: Timestamp | null;
}

export type MalwareScanStatus =
  | "clean"
  | "suspicious"
  | "malicious"
  | "not_yet_indexed"
  | "provider_unconfigured"
  | "provider_error";

export interface DangerousApiFinding {
  id: string;
  pattern: string;
  severity: string;
  entry: string;
}

export interface SecurityScanRecord {
  id: string;
  appId: string;
  developerId: string;
  apkStoragePath: string;
  validZipHeader: boolean;
  validApkStructure: boolean;
  structureErrors: string[];
  fileSize: number;
  sha256: string;
  sha256MatchedClient: boolean | null;
  entryCount: number;
  hasManifest: boolean;
  hasDex: boolean;
  hasResources: boolean;
  hasV1Signature: boolean;
  hasV2V3SignatureBlock: boolean;
  signingCertFingerprint: string;
  dexFileCount: number;
  detectedPermissions: string[];
  suspiciousPermissions: string[];
  dangerousApis: DangerousApiFinding[];
  malwareScanStatus: MalwareScanStatus;
  malwareProvider: string;
  malwareMaliciousCount: number;
  malwareSuspiciousCount: number;
  malwareMessage: string;
  riskLevel: "low" | "medium" | "high" | "critical";
  passedRequiredChecks: boolean;
  scannedBy: string;
  scannedAt?: Timestamp | null;
}
