export type UserRole = 'STUDENT' | 'LANDLORD' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  studentProfile?: {
    collegeName?: string | null;
    institutionalEmail?: string | null;
    institutionalEmailVerified?: boolean;
    course?: string | null;
    yearOfStudy?: string | null;
    hometown?: string | null;
    guardianName?: string | null;
    guardianPhone?: string | null;
  } | null;
  landlordProfile?: {
    governmentIdType?: string | null;
    governmentIdRef?: string | null;
    kycStatus?: string;
    address?: string | null;
    emergencyPhone?: string | null;
    bio?: string | null;
  } | null;
}

export interface SafetyDocument {
  id: string;
  pgId: string;
  docType: string;
  title: string;
  issuerName?: string | null;
  referenceNumber?: string | null;
  fileUrl: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  status: string;
  aiFlagged: boolean;
  aiRiskLevel: string;
  aiFlagsJson: string;
  aiSummary?: string | null;
  verifierNotes?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  updatedAt: string;
  pg?: { id: string; name: string; area: string };
  uploadedBy?: { id: string; name: string };
  verifier?: { id: string; name: string } | null;
}

export interface PgListing {
  id: string;
  landlordId: string;
  name: string;
  area: string;
  address: string;
  landmark?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  genderPolicy: string;
  description: string;
  monthlyRentMin: number;
  monthlyRentMax: number;
  securityDeposit: number;
  noticePeriodDays: number;
  leaseTermMonths: number;
  depositRefundConditions: string;
  mealsIncluded: boolean;
  hasBasement: boolean;
  emergencyExitCount: number;
  curfewPolicy: string;
  verificationStatus: string;
  safetyScore: number;
  ecoScore: number;
  ecoBadgeEligible: boolean;
  averageRating: number;
  reviewCount: number;
  isPilotFreeListing: boolean;
  lastVerifiedAt?: string | null;
  landlord?: { id: string; name: string; phone?: string | null; email?: string };
  rooms?: Array<{
    id: string;
    roomNumber: string;
    sharingType: string;
    monthlyRent: number;
    securityDeposit: number;
    totalBeds: number;
    availableBeds: number;
    floorNumber: number;
    hasWindow: boolean;
    hasVentilation: boolean;
    amenitiesJson: string;
  }>;
  safetyDocuments?: SafetyDocument[];
  safetyScoreRecord?: {
    totalScore: number;
    isOfficiallySafe: boolean;
    breakdownJson: string;
  } | null;
  reviews?: Array<{
    id: string;
    verificationMethod: string;
    stayDurationText: string;
    stayVerifiedStatus: string;
    overallRating: number;
    cleanlinessRating: number;
    safetyRating: number;
    landlordResponsivenessRating: number;
    comment: string;
    createdAt: string;
    student?: { id: string; name: string };
  }>;
  utilityRecords?: Array<{
    id: string;
    recordType: string;
    billingMonth: string;
    providerName: string;
    amountInr?: number | null;
    unitsConsumed?: number | null;
    fileUrl: string;
    originalFileName: string;
    status: string;
    verifierNotes?: string | null;
  }>;
  hygienePolls?: Array<{
    id: string;
    weekKey: string;
    cleanlinessScore: number;
    waterQualityScore: number;
    kitchenHygieneScore: number;
    wasteDisposalScore: number;
    overallClean: boolean;
    comment?: string | null;
    createdAt: string;
  }>;
  verificationRecords?: Array<{
    id: string;
    action: string;
    previousStatus?: string | null;
    newStatus: string;
    notes?: string | null;
    createdAt: string;
    reviewer?: { name: string; role: string };
  }>;
  _count?: {
    reviews: number;
    complaints: number;
    hygienePolls: number;
  };
}

export interface DepositRecord {
  id: string;
  agreementId: string;
  pgId: string;
  amount: number;
  status: string;
  requestedDeductionAmount: number;
  deductionReason?: string | null;
  custodyNote: string;
  releaseRequestedAt?: string | null;
  releasedAt?: string | null;
  pg: { id: string; name: string; area: string; depositRefundConditions?: string };
  student: { id: string; name: string; email: string; phone?: string | null };
  landlord: { id: string; name: string; email: string; phone?: string | null };
  agreement?: {
    monthlyRent: number;
    noticePeriodDays: number;
    leaseTermMonths: number;
    startDate: string;
    status: string;
  };
  approvals: Array<{
    id: string;
    partyRole: 'STUDENT' | 'LANDLORD' | 'UNION_REP';
    decision: 'PENDING' | 'APPROVED' | 'REJECTED';
    comment?: string | null;
    signedAt?: string | null;
    approver?: { name: string; role: string } | null;
  }>;
  transactions: Array<{
    id: string;
    eventType: string;
    amount: number;
    notes: string;
    createdAt: string;
    actor?: { name: string; role: string };
  }>;
}
