export type UserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';
export type DestinationStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TransportCategory = 'BUS' | 'TRAIN' | 'AIRPLANE';
export type TripType = 'ONE_WAY' | 'ROUND_TRIP';
export type TripStatus = 'DRAFT' | 'SAVED' | 'BOOKED';
export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'FAILED' | 'CANCELLED' | 'EXPIRED';
export type PaymentMethod = 'BKASH' | 'NAGAD' | 'CARD';
export type PaymentGatewayProvider = 'SSLCOMMERZ' | 'BKASH_DIRECT' | 'NAGAD_DIRECT';
export type PaymentStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED';
export type CmsStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';

export const ALL_ADMIN_PERMISSIONS = [
  'dashboard.view',
  'users.manage',
  'trips.manage',
  'bookings.manage',
  'destinations.manage',
  'transport.manage',
  'hotels.manage',
  'cms.manage',
  'media.manage',
  'navigation.manage',
  'footer.manage',
  'settings.manage',
  'roles.manage',
  'audit.view',
] as const;

export type AdminPermission = (typeof ALL_ADMIN_PERMISSIONS)[number];

export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  permissions: AdminPermission[];
  emailVerified: boolean;
  status: UserStatus;
  phone: string | null;
  homeCity: string | null;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface Destination {
  id: number;
  name: string;
  slug: string;
  division: string;
  shortDescription: string;
  description: string;
  locationInfo: string;
  imageUrl: string;
  gallery: string[];
  isFeatured: boolean;
  isPopular: boolean;
  status: DestinationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TransportCompany {
  id: number;
  name: string;
  category: TransportCategory;
  logoUrl: string | null;
  description: string | null;
  isActive: boolean;
}

export interface TransportOption {
  id: number;
  companyId: number;
  companyName: string;
  companyLogoUrl: string | null;
  sourceCity: string;
  destinationId: number;
  destinationName?: string;
  category: TransportCategory;
  routeName: string;
  estimatedPrice: number;
  durationText: string;
  description: string | null;
  isActive: boolean;
}

export interface RoomType {
  id: number;
  hotelId: number;
  hotelName?: string;
  name: string;
  bedsPerRoom: number;
  maxGuests: number;
  pricePerNight: number;
  description: string | null;
  isActive: boolean;
}

export interface Hotel {
  id: number;
  destinationId: number;
  destinationName?: string;
  name: string;
  locationInfo: string;
  description: string;
  imageUrl: string;
  ratingLabel: string;
  isActive: boolean;
  roomTypes?: RoomType[];
}

export interface BudgetBreakdown {
  ticketPrice: number;
  tripType: TripType;
  travelers: number;
  roomPricePerNight: number;
  numRooms: number;
  nights: number;
  transportCost: number;
  hotelCost: number;
  totalBudget: number;
  costPerPerson: number;
}

export interface TripRecord {
  id: number;
  userId: number;
  userName?: string;
  userEmail?: string;
  sourceLocation: string;
  destinationId: number;
  destinationName: string;
  destinationSlug: string;
  destinationImage?: string;
  departureDate: string;
  returnDate: string | null;
  tripType: TripType;
  travelers: number;
  nights: number;
  transportOptionId: number | null;
  transportSummary?: string | null;
  transportCategory?: TransportCategory | null;
  currentTransportPrice?: number | null;
  hotelId: number | null;
  hotelName?: string | null;
  roomTypeId: number | null;
  roomTypeName?: string | null;
  bedsPerRoom?: number | null;
  currentRoomPrice?: number | null;
  numRooms: number;
  transportCost: number;
  hotelCost: number;
  totalBudget: number;
  costPerPerson: number;
  priceChanged?: boolean;
  recalculatedTotal?: number;
  status: TripStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentTransactionRecord {
  id: number;
  bookingId: number;
  tranId: string;
  paymentMethod: PaymentMethod;
  gatewayProvider: PaymentGatewayProvider;
  amount: number;
  currency: string;
  status: PaymentStatus;
  gatewayValId: string | null;
  gatewayTranId: string | null;
  cardType: string | null;
  cardIssuer: string | null;
  bankTranId: string | null;
  failureReason: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoBookingRecord {
  id: number;
  bookingRef: string;
  tripId: number | null;
  userId: number;
  userName?: string;
  userEmail?: string;
  sourceLocation: string;
  destinationId: number;
  destinationName: string;
  departureDate: string;
  returnDate: string | null;
  tripType: TripType;
  travelers: number;
  nights: number;
  transportSummary: string;
  hotelSummary: string;
  roomSummary: string;
  numRooms: number;
  transportCost: number;
  hotelCost: number;
  totalCost: number;
  costPerPerson: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  paidAmount: number;
  currency: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  latestTransaction?: PaymentTransactionRecord | null;
  transactions?: PaymentTransactionRecord[];
  createdAt: string;
}

export type BookingRecord = DemoBookingRecord;

export type CmsSectionType =
  | 'HERO'
  | 'TEXT'
  | 'IMAGE'
  | 'IMAGE_TEXT'
  | 'DESTINATION_GRID'
  | 'FEATURE_GRID'
  | 'CTA'
  | 'FAQ'
  | 'STATISTICS';

export interface CmsSection {
  id: number;
  pageId: number;
  sectionKey: string;
  sectionType: CmsSectionType;
  title: string;
  sortOrder: number;
  isVisible: boolean;
  draftContent: Record<string, any>;
  publishedContent: Record<string, any> | null;
  status: CmsStatus;
  updatedAt: string;
}

export interface CmsPage {
  id: number;
  title: string;
  slug: string;
  metaTitle: string | null;
  metaDescription: string | null;
  status: CmsStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  sections?: CmsSection[];
}

export interface CmsMedia {
  id: number;
  title: string;
  altText: string;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: number | null;
  createdAt: string;
}

export interface NavigationItem {
  id: number;
  label: string;
  url: string;
  parentId: number | null;
  sortOrder: number;
  isEnabled: boolean;
}

export interface FooterSetting {
  id: number;
  description: string;
  links: Array<{ label: string; url: string }>;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  social: Array<{ label: string; url: string }>;
  copyrightText: string;
  isVisible: boolean;
}

export interface WebsiteSetting {
  id: number;
  siteName: string;
  tagline: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  contactEmail: string;
  contactPhone: string;
  social: Array<{ label: string; url: string }>;
  defaultMetaTitle: string;
  defaultMetaDescription: string;
}

export interface AuditLogEntry {
  id: number;
  adminUserId: number | null;
  adminEmail: string;
  actionType: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, any> | null;
  createdAt: string;
}

export type EmailProvider = 'GMAIL_SMTP' | 'CUSTOM_SMTP' | 'SMTP_COMPATIBLE' | 'BREVO_API';
export type EmailEncryptionMethod = 'NONE' | 'STARTTLS' | 'TLS_SSL';

export interface EmailGatewaySettingsDTO {
  id: number;
  provider: EmailProvider;
  isEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUsername: string;
  hasPassword: boolean;
  encryptionMethod: EmailEncryptionMethod;
  senderEmail: string;
  senderName: string;
  replyToEmail: string;
  verificationEnabled: boolean;
  verificationCodeExpiryMinutes: number;
  resendCooldownSeconds: number;
  maxVerificationAttempts: number;
  testEmailAddress: string;
  lastTestStatus: 'SUCCESS' | 'FAILED' | null;
  lastTestMessage: string | null;
  lastTestedAt: string | null;
  updatedByEmail: string | null;
  updatedAt: string | null;
  effectiveVerificationRequired: boolean;
  environmentPolicy: {
    nodeEnv: string;
    envVerificationFlag: string | null;
    isProductionLocked: boolean;
    envOverridesDb: boolean;
  };
}

export interface EmailVerificationPolicy {
  emailVerificationRequired: boolean;
  isProduction: boolean;
  resendCooldownSeconds: number;
  codeExpiryMinutes: number;
}
