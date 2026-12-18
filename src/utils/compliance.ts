import type {
  AffiliatePartnerConfig,
  LegalComplianceSettings,
  LegalPageDoc,
  LegalPageSlug,
  ShoppingPlatform,
} from '../types';

export const LEGAL_PAGE_ROUTES: Record<LegalPageSlug, string> = {
  'privacy-policy': '/privacy-policy',
  'terms-and-conditions': '/terms',
  'affiliate-disclosure': '/affiliate-disclosure',
  disclaimer: '/disclaimer',
  'cookie-policy': '/cookie-policy',
  'contact-us': '/contact',
  'grievance-policy': '/grievance-policy',
  'copyright-ip-policy': '/copyright-policy',
  'purchases-shipping-returns': '/purchases-shipping-returns',
};

export const AMAZON_ASSOCIATE_STATEMENT =
  'As an Amazon Associate I earn from qualifying purchases.';

export const PRODUCT_PRICE_DISCLAIMER =
  "Product prices, discounts, offers, availability, images, descriptions, delivery details, and seller information may change. Please verify the latest information on the retailer's website before purchasing.";

export const DEFAULT_LEGAL_SETTINGS: LegalComplianceSettings = {
  brandName: 'StyleAura',
  contactEmail: 'zaladhruv60@gmail.com',
  legalOwnerPlaceholder: '[LEGAL_OWNER_OR_BUSINESS_NAME_REQUIRED]',
  businessEntityStatus:
    '[UNCONFIRMED — Confirm Individual / Sole Proprietorship / Partnership / LLP / Private Limited before launch]',
  registeredAddressPlaceholder: '[CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED]',
  phonePlaceholder: '[CONTACT_PHONE_REQUIRED_IF_APPLICABLE]',
  grievanceOfficerPlaceholder:
    '[GRIEVANCE_OFFICER_NAME_AND_DESIGNATED_CONTACT_REQUIRED_IF_APPLICABLE]',
  gstinPanPlaceholder: '[GSTIN_OR_PAN_IF_REGISTERED_AND_APPLICABLE]',
  amazonRequiredStatement: AMAZON_ASSOCIATE_STATEMENT,
  productPriceNotice: PRODUCT_PRICE_DISCLAIMER,
  defaultAffiliateLabel: 'Affiliate link · We may earn a commission',
  analyticsConsentRequired: true,
  cookieRetentionDays: 180,
  dataRetentionSummary:
    'Account profiles and saved wishlists remain stored until deleted by you or upon request. Grievance and copyright records are retained for audit and legal resolution needs and can be removed on verified deletion request where permitted.',
};

export function sanitizeTextInput(raw: string, maxLen = 1000): string {
  const withoutTags = raw.replace(/<[^>]*>/g, '');
  const withoutControls = withoutTags.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  return withoutControls.trim().slice(0, maxLen);
}

export function isValidContactEmail(email: string): boolean {
  const clean = email.trim();
  if (clean.length < 5 || clean.length > 200) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function generateComplianceReference(prefix: 'SA-GRV' | 'SA-IP'): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function validateGrievanceInput(input: {
  senderName: string;
  senderEmail: string;
  category: string;
  orderOrProductRef?: string;
  message: string;
  consentAcknowledged: boolean;
  honeypot?: string;
}): { ok: true; data: { senderName: string; senderEmail: string; orderOrProductRef: string; message: string } } | { ok: false; error: string } {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { ok: false, error: 'Automated submission rejected.' };
  }
  const senderName = sanitizeTextInput(input.senderName, 120);
  const senderEmail = input.senderEmail.trim().slice(0, 200);
  const orderOrProductRef = sanitizeTextInput(input.orderOrProductRef || '', 160);
  const message = sanitizeTextInput(input.message, 2500);

  if (senderName.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  }
  if (!isValidContactEmail(senderEmail)) {
    return { ok: false, error: 'Please provide a valid contact email address.' };
  }
  if (message.length < 15) {
    return {
      ok: false,
      error: 'Please describe your inquiry or issue in at least 15 characters.',
    };
  }
  if (!input.consentAcknowledged) {
    return {
      ok: false,
      error: 'Please confirm that you have reviewed how we process your inquiry details.',
    };
  }

  return {
    ok: true,
    data: { senderName, senderEmail, orderOrProductRef, message },
  };
}

