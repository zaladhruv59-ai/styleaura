import type {
  AffiliatePartnerConfig,
  Product,
  RetailerOffer,
  ShoppingPlatform,
} from '../types';

export interface TagApplicationResult {
  url: string;
  applied: boolean;
  reason: string;
  matchedPartner?: string;
}

export function normalizeDomain(host: string): string {
  return host.trim().toLowerCase().replace(/^www\./, '');
}

export function matchPartnerByUrlOrPlatform(
  rawUrl: string,
  platform: ShoppingPlatform | undefined,
  partners: AffiliatePartnerConfig[],
): AffiliatePartnerConfig | undefined {
  try {
    const parsed = new URL(rawUrl);
    const host = normalizeDomain(parsed.hostname);
    const byDomain = partners.find((partner) =>
      (partner.approvedDomains || []).some((d) => {
        const clean = normalizeDomain(d);
        return clean && (host === clean || host.endsWith(`.${clean}`));
      }),
    );
    if (byDomain) return byDomain;
  } catch {
    // Fallback to platform key match below
  }

  if (platform) {
    return partners.find(
      (p) => p.platformKey.toLowerCase() === platform.toLowerCase(),
    );
  }
  return undefined;
}

export function applyAffiliateTagToUrl(
  rawUrl: string,
  platform: ShoppingPlatform | undefined,
  partners: AffiliatePartnerConfig[],
  overwriteExisting = false,
): TagApplicationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { url: '', applied: false, reason: 'URL is empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { url: trimmed, applied: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { url: trimmed, applied: false, reason: 'Only HTTP/HTTPS URLs are supported.' };
  }

  const partner = matchPartnerByUrlOrPlatform(trimmed, platform, partners);
  if (!partner) {
    return {
      url: parsed.toString(),
      applied: false,
      reason: 'No matching affiliate partner configuration found.',
    };
  }

  if (partner.accountStatus !== 'approved') {
    return {
      url: parsed.toString(),
      applied: false,
      matchedPartner: partner.partnerName,
      reason: `${partner.partnerName} status is "${partner.accountStatus.replace('_', ' ')}". Tag auto-append is disabled until approved.`,
    };
  }

  const param = (partner.trackingParamName || '').trim();
  const tagValue = (partner.trackingTagValue || '').trim();
  if (!param || !tagValue) {
    return {
      url: parsed.toString(),
      applied: false,
      matchedPartner: partner.partnerName,
      reason: `No tracking parameter/tag ID configured for ${partner.partnerName}.`,
    };
  }

  // Verify URL host matches an approved domain for this partner
  const host = normalizeDomain(parsed.hostname);
  const hostMatchesPartner = (partner.approvedDomains || []).some((d) => {
    const clean = normalizeDomain(d);
    return clean && (host === clean || host.endsWith(`.${clean}`));
  });
  if (!hostMatchesPartner) {
    return {
      url: parsed.toString(),
      applied: false,
      matchedPartner: partner.partnerName,
      reason: `Hostname "${host}" is outside ${partner.partnerName}'s approved domains.`,
    };
  }

  const existing = parsed.searchParams.get(param);
  if (existing && !overwriteExisting) {
    return {
      url: parsed.toString(),
      applied: false,
      matchedPartner: partner.partnerName,
      reason: `Already carries ${param}=${existing}.`,
    };
  }

  parsed.searchParams.set(param, tagValue);
  return {
    url: parsed.toString(),
    applied: true,
    matchedPartner: partner.partnerName,
    reason: `Applied ${param}=${tagValue} for ${partner.partnerName}.`,
  };
}

export function getNormalizedProductOffers(product: Product): RetailerOffer[] {
  const base: RetailerOffer = {
    platform: product.platform,
    affiliateUrl: product.affiliateUrl,
    currentPrice: product.currentPrice,
    originalPrice: product.originalPrice,
    note: 'Primary listing',
  };

  const extras = (product.retailerOffers || []).filter(
    (offer) =>
      offer &&
      offer.platform &&
      offer.affiliateUrl &&
      offer.affiliateUrl.trim().length >= 8 &&
      typeof offer.currentPrice === 'number' &&
      offer.currentPrice >= 0 &&
      !(
        offer.platform === base.platform &&
        offer.affiliateUrl.trim() === base.affiliateUrl.trim()
      ),
  );

  return [base, ...extras];
}

