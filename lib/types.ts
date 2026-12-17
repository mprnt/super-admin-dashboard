/**
 * Response shapes from mprnt-backend's /admin routes. Field names match the
 * backend exactly; a field the backend does not return is not invented here.
 */

import type { BusinessModelId } from './models';

/** platform = MPRNT's Razorpay account; shop = the shop's own. */
export type PaymentMode = 'platform' | 'shop';

export type OrgStatus = 'active' | 'suspended';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  status: OrgStatus;
  /** The partnership model in force now. null = never recorded. */
  businessModel: BusinessModelId | null;
  /** Whose Razorpay account takes this partner's payments. */
  paymentMode: PaymentMode;
  /** A note only: until when a shop is on MPRNT's account. Nothing acts on it. */
  paymentModeUntil: string | null;
  /** The shop's own key id (not secret). Null until one is connected. */
  razorpayKeyId: string | null;
  razorpayConnectedAt: string | null;
  timezone: string;
  contactEmail: string | null;
  contactPhone: string | null;
  /** Who last set the contact details: MPRNT, or the shop itself. */
  contactUpdatedBy: DetailsSource | null;
  contactUpdatedAt: string | null;
  payout: PayoutDetails;
  kioskCount?: number;
  adminCount?: number;
  createdAt: string;
}

/** Who set a detail. 'platform' is MPRNT; 'shop' is the partner's own owner or manager. */
export type DetailsSource = 'platform' | 'shop';

/** A partner's bank and UPI details. The full account number is never sent: only its last four digits. */
export interface PayoutDetails {
  bankAccountHolder: string | null;
  bankName: string | null;
  bankIfsc: string | null;
  bankAccountLast4: string | null;
  upiId: string | null;
  updatedBy: DetailsSource | null;
  updatedAt: string | null;
}


export type KioskStatus = 'active' | 'inactive' | 'maintenance';

export interface Kiosk {
  id: string;
  kioskId: string;
  name: string;
  location: string;
  status: KioskStatus | string;
  organizationId: string | null;
  organizationName: string | null;
  printersOnline: number;
  printersTotal: number;
}

export type PrinterStatus = 'online' | 'busy' | 'offline' | 'revoked' | string;

export interface Printer {
  printerId: string;
  name: string;
  status: PrinterStatus;
  kiosk: { id: string; code: string; name: string | null };
  organization: { id: string; name: string | null } | null;
  enrollment: {
    keyPrefix: string | null;
    keyIssuedAt: string | null;
    enrolled: boolean;
    revokedAt: string | null;
    lastSeenIp: string | null;
  };
  station: { isStation: boolean; name: string | null; label: string };
  lastHeartbeat: string | null;
  secondsSinceHeartbeat: number | null;
  silent: boolean;
  activeJobs: number;
  paperLevel: number | null;
  inkLevelBlack: number | null;
  capabilities: { color: boolean; doubleSided: boolean };
}

export type AdminRole = 'super_admin' | 'owner' | 'manager' | 'viewer';