export function validateIpReportInput(input: {
  claimantName: string;
  claimantEmail: string;
  affectedUrlOrProduct: string;
  ownershipDetails: string;
  goodFaithDeclaration: boolean;
  honeypot?: string;
}): {
  ok: true;
  data: {
    claimantName: string;
    claimantEmail: string;
    affectedUrlOrProduct: string;
    ownershipDetails: string;
  };
} | { ok: false; error: string } {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { ok: false, error: 'Automated submission rejected.' };
  }
  const claimantName = sanitizeTextInput(input.claimantName, 120);
  const claimantEmail = input.claimantEmail.trim().slice(0, 200);
  const affectedUrlOrProduct = sanitizeTextInput(input.affectedUrlOrProduct, 500);
  const ownershipDetails = sanitizeTextInput(input.ownershipDetails, 2500);

  if (claimantName.length < 2) {
    return { ok: false, error: 'Please enter the claimant or rights-holder name.' };
  }
  if (!isValidContactEmail(claimantEmail)) {
    return { ok: false, error: 'Please provide a valid email address.' };
  }
  if (affectedUrlOrProduct.length < 4) {
    return {
      ok: false,
      error: 'Please identify the product name, image, or page URL in question.',
    };
  }
  if (ownershipDetails.length < 20) {
    return {
      ok: false,
      error: 'Please explain the copyright, trademark, or attribution concern (min 20 characters).',
    };
  }
  if (!input.goodFaithDeclaration) {
    return {
      ok: false,
      error: 'Please confirm the good-faith accuracy declaration before submitting.',
    };
  }

  return {
    ok: true,
    data: {
      claimantName,
      claimantEmail,
      affectedUrlOrProduct,
      ownershipDetails,
    },
  };
}

export function checkLocalRateLimit(
  key: string,
  maxSubmissions = 3,
  windowMs = 10 * 60 * 1000,
): { allowed: boolean; waitMinutes: number } {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { allowed: true, waitMinutes: 0 };
    const now = Date.now();
    const timestamps = (JSON.parse(raw) as number[]).filter((ts) => now - ts < windowMs);
    if (timestamps.length >= maxSubmissions) {
      const oldest = Math.min(...timestamps);
      const waitMs = Math.max(60_000, windowMs - (now - oldest));
      return { allowed: false, waitMinutes: Math.ceil(waitMs / 60_000) };
    }
    return { allowed: true, waitMinutes: 0 };
  } catch {
    return { allowed: true, waitMinutes: 0 };
  }
}