export type AuditIssueCode =
  | 'INVALID_URL'
  | 'UNAPPROVED_DOMAIN'
  | 'MISSING_TRACKING_TAG'
  | 'PARTNER_NOT_APPROVED'
  | 'STALE_PRICE'
  | 'PRICE_INCONSISTENCY'
  | 'MISSING_IMAGE'
  | 'INCOMPLETE_PRODUCT';

export interface ProductAuditFinding {
  productId: string;
  productName: string;
  slug: string;
  platform: ShoppingPlatform;
  offerLabel: string;
  url: string;
  severity: 'critical' | 'warning';
  code: AuditIssueCode;
  message: string;
  canAutoTag: boolean;
}

export interface CatalogAuditSummary {
  totalProducts: number;
  totalOffersChecked: number;
  healthyProducts: number;
  criticalCount: number;
  warningCount: number;
  staleCount: number;
  missingTagCount: number;
  missingImageCount: number;
  findings: ProductAuditFinding[];
}

function isValidImagePath(url: string | undefined): boolean {
  if (!url) return false;
  const clean = url.trim();
  if (!clean) return false;
  if (clean.startsWith('/') && !clean.startsWith('//')) return clean.length >= 4;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseTimestampMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? null : ms;
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().getTime();
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'seconds' in val &&
    typeof (val as { seconds: number }).seconds === 'number'
  ) {
    return (val as { seconds: number }).seconds * 1000;
  }
  return null;
}

