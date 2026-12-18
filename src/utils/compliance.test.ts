import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMAZON_ASSOCIATE_STATEMENT,
  buildDefaultAffiliatePartners,
  buildDefaultLegalPages,
  DEFAULT_LEGAL_SETTINGS,
  generateComplianceReference,
  getLaunchReadinessChecklist,
  getPartnerComplianceMeta,
  isValidContactEmail,
  sanitizeTextInput,
  validateGrievanceInput,
  validateIpReportInput,
} from './compliance';

test('sanitizeTextInput strips HTML tags and respects max length', () => {
  const dirty = '<script>alert(1)</script>  Hello <b>StyleAura</b>  ';
  assert.equal(sanitizeTextInput(dirty, 50), 'alert(1)  Hello StyleAura');
  assert.equal(sanitizeTextInput('abcdefghij', 5), 'abcde');
});

test('isValidContactEmail validates standard email patterns', () => {
  assert.equal(isValidContactEmail('zaladhruv60@gmail.com'), true);
  assert.equal(isValidContactEmail('not-an-email'), false);
  assert.equal(isValidContactEmail('a@b'), false);
});

test('validateGrievanceInput blocks honeypot bots and short messages', () => {
  const botAttempt = validateGrievanceInput({
    senderName: 'Bot',
    senderEmail: 'bot@example.com',
    category: 'General Website Inquiry',
    message: 'This is a valid length message from a bot.',
    consentAcknowledged: true,
    honeypot: 'http://spam.example',
  });
  assert.equal(botAttempt.ok, false);

  const valid = validateGrievanceInput({
    senderName: 'Aarav',
    senderEmail: 'aarav@example.com',
    category: 'Broken Link / Incorrect Product Info',
    orderOrProductRef: 'prod-123',
    message: 'The Amazon link on this watch page returns a 404 error.',
    consentAcknowledged: true,
  });
  assert.equal(valid.ok, true);
});

test('validateIpReportInput requires good-faith declaration and sufficient details', () => {
  const missingDecl = validateIpReportInput({
    claimantName: 'Studio Owner',
    claimantEmail: 'legal@studio.example',
    affectedUrlOrProduct: '/products/test-watch',
    ownershipDetails: 'We hold copyright registration #9921 for this studio photograph.',
    goodFaithDeclaration: false,
  });
  assert.equal(missingDecl.ok, false);

  const ok = validateIpReportInput({
    claimantName: 'Studio Owner',
    claimantEmail: 'legal@studio.example',
    affectedUrlOrProduct: '/products/test-watch',
    ownershipDetails: 'We hold copyright registration #9921 for this studio photograph.',
    goodFaithDeclaration: true,
  });
  assert.equal(ok.ok, true);
});

test('getPartnerComplianceMeta enforces Amazon statement and conservative Meesho pending status', () => {
  const partners = buildDefaultAffiliatePartners();
  const amazonPartner = partners.find((p) => p.platformKey === 'Amazon');
  const meeshoPartner = partners.find((p) => p.platformKey === 'Meesho');

  const amazonMeta = getPartnerComplianceMeta(amazonPartner, 'Amazon', DEFAULT_LEGAL_SETTINGS);
  assert.equal(amazonMeta.isAffiliateApproved, true);
  assert.equal(amazonMeta.amazonStatement, AMAZON_ASSOCIATE_STATEMENT);

  const meeshoMeta = getPartnerComplianceMeta(meeshoPartner, 'Meesho', DEFAULT_LEGAL_SETTINGS);
  assert.equal(meeshoMeta.isAffiliateApproved, false);
  assert.equal(meeshoMeta.amazonStatement, null);
  assert.ok(meeshoMeta.disclosureLabel.includes('pending approval'));
});

test('default legal pages include all 9 required Legal Centre pages and readiness catches unconfirmed placeholders', () => {
  const pages = buildDefaultLegalPages();
  assert.equal(pages.length, 9);
  const partners = buildDefaultAffiliatePartners();
  const checklist = getLaunchReadinessChecklist(DEFAULT_LEGAL_SETTINGS, partners, pages);

  const ownerCheck = checklist.find((c) => c.id === 'owner-name');
  assert.equal(ownerCheck?.ready, false);

  const amazonCheck = checklist.find((c) => c.id === 'amazon-statement');
  assert.equal(amazonCheck?.ready, true);

  const ref = generateComplianceReference('SA-GRV');
  assert.match(ref, /^SA-GRV-\d{8}-[A-Z0-9]{4}$/);
});