export function recordLocalSubmission(key: string, windowMs = 10 * 60 * 1000): void {
  try {
    const now = Date.now();
    const raw = localStorage.getItem(key);
    const prev = raw ? (JSON.parse(raw) as number[]).filter((ts) => now - ts < windowMs) : [];
    localStorage.setItem(key, JSON.stringify([...prev, now]));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPartnerComplianceMeta(
  partner: AffiliatePartnerConfig | undefined,
  platform: ShoppingPlatform,
  legalSettings: LegalComplianceSettings = DEFAULT_LEGAL_SETTINGS,
): {
  isAffiliateApproved: boolean;
  displayName: string;
  disclosureLabel: string;
  amazonStatement: string | null;
  ctaLabel: string;
} {
  const displayName = partner?.partnerName || (platform === 'Amazon' ? 'Amazon India' : platform);
  const status = partner?.accountStatus ?? (platform === 'Meesho' ? 'pending_approval' : 'approved');
  const isApproved = status === 'approved';

  if (!isApproved) {
    return {
      isAffiliateApproved: false,
      displayName,
      disclosureLabel: `${displayName} link (affiliate status: ${status.replace('_', ' ')})`,
      amazonStatement: null,
      ctaLabel: `View on ${platform}`,
    };
  }

  return {
    isAffiliateApproved: true,
    displayName,
    disclosureLabel: legalSettings.defaultAffiliateLabel || 'Affiliate link · We may earn a commission',
    amazonStatement:
      platform === 'Amazon' ? legalSettings.amazonRequiredStatement || AMAZON_ASSOCIATE_STATEMENT : null,
    ctaLabel: `Buy Now on ${platform}`,
  };
}

export const DEFAULT_AFFILIATE_PARTNERS: AffiliatePartnerConfig[] = [
  {
    id: 'amazon-india',
    platformKey: 'Amazon',
    partnerName: 'Amazon India',
    accountStatus: 'approved',
    disclosureText:
      'As an Amazon Associate I earn from qualifying purchases. Product prices and availability on Amazon India are accurate as of the indicated date/time and are subject to change.',
    approvedDomains: ['amazon.in', 'amzn.to', 'www.amazon.in'],
    trackingParamName: 'tag',
    trackingTagValue: 'styleaura-21',
    logoUrl: '',
    logoAuthorised: false,
    linkAndContentRules:
      'Display "As an Amazon Associate I earn from qualifying purchases." clearly. Only use Amazon trademarked logos or PA-API imagery if explicitly permitted under current Amazon Associates Operating Agreement terms.',
    programTermsUrl: 'https://affiliate-program.amazon.in/help/operating/agreement',
    privacyPolicyUrl: 'https://www.amazon.in/gp/help/customer/display.html?nodeId=200534380',
  },
  {
    id: 'flipkart',
    platformKey: 'Flipkart',
    partnerName: 'Flipkart Affiliate',
    accountStatus: 'approved',
    disclosureText:
      'StyleAura participates in the Flipkart Affiliate Programme (subject to programme terms) and may earn a commission on qualifying referrals at no additional cost to you.',
    approvedDomains: ['flipkart.com', 'www.flipkart.com', 'fkrt.it'],
    trackingParamName: 'affid',
    trackingTagValue: 'styleaura',
    logoUrl: '',
    logoAuthorised: false,
    linkAndContentRules:
      'Do not alter prices or claim Flipkart sponsorship. Use only verified destination links and authorised product media.',
    programTermsUrl: 'https://affiliate.flipkart.com/terms',
    privacyPolicyUrl: 'https://www.flipkart.com/pages/privacypolicy',
  },
  {
    id: 'meesho',
    platformKey: 'Meesho',
    partnerName: 'Meesho',
    accountStatus: 'pending_approval',
    disclosureText:
      'Meesho affiliate participation is disabled by default until an authorised partnership or programme approval is confirmed in Admin Settings.',
    approvedDomains: ['meesho.com', 'www.meesho.com'],
    trackingParamName: '',
    trackingTagValue: '',
    logoUrl: '',
    logoAuthorised: false,
    linkAndContentRules:
      'Only enable Meesho affiliate links if you hold a valid authorised programme or partner network agreement and comply with Meesho terms. Never scrape restricted listings.',
    programTermsUrl: 'https://www.meesho.com/legal/terms-conditions',
    privacyPolicyUrl: 'https://www.meesho.com/legal/privacy-policy',
  },
];

export const DEFAULT_LEGAL_PAGES: LegalPageDoc[] = [
  {
    id: 'affiliate-disclosure',
    slug: 'affiliate-disclosure',
    title: 'Affiliate Disclosure — StyleAura',
    summary:
      'Clear disclosure of how StyleAura earns referral commissions from qualifying affiliate purchases and how partner retailers fulfil orders.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 1,
    lawyerReviewNotes:
      'Includes the exact required Amazon Associate statement. Review partner statuses (especially Meesho) in Admin -> Legal & Compliance before launch.',
    sections: [
      {
        heading: 'How Affiliate Links Work on StyleAura',
        body: 'StyleAura is an affiliate product-discovery website. We share product recommendations and links to third-party retailers.\n\nSome links on StyleAura are affiliate links. If you click an affiliate link and make a qualifying purchase, we may earn a commission at no additional cost to you.',
      },
      {
        heading: 'Authorised Affiliate Programmes & Amazon Statement',
        body: 'We may participate in authorised affiliate programmes, including Amazon and Flipkart, subject to their respective programme terms.\n\nAs an Amazon Associate I earn from qualifying purchases.\n\nPartner programmes such as Meesho are only treated as active affiliate links if StyleAura holds a valid authorised programme or partnership agreement.',
      },
      {
        heading: 'No Direct Sales, Fulfilment, or Suitability Guarantees',
        body: 'StyleAura does not own, manufacture, sell, pack, ship, or fulfil the products displayed on this website. Purchases are completed directly through the relevant retailer.\n\nProduct prices, discounts, availability, shipping, returns, refunds, and warranties are determined by the retailer or seller. Please check the retailer’s website before purchasing.\n\nOur goal is to help visitors discover products. Affiliate relationships do not guarantee that a product is suitable for every visitor.',
      },
    ],
  },
  {
    id: 'disclaimer',
    slug: 'disclaimer',
    title: 'Product Information Disclaimer',
    summary:
      'Important notice regarding dynamic retail pricing, product attributes, merchant terms, and independence from third-party marketplaces.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 2,
    lawyerReviewNotes:
      'Verify that no unverified specs, fake scarcity banners, or stale discount badges are enabled on products.',
    sections: [
      {
        heading: 'Product and Price Information',
        body: "Product information on StyleAura is provided to help visitors discover products.\n\nProduct prices, discounts, offers, availability, images, descriptions, delivery details, and seller information may change without notice. Please verify all information on the retailer's website before placing an order.",
      },
      {
        heading: 'Retailer Independence',
        body: "StyleAura is not the seller of the products listed on this website. Orders and purchases are subject to the retailer's applicable terms and policies.\n\nMention of third-party brands, trademarks, or marketplaces (such as Amazon India, Flipkart, or Meesho) does not imply ownership, operation, sponsorship, or endorsement of StyleAura by those companies.",
      },
      {
        heading: 'No Unauthorised Promises or Guarantees',
        body: 'StyleAura does not guarantee uninterrupted product availability, fixed pricing, delivery dates, or merchant service quality. Nothing on this website limits statutory consumer rights available to you under applicable law.',
      },
    ],
  },
  {
    id: 'privacy-policy',
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    summary:
      'Plain-English explanation of the data StyleAura actually collects, stores, and shares across authentication, saved lists, forms, and optional analytics.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 3,
    lawyerReviewNotes:
      '[Review with an Indian lawyer] Confirm legal owner name, registered address, DPDP Act 2023 notice obligations, and exact Data Fiduciary contact details before public launch.',
    requiresLegalReview: true,
    sections: [
      {
        heading: '1. Who Operates StyleAura',
        body: 'Website Name: StyleAura\nOperator / Legal Entity: [LEGAL_OWNER_OR_BUSINESS_NAME_REQUIRED]\nRegistered Address: [CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED]\nPrivacy Contact Email: zaladhruv60@gmail.com',
        requiresLegalReview: true,
      },
      {
        heading: '2. Information You Provide Directly',
        body: '• Account Registration & Sign-In: If you create an account or sign in via Google Sign-In or Email/Password (powered by Google Firebase Authentication), we receive your email address, display name, Firebase user ID (UID), and optional profile avatar URL.\n• Saved Lists & Reviews: If you save items to your Wishlist, Shortlist, or post a product impression/review, those selections and your submitted text/rating are stored in Cloud Firestore under your account.\n• Guest Browsing Storage: If you browse without signing in, your Wishlist, Shortlist, Comparison list, and Cookie Preferences are stored locally in your browser via localStorage.\n• Contact, Grievance & IP Forms: When you submit a contact inquiry, complaint, or copyright/image report, we collect your name, email address, message, optional product/order reference number you choose to provide, and submission timestamp. We ask that you never submit payment card details, bank credentials, passwords, or sensitive identity documents.',
      },
      {
        heading: '3. Cookies, Local Storage & Optional Analytics',
        body: 'Essential browser storage is used to keep you signed in, remember your local Wishlist/Shortlist/Compare list, and save your cookie preference.\n\nOnly if you grant consent via Cookie Preferences (when consent gating is enabled) does StyleAura record product view timestamps and outbound affiliate link clicks in Cloud Firestore to understand popular categories and broken links. You can update or withdraw analytics consent at any time via the Cookie Preferences control in the footer or on the Cookie Policy page.',
      },
      {
        heading: '4. Third-Party Infrastructure & Merchant Links',
        body: 'StyleAura relies on infrastructure and service providers that process data strictly to run the site:\n• Google Firebase Authentication & Cloud Firestore (user accounts, product catalog, saved lists, submitted forms, and consented click events).\n• Application Hosting & Media Storage (server delivery and administrator-uploaded product imagery).\n• Affiliate Retailers (Amazon India, Flipkart, and any approved partner): When you click an outbound retailer link, your browser leaves StyleAura and connects to that retailer. That retailer’s own privacy policy and cookie practices govern everything from that point onward.',
      },
      {
        heading: '5. Purposes, Retention & Deletion',
        body: 'We process account and form data solely to provide user-requested features (authentication, saved products, review display, complaint resolution, and security/spam prevention) and—where consented—aggregated catalog analytics.\n\nSigned-in users can export their saved account data or delete their account and saved lists directly from the Account Profile page. You may also email zaladhruv60@gmail.com to request access, correction, or deletion of submitted records.',
      },
      {
        heading: '6. Security Safeguards',
        body: 'Database access is protected by Firebase Authentication and Firestore Security Rules restricting private profiles, wishlists, shortlists, complaints, and IP reports to authorised owners or administrators. No online transmission or storage method is guaranteed 100% immune to risk; please notify zaladhruv60@gmail.com immediately if you suspect unauthorised account activity.',
      },
    ],
  },
  {
    id: 'terms-and-conditions',
    slug: 'terms-and-conditions',
    title: 'Terms and Conditions',
    summary:
      'Rules governing acceptable use of StyleAura, third-party retailer transitions, content limitations, and dispute resolution.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 4,
    lawyerReviewNotes:
      '[Review with an Indian lawyer] Confirm governing law / competent court location once business entity & address are confirmed.',
    sections: [
      {
        heading: '1. Discovery-Only Service Scope',
        body: 'StyleAura operates solely as an informational product-discovery and affiliate referral platform operated by [LEGAL_OWNER_OR_BUSINESS_NAME_REQUIRED]. We do not process payments, accept orders, hold inventory, or handle shipping and refunds.',
      },
      {
        heading: '2. Leaving StyleAura for Third-Party Retailers',
        body: 'Clicking a retailer link redirects you to a third-party website (such as Amazon India, Flipkart, or Meesho). Once you leave StyleAura, the destination retailer’s terms of use, pricing, return policies, warranties, and privacy policy apply exclusively to your transaction.',
      },
      {
        heading: '3. Acceptable Use & Prohibited Conduct',
        body: 'Visitors agree not to misuse StyleAura. Automated scraping, bulk harvesting of product data or media, denial-of-service attempts, bypassing database security rules, submitting false copyright claims, or spamming contact forms is strictly prohibited.',
      },
      {
        heading: '4. Intellectual Property & Accuracy Limitations',
        body: 'Original StyleAura editorial text, layout, and curation belong to StyleAura. Third-party trademarks, product names, and authorised product images belong to their respective owners. While we strive to keep pricing and descriptions accurate, errors or merchant price changes can occur without notice.',
      },
      {
        heading: '5. Limitation of Liability & Statutory Rights',
        body: 'To the fullest extent permitted by applicable law, StyleAura is provided on an "as available" basis and is not liable for indirect losses, merchant delivery delays, defective products sold by third-party sellers, or temporary site downtime. Nothing in these Terms limits or excludes consumer rights that cannot lawfully be waived under applicable law.',
      },
      {
        heading: '6. Changes & Governing Law Review',
        body: 'We may update website features and these Terms from time to time by updating the revision date above. [Review with an Indian lawyer: insert confirmed governing jurisdiction and court location matching registered entity address.] For questions, contact zaladhruv60@gmail.com.',
        requiresLegalReview: true,
      },
    ],
  },
  {
    id: 'cookie-policy',
    slug: 'cookie-policy',
    title: 'Cookie & Local Storage Policy',
    summary:
      'Transparent list of browser cookies and local storage keys used on StyleAura, and how to manage or withdraw optional analytics consent.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 5,
    sections: [
      {
        heading: '1. Technologies Actually Used by StyleAura',
        body: 'StyleAura uses browser localStorage and authentication tokens (managed by Google Firebase Authentication) rather than intrusive third-party advertising trackers:\n\n• Essential Functional Storage: Keeps signed-in sessions active, stores guest Wishlist / Shortlist / Product Comparison selections locally in your browser, enforces form anti-spam cooldowns, and saves your cookie consent decision.\n• Optional Catalog & Affiliate Click Telemetry: Only active when you choose "Accept All" or enable optional analytics in Cookie Preferences. Records anonymized or user-linked click timestamps and product IDs in Cloud Firestore to measure broken links and interest.',
      },
      {
        heading: '2. Managing Your Preferences',
        body: 'You can switch between "Essential Only" and full analytics consent at any time using the preference controls on this page or via the "Cookie Preferences" link in the website footer. Blocking essential browser storage in browser settings may prevent sign-in or guest wishlist persistence from functioning.',
      },
      {
        heading: '3. Third-Party Retailer Cookies',
        body: 'When you click an outbound affiliate link to Amazon India, Flipkart, or another retailer, that retailer may set its own cookies or affiliate attribution tokens on its website according to its own cookie policy.',
      },
    ],
  },
  {
    id: 'contact-us',
    slug: 'contact-us',
    title: 'Contact StyleAura',
    summary:
      'How to reach StyleAura for website issues, broken links, incorrect product data, privacy inquiries, or compliance questions.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 6,
    sections: [
      {
        heading: 'Direct Contact Details',
        body: 'Website: StyleAura\nEmail: zaladhruv60@gmail.com\nRegistered Address: [CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED]\nContact Phone: [CONTACT_PHONE_REQUIRED_IF_APPLICABLE]',
        requiresLegalReview: true,
      },
      {
        heading: 'Order & Delivery Notice',
        body: 'Please note that StyleAura does not handle retailer orders, payments, shipping, cancellations, returns, or refunds. For those matters, contact the retailer directly.',
      },
    ],
  },
  {
    id: 'grievance-policy',
    slug: 'grievance-policy',
    title: 'Grievance and Complaint Policy',
    summary:
      'Procedure for submitting website complaints, privacy concerns, broken affiliate links, or product accuracy issues to StyleAura.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 7,
    lawyerReviewNotes:
      '[Review with an Indian lawyer] Confirm whether Consumer Protection (E-Commerce) Rules, 2020 or IT (Intermediary Guidelines) Rules, 2021 require a named statutory Grievance Officer, Indian address, phone number, and statutory 48h acknowledgement / 30-day resolution timeline for your operating model.',
    requiresLegalReview: true,
    sections: [
      {
        heading: '1. What Complaints StyleAura Handles',
        body: 'You can use our Grievance & Complaint form or email zaladhruv60@gmail.com regarding:\n• Broken or misleading affiliate destination links.\n• Inaccurate or outdated product descriptions or pricing displayed on StyleAura.\n• Privacy requests (access, correction, or deletion of submitted data).\n• Technical defects, accessibility problems, or policy concerns on StyleAura.',
      },
      {
        heading: '2. Statutory Grievance Officer Notice',
        body: 'Grievance Officer: [GRIEVANCE_OFFICER_NAME_AND_DESIGNATED_CONTACT_REQUIRED_IF_APPLICABLE]\nEmail: zaladhruv60@gmail.com\nAddress: [CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED]\n\n[Lawyer Review Note: Confirm statutory Grievance Officer designation and legally mandated response timelines under Indian e-commerce/IT laws before public launch.]',
        requiresLegalReview: true,
      },
      {
        heading: '3. Retailer Order Escalations',
        body: 'Because StyleAura does not process payments or fulfil purchases, order cancellations, missing deliveries, defective items, and refund disputes must be raised directly through your order account on Amazon India, Flipkart, or the relevant seller platform.',
      },
    ],
  },
  {
    id: 'copyright-ip-policy',
    slug: 'copyright-ip-policy',
    title: 'Copyright & Intellectual Property Policy',
    summary:
      'Process for rights holders to report copyright infringement, unauthorised product images, trademark misuse, or attribution errors.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 8,
    lawyerReviewNotes:
      'Confirm DMCA / Indian Copyright Act notice requirements with legal counsel.',
    sections: [
      {
        heading: '1. Image & Content Sourcing Standard',
        body: 'StyleAura only displays product images uploaded by administrators with permission or retrieved through authorised affiliate partner programmes/APIs. We do not generate fake product photographs or intentionally scrape restricted third-party media.',
      },
      {
        heading: '2. Reporting Infringement or Unauthorised Images',
        body: 'If you are a copyright owner, brand representative, photographer, or trademark holder and believe any image, logo, or text on StyleAura infringes your rights or lacks proper attribution, submit an IP Report below or write to zaladhruv60@gmail.com with:\n• Your full name and contact email.\n• The exact product page URL or image on StyleAura.\n• Proof or explanation of ownership/authority.\n• Requested action (removal, replacement, or attribution correction).',
      },
    ],
  },
  {
    id: 'purchases-shipping-returns',
    slug: 'purchases-shipping-returns',
    title: 'Purchases, Shipping, Returns and Refunds Information',
    summary:
      'Clear guide explaining that checkout, fulfilment, delivery, warranty, and refunds are handled exclusively by the partner retailer.',
    status: 'published',
    lastReviewedAt: '2026-12-16',
    version: 1,
    sortOrder: 9,
    sections: [
      {
        heading: '1. Product Discovery & Referral Role',
        body: 'StyleAura is strictly a product-discovery and affiliate referral website. Your Shortlist or Wishlist on StyleAura helps you organise products you want to compare—it does not place an order or charge your payment method.',
      },
      {
        heading: '2. Retailer Checkout, Delivery, Returns & Warranties',
        body: 'When you click a "Buy Now" button, checkout occurs on the partner retailer’s website (for example, Amazon India or Flipkart). That retailer or marketplace seller is solely responsible for:\n• Order confirmation, pricing at checkout, taxes/GST invoicing, and payment processing.\n• Packaging, shipping timelines, tracking, and delivery.\n• Cancellations, returns, replacements, refunds, and manufacturer/seller warranties.',
      },
      {
        heading: '3. Who to Contact for Help',
        body: '• For order tracking, late delivery, damaged goods, or refunds: contact the retailer’s customer support using your order ID in their app or website.\n• For website bugs, broken product links, outdated product listings on StyleAura, or privacy requests: contact StyleAura at zaladhruv60@gmail.com or via our Contact & Grievance form.',
      },
    ],
  },
];

export function buildDefaultLegalPages(): LegalPageDoc[] {
  return DEFAULT_LEGAL_PAGES.map((p) => ({
    ...p,
    sections: p.sections.map((s) => ({ ...s })),
  }));
}

export function buildDefaultAffiliatePartners(): AffiliatePartnerConfig[] {
  return DEFAULT_AFFILIATE_PARTNERS.map((p) => ({
    ...p,
    approvedDomains: [...p.approvedDomains],
  }));
}

export interface ReadinessItem {
  id: string;
  label: string;
  ready: boolean;
  actionHint: string;
}

export function getLaunchReadinessChecklist(
  legalSettings: LegalComplianceSettings,
  partners: AffiliatePartnerConfig[],
  pages: LegalPageDoc[],
): ReadinessItem[] {
  const hasPlaceholder = (val: string) =>
    !val || val.includes('[') || val.includes('REQUIRED') || val.includes('UNCONFIRMED');

  const amazon = partners.find((p) => p.platformKey === 'Amazon');
  const meesho = partners.find((p) => p.platformKey === 'Meesho');
  const unpublishedCount = pages.filter((p) => p.status !== 'published').length;

  return [
    {
      id: 'owner-name',
      label: 'Legal Owner / Business Entity Name confirmed',
      ready: !hasPlaceholder(legalSettings.legalOwnerPlaceholder),
      actionHint: 'Update under Admin -> Legal & Compliance -> Contact & Identity.',
    },
    {
      id: 'registered-address',
      label: 'Registered City/State or Office Address confirmed',
      ready: !hasPlaceholder(legalSettings.registeredAddressPlaceholder),
      actionHint: 'Provide verified business/correspondence address.',
    },
    {
      id: 'grievance-officer',
      label: 'Grievance Officer / Contact designation reviewed',
      ready: !hasPlaceholder(legalSettings.grievanceOfficerPlaceholder),
      actionHint: 'Confirm with Indian legal counsel if required for your model.',
    },
    {
      id: 'amazon-statement',
      label: 'Amazon Associate required statement active',
      ready:
        legalSettings.amazonRequiredStatement.includes(AMAZON_ASSOCIATE_STATEMENT) &&
        Boolean(amazon?.disclosureText.includes(AMAZON_ASSOCIATE_STATEMENT)),
      actionHint: 'Keep exact required Amazon statement active.',
    },
    {
      id: 'meesho-status',
      label: `Meesho partner status explicitly reviewed (currently: ${meesho?.accountStatus || 'pending_approval'})`,
      ready: meesho?.accountStatus === 'approved' || meesho?.accountStatus === 'inactive' || meesho?.accountStatus === 'paused',
      actionHint: 'Confirm authorised Meesho affiliate approval or mark Inactive.',
    },
    {
      id: 'all-legal-published',
      label: 'All 9 Legal Centre pages published',
      ready: pages.length >= 9 && unpublishedCount === 0,
      actionHint: `${unpublishedCount} legal page(s) currently in draft.`,
    },
  ];
}
