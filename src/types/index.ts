export type ShoppingPlatform = 'Meesho' | 'Amazon' | 'Flipkart';

export type ProductStatus = 'published' | 'draft';

export type ModelShape =
  | 'audio'
  | 'watch'
  | 'apparel'
  | 'appliance'
  | 'footwear'
  | 'vessel'
  | 'gem'
  | 'device';

export type EnvironmentPreset =
  | 'cyber-atelier'
  | 'obsidian-tailor'
  | 'quantum-lab'
  | 'culinary-vault'
  | 'violet-prism'
  | 'kinetic-track'
  | 'aurora-prism'
  | 'atelier-noir'
  | 'gilded-vault'
  | 'pulse-grid'
  | 'nebula-loft';

export interface ProductImageItem {
  url: string;
  thumbnailUrl?: string;
  alt?: string;
}

export interface ProductSpecification {
  label: string;
  value: string;
}

export interface ProductVariant {
  name: string;
  options: string[];
}

export interface RetailerOffer {
  platform: ShoppingPlatform;
  affiliateUrl: string;
  currentPrice: number;
  originalPrice?: number;
  note?: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  categorySlug: string;
  categoryName?: string;
  subcategory?: string;
  brand?: string;
  platform: ShoppingPlatform;
  currentPrice: number;
  originalPrice?: number;
  discountPercent?: number;
  rating?: number;
  reviewCount?: number;
  mainImageUrl: string;
  mainThumbnailUrl?: string;
  galleryImages?: ProductImageItem[];
  specifications?: ProductSpecification[];
  variants?: ProductVariant[];
  affiliateUrl: string;
  retailerOffers?: RetailerOffer[];
  lastPriceVerifiedAt?: string;
  status: ProductStatus;
  isFeatured: boolean;
  isTrending: boolean;
  modelShape?: ModelShape;
  modelUrl?: string;
  clickCount?: number;
  affiliateClickCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  environmentPreset: EnvironmentPreset;
  accentColor?: string;
  isVisible: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  productIds: string[];
  isVisible: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl: string;
  destinationUrl: string;
  ctaLabel?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  role: 'customer' | 'admin';
  isBlocked: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WishlistItem {
  userId: string;
  productId: string;
  createdAt?: unknown;
}

export interface CartItem {
  id: string;
  userId: string;
  productId: string;
  variantLabel?: string;
  quantity: number;
  createdAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface ProductClickEvent {
  id: string;
  productId: string;
  categorySlug?: string;
  platform: ShoppingPlatform;
  userId?: string;
  createdAt?: unknown;
}

export interface AffiliateClickEvent {
  id: string;
  productId: string;
  platform: ShoppingPlatform;
  affiliateUrl: string;
  campaign?: string;
  userId?: string;
  createdAt?: unknown;
}

export interface WebsiteSettings {
  siteName: string;
  tagline?: string;
  logoUrl?: string;
  faviconUrl?: string;
  heroTitle: string;
  heroSubtitle?: string;
  contactEmail?: string;
  seoTitle?: string;
  seoDescription?: string;
  footerText?: string;
  affiliateDisclosure: string;
  updatedAt?: unknown;
}

export interface AdminActivityLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt?: unknown;
}

export type LegalPageSlug =
  | 'privacy-policy'
  | 'terms-and-conditions'
  | 'affiliate-disclosure'
  | 'disclaimer'
  | 'cookie-policy'
  | 'contact-us'
  | 'grievance-policy'
  | 'copyright-ip-policy'
  | 'purchases-shipping-returns';

export interface LegalSection {
  heading: string;
  body: string;
  requiresLegalReview?: boolean;
}

export interface LegalPageDoc {
  id: LegalPageSlug | string;
  slug: LegalPageSlug | string;
  title: string;
  summary: string;
  sections: LegalSection[];
  status: 'published' | 'draft';
  lastReviewedAt: string;
  version: number;
  lawyerReviewNotes?: string;
  requiresLegalReview?: boolean;
  sortOrder: number;
  updatedBy?: string;
  updatedAt?: unknown;
}

export type PartnerAccountStatus =
  | 'approved'
  | 'pending_approval'
  | 'paused'
  | 'inactive';

export interface AffiliatePartnerConfig {
  id: string;
  platformKey: string;
  partnerName: string;
  accountStatus: PartnerAccountStatus;
  disclosureText: string;
  approvedDomains: string[];
  trackingParamName?: string;
  trackingTagValue?: string;
  logoUrl?: string;
  logoAuthorised: boolean;
  linkAndContentRules: string;
  programTermsUrl?: string;
  privacyPolicyUrl?: string;
  updatedAt?: unknown;
}

export interface LegalComplianceSettings {
  brandName: string;
  contactEmail: string;
  legalOwnerPlaceholder: string;
  businessEntityStatus: string;
  registeredAddressPlaceholder: string;
  phonePlaceholder: string;
  grievanceOfficerPlaceholder: string;
  gstinPanPlaceholder: string;
  amazonRequiredStatement: string;
  productPriceNotice: string;
  defaultAffiliateLabel: string;
  analyticsConsentRequired: boolean;
  cookieRetentionDays: number;
  dataRetentionSummary: string;
  updatedAt?: unknown;
}

export interface PolicyChangeLog {
  id: string;
  pageId: string;
  pageTitle: string;
  version: number;
  changeSummary: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export type GrievanceCategory =
  | 'General Website Inquiry'
  | 'Broken Link / Incorrect Product Info'
  | 'Privacy / Data Deletion Request'
  | 'Grievance / Complaint'
  | 'Affiliate Compliance Question';

export type GrievanceStatus = 'open' | 'in_review' | 'resolved' | 'closed';

export interface GrievanceReport {
  id: string;
  referenceNumber: string;
  category: GrievanceCategory;
  senderName: string;
  senderEmail: string;
  orderOrProductRef?: string;
  message: string;
  consentAcknowledged: boolean;
  status: GrievanceStatus;
  adminResponseNote?: string;
  userId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type IpReportType =
  | 'Copyright Infringement'
  | 'Unauthorised Product Image'
  | 'Trademark Misuse'
  | 'Incorrect Attribution'
  | 'Other IP Issue';

export type IpReportStatus =
  | 'open'
  | 'under_review'
  | 'removed'
  | 'resolved'
  | 'rejected';

export interface IpInfringementReport {
  id: string;
  referenceNumber: string;
  reportType: IpReportType;
  claimantName: string;
  claimantEmail: string;
  affectedUrlOrProduct: string;
  ownershipDetails: string;
  requestedAction: 'Remove Content' | 'Update Attribution' | 'Replace Image';
  goodFaithDeclaration: boolean;
  status: IpReportStatus;
  adminResolutionNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CookiePreferences {
  essential: true;
  analytics: boolean;
  affiliateTelemetry: boolean;
  decidedAt: string | null;
  version: number;
}

export interface UserStyleCollection {
  id: string;
  userId?: string;
  name: string;
  description?: string;
  productIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnalyticsCommissionConfig {
  conversionRatePercent: number;
  platformRatesPercent: Record<ShoppingPlatform, number>;
}

export interface DatabaseFailureLog {
  id: string;
  operation: string;
  path: string;
  message: string;
  createdAt: string;
}

export interface SystemBackupRecord {
  id: string;
  label: string;
  checksum: string;
  createdBy: string;
  counts: {
    products: number;
    categories: number;
    collections: number;
    banners: number;
    legalPages: number;
    affiliatePartners: number;
  };
  snapshot: {
    products: Product[];
    categories: Category[];
    collections: Collection[];
    banners: Banner[];
    legalPages: LegalPageDoc[];
    affiliatePartners: AffiliatePartnerConfig[];
    websiteSettings?: WebsiteSettings;
    legalSettings?: LegalComplianceSettings;
  };
  createdAt?: unknown;
}