export interface StaffUser {
  id: string;
  email: string;
  fullName: string | null;
  role: AdminRole;
  organizationId: string | null;
  organizationName: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export type PermissionEffect = 'grant' | 'deny';

export interface PermissionOverride {
  permission: string;
  effect: PermissionEffect;
  created_at: string;
}

export interface StaffPermissions {
  role: AdminRole;
  effective: string[];
  overrides: PermissionOverride[];
}

export interface PermissionCatalogue {
  permissions: string[];
  roles: { role: AdminRole; permissions: string[] }[];
}

export type JobStatus = 'pending' | 'queued' | 'printing' | 'completed' | 'failed' | 'cancelled' | string;

export interface SessionRow {
  jobId: string;
  /** How the job was paid. Null while unpaid. */
  paymentMethod: 'online' | 'cash' | null;
  sessionCode: string | null;
  kiosk: { code: string; name: string | null };
  printer: { id: string; name: string | null } | null;
  createdAt: string;
  completedAt: string | null;
  status: JobStatus;
  paymentStatus: string;
  settings: { colorMode: string; printSides: string; copies: number };
  pages: { charged: number; printed: number; sheets: number };
  amount: number;
  pricePerPage: number;
  durationSeconds: number | null;
  errorMessage: string | null;
}

export interface Range {
  from: string;
  to: string;
  period: string;
}

export interface Totals {
  revenue: number;
  paidJobs: number;
  completedJobs: number;
  failedJobs: number;
  pages: number;
}

export interface Comparison {
  current: Totals;
  previous: Totals;
  change: { revenuePct: number | null; paidJobsPct: number | null; pagesPct: number | null };
}

export interface Summary {
  totalJobs: number;
  paidJobs: number;
  completedJobs: number;
  failedJobs: number;
  inProgressJobs: number;
  sessions: number;
  revenue: number;
  pagesCharged: number;
  pagesPrinted: number;
  colorPages: number;
  bwPages: number;
  avgPrintSeconds: number;
  fulfilmentRate: number | null;
  averageOrderValue: number;
}

export interface SeriesPoint {
  date: string;
  jobs: number;
  completed: number;
  failed: number;
  revenue: number;
  pages: number;
}

export interface KioskBreakdownRow {
  kioskId: string;
  code: string;
  name: string | null;
  location: string | null;
  jobs: number;
  completed: number;
  revenue: number;
  pages: number;
}

export interface PriceRate {
  /** Single-sided is per page; double-sided is per physical sheet. */
  printSides?: 'single' | 'double';
  pricePerPage: number;
  currency: string;
  description: string;
}

export interface PricingInfo {
  blackAndWhite: PriceRate;
  color: PriceRate;
  minCharge: number;
  source: string;
  notes: string[];
}

export interface PriceList {
  id: string;
  scope: 'platform' | 'organization' | 'kiosk';
  organizationId: string | null;
  organizationName: string | null;
  kioskId: string | null;
  kioskCode: string | null;
  bwPerPage: number;
  colorPerPage: number;
  minCharge: number;
  effectiveFrom: string;
  createdAt: string;
  /** Who published the rate: MPRNT for the platform default, or the shop itself. */
  createdBy: DetailsSource | null;
}

export interface AuditEntry {
  id: string;
  action: string;
  actorScope: 'platform' | 'shop';
  resourceType: string | null;
  resourceId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  organization: { id: string; name: string | null } | null;
  actor: { email: string; name: string | null; role: string } | null;
}

// Platform shop views (read-only). Shapes follow GET /admin/platform/shops and
// GET /admin/platform/shops/:organizationId/overview on the backend.

export interface PlatformShopSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  kiosks: number;
  printers: number;
  enabledLoadouts: number;
  lastActivityAt: string | null;
}

export interface PlatformShopLoadout {
  paperTypeCode: string;
  enabled: boolean;
  updatedAt: string;
}

export interface PlatformShopPrinter {
  id: string;
  name: string;
  status: string;
  kioskId: string;
  kioskCode: string;
  kioskName: string;
  supportsColor: boolean;
  supportsDoubleSided: boolean;
  maxCopies: number;
  loadouts: PlatformShopLoadout[];
}

export interface PlatformShopPrice {
  /** null means the price applies shop-wide. */
  kioskId: string | null;
  paperTypeCode: string;
  paperTypeLabel: string;
  colorMode: 'bw' | 'color';
  /** single: per page. double: per physical sheet, both sides. */
  printSides: 'single' | 'double';
  /** The band this price starts at. 1 is the price from the first page or sheet. */
  minUnits: number;
  pricePerPage: number;
  effectiveFrom: string;
}

/** Monthly software subscription, read-only. `amount` is whole rupees. */
export type SubscriptionState = 'active' | 'reminder' | 'due' | 'grace' | 'locked';

export interface PlatformShopSubscription {
  state: SubscriptionState;
  billDate: string;
  graceEndsOn: string | null;
  printerCount: number;
  amount: number;
  lastPaidBillDate: string | null;
}

/** A rate in force: for one partner (organizationId set) or the MPRNT default (null). */
export interface PlatformRate extends PlatformShopPrice {
  organizationId: string | null;
}

export interface PlatformShopOverview {
  shop: { id: string; name: string; slug: string; status: string };
  /** Null when the backend has no subscription to show for the shop. */
  subscription: PlatformShopSubscription | null;
  printers: PlatformShopPrinter[];
  currentPrices: PlatformShopPrice[];
  scheduledPrices: PlatformShopPrice[];
}

/** Something still open when an erase runs. Listed for the operator; it does not stop the erase. */
export interface PendingItem {
  key: string;
  label: string;
  count: number;
}