export function auditProductCatalog(
  products: Product[],
  partners: AffiliatePartnerConfig[],
  nowMs = Date.now(),
  staleDaysThreshold = 14,
): CatalogAuditSummary {
  const findings: ProductAuditFinding[] = [];
  const unhealthyIds = new Set<string>();
  let totalOffersChecked = 0;
  let staleCount = 0;
  let missingTagCount = 0;
  let missingImageCount = 0;

  const staleWindowMs = staleDaysThreshold * 24 * 60 * 60 * 1000;

  for (const product of products) {
    if (!isValidImagePath(product.mainImageUrl)) {
      missingImageCount += 1;
      unhealthyIds.add(product.id);
      findings.push({
        productId: product.id,
        productName: product.name,
        slug: product.slug,
        platform: product.platform,
        offerLabel: 'Primary Product Image',
        url: product.mainImageUrl || '',
        severity: 'critical',
        code: 'MISSING_IMAGE',
        message: 'Main product image URL is missing or malformed.',
        canAutoTag: false,
      });
    }

    if (!product.description || product.description.trim().length < 20) {
      unhealthyIds.add(product.id);
      findings.push({
        productId: product.id,
        productName: product.name,
        slug: product.slug,
        platform: product.platform,
        offerLabel: 'Catalog Copy',
        url: product.affiliateUrl,
        severity: 'warning',
        code: 'INCOMPLETE_PRODUCT',
        message: 'Product description is missing or too short (< 20 characters).',
        canAutoTag: false,
      });
    }

    const offers = getNormalizedProductOffers(product);
    totalOffersChecked += offers.length;

    // Check price timestamp freshness
    const checkedMs =
      parseTimestampMs(product.lastPriceVerifiedAt) ??
      parseTimestampMs(product.updatedAt) ??
      parseTimestampMs(product.createdAt);

    if (!checkedMs || nowMs - checkedMs > staleWindowMs) {
      staleCount += 1;
      unhealthyIds.add(product.id);
      findings.push({
        productId: product.id,
        productName: product.name,
        slug: product.slug,
        platform: product.platform,
        offerLabel: 'Catalog Pricing',
        url: product.affiliateUrl,
        severity: 'warning',
        code: 'STALE_PRICE',
        message: checkedMs
          ? `Price has not been re-verified in over ${staleDaysThreshold} days.`
          : 'No price-verification timestamp recorded yet.',
        canAutoTag: false,
      });
    }

    for (let i = 0; i < offers.length; i++) {
      const offer = offers[i];
      const offerLabel = i === 0 ? `Primary (${offer.platform})` : `Offer (${offer.platform})`;

      if (
        typeof offer.originalPrice === 'number' &&
        offer.originalPrice > 0 &&
        offer.originalPrice <= offer.currentPrice
      ) {
        unhealthyIds.add(product.id);
        findings.push({
          productId: product.id,
          productName: product.name,
          slug: product.slug,
          platform: offer.platform,
          offerLabel,
          url: offer.affiliateUrl,
          severity: 'warning',
          code: 'PRICE_INCONSISTENCY',
          message: `Original price (${offer.originalPrice}) is not higher than current price (${offer.currentPrice}).`,
          canAutoTag: false,
        });
      }

      let parsed: URL | null = null;
      try {
        parsed = new URL(offer.affiliateUrl);
      } catch {
        parsed = null;
      }

      if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
        unhealthyIds.add(product.id);
        findings.push({
          productId: product.id,
          productName: product.name,
          slug: product.slug,
          platform: offer.platform,
          offerLabel,
          url: offer.affiliateUrl,
          severity: 'critical',
          code: 'INVALID_URL',
          message: 'Affiliate URL is malformed or uses an unsupported protocol.',
          canAutoTag: false,
        });
        continue;
      }

      const partner = partners.find(
        (p) => p.platformKey.toLowerCase() === offer.platform.toLowerCase(),
      );

      if (partner) {
        const host = normalizeDomain(parsed.hostname);
        const domainOk = (partner.approvedDomains || []).some((d) => {
          const clean = normalizeDomain(d);
          return clean && (host === clean || host.endsWith(`.${clean}`));
        });

        if (!domainOk) {
          unhealthyIds.add(product.id);
          findings.push({
            productId: product.id,
            productName: product.name,
            slug: product.slug,
            platform: offer.platform,
            offerLabel,
            url: offer.affiliateUrl,
            severity: 'critical',
            code: 'UNAPPROVED_DOMAIN',
            message: `Domain "${host}" does not match ${partner.partnerName}'s approved domain list.`,
            canAutoTag: false,
          });
          continue;
        }

        if (partner.accountStatus !== 'approved') {
          unhealthyIds.add(product.id);
          findings.push({
            productId: product.id,
            productName: product.name,
            slug: product.slug,
            platform: offer.platform,
            offerLabel,
            url: offer.affiliateUrl,
            severity: 'warning',
            code: 'PARTNER_NOT_APPROVED',
            message: `${partner.partnerName} status is "${partner.accountStatus.replace('_', ' ')}". Link stays non-affiliate until approved.`,
            canAutoTag: false,
          });
          continue;
        }

        const param = (partner.trackingParamName || '').trim();
        const tagVal = (partner.trackingTagValue || '').trim();
        if (param && tagVal) {
          const currentTag = parsed.searchParams.get(param);
          if (!currentTag || currentTag !== tagVal) {
            missingTagCount += 1;
            unhealthyIds.add(product.id);
            findings.push({
              productId: product.id,
              productName: product.name,
              slug: product.slug,
              platform: offer.platform,
              offerLabel,
              url: offer.affiliateUrl,
              severity: 'warning',
              code: 'MISSING_TRACKING_TAG',
              message: currentTag
                ? `Tracking param "${param}" is "${currentTag}" instead of configured "${tagVal}".`
                : `Missing affiliate tag "${param}=${tagVal}".`,
              canAutoTag: true,
            });
          }
        }
      }
    }
  }

  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

  return {
    totalProducts: products.length,
    totalOffersChecked,
    healthyProducts: Math.max(0, products.length - unhealthyIds.size),
    criticalCount,
    warningCount,
    staleCount,
    missingTagCount,
    missingImageCount,
    findings,
  };
}
