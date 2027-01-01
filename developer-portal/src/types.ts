import type { Timestamp } from "firebase/firestore";

export type DevNavSection =
  | "dashboard"
  | "my-apps"
  | "upload-app"
  | "app-updates"
  | "rejections"
  | "analytics"
  | "account-settings";

export type DeveloperStatus = "pending" | "approved" | "rejected" | "suspended";

export type DeveloperPaymentStatus =
  | "unpaid"
  | "pending_verification"
  | "verified"
  | "rejected"
  | "not_required";

export interface SystemSettingsRecord {
  id: string;
  storeName: string;
  supportEmail: string;
  maintenanceMode: boolean;
  minimumSupportedVersion: string;
  featuredBannerTitle: string;
  featuredBannerSubtitle: string;
  allowNewRegistrations: boolean;
  requireManualApproval: boolean;
  maxApkSizeMb: number;
  storeLogoUrl?: string;
  storeFaviconUrl?: string;
  contactEmail?: string;
  privacyPolicyUrl?: string;
  termsUrl?: string;
  registrationsOpen?: boolean;
  downloadsEnabled?: boolean;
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

export interface DeveloperProfile {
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
  status: DeveloperStatus;
  accountStatus?: DeveloperStatus;
  rejectionReason?: string;
  paymentStatus?: DeveloperPaymentStatus;
  paymentAmount?: number;
  paymentCurrency?: string;
  paymentMethod?: string;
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

export interface CategoryRecord {
  id: string;
  nameEn: string;
  nameUr: string;
  iconKey: string;
  sortOrder: number;
  active: boolean;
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

export type MalwareScanStatus =
  | "clean"
  | "suspicious"
  | "malicious"
  | "not_yet_indexed"
  | "provider_unconfigured"
  | "provider_error";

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
  hasManifest: boolean;
  hasDex: boolean;
  hasV1Signature: boolean;
  hasV2V3SignatureBlock: boolean;
  signingCertFingerprint: string;
  detectedPermissions: string[];
  suspiciousPermissions: string[];
  dangerousApis: Array<{ id: string; pattern: string; severity: string; entry: string }>;
  malwareScanStatus: MalwareScanStatus;
  malwareProvider: string;
  malwareMessage: string;
  riskLevel: "low" | "medium" | "high" | "critical";
  passedRequiredChecks: boolean;
  scannedAt?: Timestamp | null;
}

export interface DeveloperAnalyticsPayload {
  generatedAt: number;
  developerId: string;
  totalApps: number;
  publishedApps: number;
  totalDownloads: number;
  totalReviews: number;
  averageRating: number;
  downloads24h: number;
  downloads7d: number;
  downloads30d: number;
  dailyDownloads: Array<{ date: string; downloads: number }>;
  weeklyDownloads: Array<{ week: string; downloads: number }>;
  monthlyDownloads: Array<{ month: string; downloads: number }>;
  apps: Array<{
    appId: string;
    appName: string;
    categoryName: string;
    approvalStatus: string;
    versionName: string;
    totalDownloads: number;
    averageRating: number;
    reviewCount: number;
  }>;
}