/** What an erase of one shop would remove. Nothing is removed by asking. */
export interface ShopErasePreview {
  organizationId: string;
  /** Rows per table. Keys are the backend's table names; see ERASE_LABELS in lib/shops.ts. */
  rows: Record<string, number>;
  /** Stored files that would be deleted with the shop. */
  storageObjects: number;
  /** Refunds, payments, queued prints and charges still open. Empty when nothing is. */
  pending: PendingItem[];
}

/** What an erase of one printer would remove. Nothing is removed by asking. */
export type PrinterErasePreview = Omit<ShopErasePreview, 'organizationId'> & { printerId: string };

export interface PrinterEraseResult {
  printerId: string;
  rows: Record<string, number>;
  storageObjectsRemoved: number;
  storageObjectsFailed: number;
}

/** The outcome of an erase. The database part is complete when this is returned. */
export interface ShopEraseResult {
  organizationId: string;
  rows: Record<string, number>;
  storageObjectsRemoved: number;
  storageObjectsFailed: number;
}

export interface AttentionJob {
  jobId: string;
  status: string;
  queueStatus: string | null;
  amount: number;
  kiosk: { code: string; name: string | null };
  createdAt: string;
  ageSeconds: number;
  retryCount: number;
  errorCode: string | null;
  errorMessage: string | null;
  refundCandidate: boolean;
  /** Who refunds this job: MPRNT for its own account, the shop for a shop's own account. */
  refundBy: 'platform' | 'shop';
}

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  message: string;
  source: string;
  createdAt: string;
}

export type Activity = 'active' | 'inactive' | 'new' | 'suspended';

export interface OrgComparisonRow {
  organization: {
    id: string;
    name: string;
    slug: string;
    status: OrgStatus;
    businessModel: BusinessModelId | null;
    timezone: string;
  };
  current: Totals;
  previous: Totals;
  change: Comparison['change'];
  fulfilmentRate: number | null;
  kiosks: number;
  printersOnline: number;
  printersTotal: number;
  lastPaidAt: string | null;
  daysSinceLastPaid: number | null;
  activity: Activity;
}

export interface OrgComparison {
  period: string;
  inactiveAfterDays: number;
  organizations: OrgComparisonRow[];
  totals: Comparison;
}

export interface QueueStatus {
  queue: { queued: number; assigned: number; printing: number; completed: number; failed: number };
  timestamp: string;
}

/** A printer enrollment or key rotation: the key is shown once and never stored. */
export interface IssuedKey {
  printerId: string;
  apiKey: string;
  keyPrefix: string;
  issuedAt: string;
}

export interface CreatedStaff {
  user: StaffUser;
  temporaryPassword: string;
}

export interface SessionUser {
  id: string;
  email: string;
  role: AdminRole;
  mustChangePassword: boolean;
  /** A super admin who has not yet enrolled a two-factor app (SA-01). */
  mfaSetupRequired?: boolean;
}

// ---------------------------------------------------------------------------
// Revenue split (Model 2 · Option A)
// ---------------------------------------------------------------------------

export type SplitStatus = 'active' | 'scheduled' | 'superseded';

/** One recorded term. Terms are append-only: a change is a new row. */
export interface SplitTerm {
  id: string;
  scope: 'partner' | 'qr_point';
  kioskId: string | null;
  kioskName: string | null;
  partnerSharePct: number;
  platformSharePct: number;
  effectiveFrom: string;
  status: SplitStatus;
  note: string;
  createdAt: string;
  /** Email of who set the term. Only sent to a super admin. */
  createdBy?: string | null;
}

/** The split a QR point earns on right now. Null shares = no term applies yet. */
export interface SplitQrPoint {
  kioskId: string;
  kioskName: string;
  partnerSharePct: number | null;
  platformSharePct: number | null;
  source: 'qr_point' | 'partner' | null;
  effectiveFrom: string | null;
}

export interface SplitView {
  applies: boolean;
  partnerDefault: { partnerSharePct: number; platformSharePct: number; effectiveFrom: string } | null;
  byQrPoint: SplitQrPoint[];
  history: SplitTerm[];
}

export interface SplitSummary {
  range: { from: string; to: string; timezone: string };
  paidJobs: number;
  splitJobs: number;
  grossRevenue: number;
  partnerRevenue: number;
  platformRevenue: number;
  unsplitRevenue: number;
}

// ---------------------------------------------------------------------------
// Model 1 billing (hardware sale and monthly software)
// ---------------------------------------------------------------------------

export type BillingPhase =
  | 'awaiting_hardware'
  | 'not_live'
  | 'free'
  | 'active'
  | 'payment_due'
  | 'overdue';

export type BillingPaymentMethod = 'bank_transfer' | 'upi' | 'cash' | 'cheque' | 'other';

export interface BillingInvoice {
  id: string;
  kind: 'hardware' | 'software';
  label: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  dueOn: string;
  status: 'due' | 'overdue' | 'paid' | 'waived';
  paidOn: string | null;
  paymentMethod?: BillingPaymentMethod | null;
  paymentReference?: string | null;
  settleNote?: string | null;
  settledByEmail?: string | null;
}

export interface BillingNextPayment {
  amount: number;
  dueOn: string;
  periodIndex?: number | null;
  kind: 'hardware' | 'software';
}

export interface BillingContract {
  phase: BillingPhase;
  goLiveOn: string | null;
  freeUntil: string | null;
  paidThrough: string | null;
  nextPayment: BillingNextPayment | null;
  invoices: BillingInvoice[];
  terms: { hardwarePrice: number; monthlyPrice: number; freeMonths: number; graceDays?: number };
  soldOn: string;
  saleNote?: string | null;
  goLiveNote?: string | null;
  soldByEmail?: string | null;
  goLiveByEmail?: string | null;
}

export interface BillingPlan {
  id: string;
  hardwarePrice: number;
  monthlyPrice: number;
  freeMonths: number;
  graceDays: number;
  effectiveFrom: string;
  note: string;
  createdByEmail: string | null;
  createdAt: string;
}

export interface BillingPortfolioRow {
  organizationId: string;
  organizationName: string;
  phase: BillingPhase;
  hardwareStatus: string;
  hardwarePrice: number;
  goLiveOn: string | null;
  freeUntil: string | null;
  paidThrough: string | null;
  nextPayment: BillingNextPayment | null;
  overdueCount: number;
  overdueAmount: number;
  soldOn: string;
  monthlyPrice: number;
}

// ---------------------------------------------------------------------------
// Partner onboarding (the wizard)
// ---------------------------------------------------------------------------

export type OnboardingBusinessType =
  | 'stationery'
  | 'cyber_cafe'
  | 'photocopy'
  | 'college'
  | 'library'
  | 'office'
  | 'other';

export interface OnboardingPayload {
  business?: {
    legalName?: string;
    tradingName?: string;
    businessType?: OnboardingBusinessType | '';
    addressLine1?: string;
    addressLine2?: string | null;
    city?: string;
    state?: string;
    pincode?: string;
    contactName?: string;
    contactPhone?: string;
    billingEmail?: string;
    gstRegistered?: boolean | null;
    gstNumber?: string | null;
    pan?: string | null;
    notes?: string | null;
  };
  model?: { businessModel?: string; paymentMode?: PaymentMode | null; paymentModeUntil?: string | null };
  terms?: { partnerSharePct?: number | null; startsOn?: string | null; note?: string };
  qrPoint?: { code?: string; name?: string; location?: string; paperSizes?: string[] } | null;
  owner?: { fullName?: string; email?: string; phone?: string | null };
  /** Bank and UPI, optional. The account number is typed here and never returned; only its last four digits are. */
  payout?: {
    bankAccountHolder?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    upiId?: string;
    bankAccountLast4?: string | null;
  };
}

export interface OnboardingProblem {
  field: string;
  message: string;
}

export interface OnboardingDocument {
  id: string;
  kind: 'gst_certificate' | 'agreement' | 'other';
  originalFilename: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface OnboardingDraft {
  id: string;
  status: 'open' | 'completed' | 'expired';
  version: number;
  expiresAt: string;
  payload: OnboardingPayload;
  documents: OnboardingDocument[];
  problems: OnboardingProblem[];
  conflicts: OnboardingProblem[];
}

export interface OnboardingResult {
  organizationId: string;
  slug: string;
  owner: { id: string; email: string; temporaryPassword: string };
  qrPoint: { id: string; code: string } | null;
  documents: number;
  nextSteps: string[];
}

/** A partner still being onboarded: one open draft of the wizard. Never carries payout details. */
export interface DraftSummary {
  id: string;
  tradingName: string | null;
  city: string | null;
  ownerEmail: string | null;
  qrCode: string | null;
  steps: { business: boolean; qrPoint: boolean; owner: boolean; payout: boolean };
  documents: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

/** What the wizard sends when it saves: every section of the answers, as the server takes them. */
export type DraftPatch = OnboardingPayload;
