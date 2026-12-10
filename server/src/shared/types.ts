/**
 * IRIMS data models — the single source of truth for record shapes.
 * The client imports these types (and option lists) from here, so client and server stay in step.
 *
 * Field lists are PROVISIONAL (OPEN_ITEMS OI-01, OI-04, OI-05): only name, sex and birthdate are
 * required for residents, and no health/pregnancy field is mandatory beyond the record date.
 */

// ponytail: placeholder purok names until the barangay supplies the official list (OI-10).
// Puroks 7–8 added for the fictional 4,000-resident import dataset (database/imports).
export const PUROKS = ['Purok 1', 'Purok 2', 'Purok 3', 'Purok 4', 'Purok 5', 'Purok 6', 'Purok 7', 'Purok 8'] as const;
export const SEXES = ['male', 'female'] as const;
// LW7 UC-04: active, deceased, transferred in/out. "Transferred in" is a registration type (the resident is active).
export const RESIDENT_STATUSES = ['active', 'deceased', 'transferred-out'] as const;
export const REGISTRATION_TYPES = ['Existing resident', 'Newborn', 'Transferred in'] as const;
// "… level" = still studying or did not finish that level; used by the Education filter on the Residents page.
export const EDUCATION_LEVELS = [
  'No formal education',
  'Pre-school / Daycare',
  'Elementary level',
  'Elementary graduate',
  'High school level',
  'High school graduate',
  'Vocational',
  'College level',
  'College graduate',
  'Postgraduate',
] as const;
export const CIVIL_STATUSES = ['single', 'married', 'widowed', 'separated', 'live-in'] as const;
export const RELATIONSHIPS = [
  'Head',
  'Spouse',
  'Son',
  'Daughter',
  'Parent',
  'Sibling',
  'Grandchild',
  'Other relative',
  'Non-relative',
] as const;
export const RESIDENCY_TYPES = ['Owned', 'Rented', 'Living with relatives', 'Other'] as const;
export const DISASTER_TYPES = ['Typhoon', 'Flood', 'Fire', 'Landslide', 'Earthquake', 'Other'] as const;
export const PREGNANCY_STATUSES = ['ongoing', 'delivered', 'closed'] as const;

export type Sex = (typeof SEXES)[number];
export type ResidentStatus = (typeof RESIDENT_STATUSES)[number];
export type PregnancyStatus = (typeof PREGNANCY_STATUSES)[number];

export interface Resident {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  sex: Sex;
  birthDate: string; // YYYY-MM-DD
  civilStatus: string;
  purok: string;
  address: string;
  contactNumber: string;
  occupation: string;
  educationalAttainment: string;
  religion: string;
  isPwd: boolean;
  is4psMember: boolean;
  status: ResidentStatus;
  /**
   * Current household link, owned by Household Management (LW9 F4): only that module changes these
   * two fields. The full history lives in HouseholdMembership.
   */
  householdId: string | null;
  relationshipToHead: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Resident lifecycle history — residents are never deleted (FR-006, BR-002). */
export interface StatusHistoryEntry {
  id: string;
  residentId: string;
  fromStatus: ResidentStatus | null;
  toStatus: ResidentStatus;
  effectiveDate: string;
  reason: string;
  recordedBy: string;
  recordedAt: string;
  /** True when this entry corrects a mistaken status change (the mistaken entry is kept). */
  isCorrection?: boolean;
}

/** LW7 association entity: keeps a resident's household history (endDate set when membership ends). */
export interface HouseholdMembership {
  id: string;
  residentId: string;
  householdId: string;
  familyPosition: string;
  startDate: string;
  endDate: string | null;
  endReason: string;
}

export interface Household {
  id: string;
  householdNumber: string;
  /** Optional display name, e.g. "Ocampo Household" (from the import dataset). */
  householdName?: string;
  purok: string;
  address: string;
  residencyType: string;
  yearsOfResidency: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Disaster {
  id: string;
  name: string;
  type: string;
  dateOccurred: string;
  description: string;
  affectedHouseholdIds: string[];
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
}

/** FR-011 — fields pending RHU confirmation (OI-04); all measurements optional. */
export interface HealthAssessment {
  id: string;
  residentId: string;
  assessmentDate: string;
  heightCm: number | null;
  weightKg: number | null;
  bloodPressure: string;
  findings: string;
  remarks: string;
  assessedBy: string;
  createdAt: string;
  updatedAt: string;
}

/** FR-009 — fields pending RHU confirmation (OI-05). No clinical calculations are made. */
export interface Pregnancy {
  id: string;
  residentId: string;
  lmp: string | null;
  edd: string | null;
  gravida: number | null;
  para: number | null;
  status: PregnancyStatus;
  outcomeDate: string | null;
  remarks: string;
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
}

/** FR-010 — prenatal check-up record. */
export interface PrenatalVisit {
  id: string;
  pregnancyId: string;
  visitDate: string;
  gestationWeeks: number | null;
  weightKg: number | null;
  bloodPressure: string;
  remarks: string;
  nextVisitDate: string | null;
  recordedBy: string;
  createdAt: string;
}

/** Audit trail (NFR-008). `sensitive` entries are only shown to health roles. */
export interface ActivityEntry {
  id: string;
  at: string;
  userEmail: string;
  action: string;
  entityType: 'resident' | 'household' | 'disaster' | 'health-assessment' | 'pregnancy';
  entityId: string;
  summary: string;
  sensitive: boolean;
}

export interface DemoSession {
  id: string; // the bearer token
  userId: string;
  email: string;
  role: string;
  expiresAt: string;
}

/** Shape of the temporary local JSON store (replaced by Supabase tables later). */
export interface LocalDatabase {
  version: number;
  residents: Resident[];
  statusHistory: StatusHistoryEntry[];
  households: Household[];
  householdMemberships: HouseholdMembership[];
  disasters: Disaster[];
  healthAssessments: HealthAssessment[];
  pregnancies: Pregnancy[];
  prenatalVisits: PrenatalVisit[];
  activities: ActivityEntry[];
  sessions: DemoSession[];
}

// ---- API response shapes ----

/** One page of a list. Returned by list endpoints when `?page=` is given (large datasets). */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ResidentListItem extends Resident {
  fullName: string;
  age: number;
  householdNumber: string | null;
}

export interface ResidentDetail extends ResidentListItem {
  household: Household | null;
  statusHistory: StatusHistoryEntry[];
  householdHistory: (HouseholdMembership & { householdNumber: string })[];
  /** The status a correction would restore (the status before the last change), or null if nothing can be corrected. */
  correctableTo: ResidentStatus | null;
}

export interface HouseholdListItem extends Household {
  memberCount: number;
  activeMemberCount: number;
  headName: string | null;
}

export interface HouseholdDetail extends HouseholdListItem {
  members: ResidentListItem[];
}

export interface DisasterListItem extends Disaster {
  affectedHouseholdCount: number;
  affectedResidentCount: number;
}

export interface DisasterDetail extends DisasterListItem {
  affectedHouseholds: HouseholdListItem[];
  affectedResidents: ResidentListItem[];
  generatedAt: string;
}

export interface HealthAssessmentListItem extends HealthAssessment {
  residentName: string;
  residentPurok: string;
}

export interface PregnancyListItem extends Pregnancy {
  residentName: string;
  residentAge: number;
  residentPurok: string;
  visitCount: number;
  lastVisitDate: string | null;
  nextVisitDate: string | null;
  followUpOverdue: boolean;
}

export interface PregnancyDetail extends PregnancyListItem {
  visits: PrenatalVisit[];
}

/** One row of the yearly resident report (FR-014). */
export interface YearRow {
  year: number;
  added: number;
  newborn: number;
  transferredIn: number;
  existing: number;
  deceased: number;
  transferredOut: number;
  activeAtEnd: number;
}

export interface YearlyReport {
  generatedAt: string;
  years: YearRow[];
  analysis: string[];
  rows: (ResidentListItem & { registeredOn: string })[];
}

export interface DashboardSummary {
  residents: {
    total: number;
    active: number;
    deceased: number;
    transferred: number;
    male: number;
    female: number;
    withoutHousehold: number;
  };
  /** Analytics on active residents: counts only, never names or health details. */
  analytics: {
    byAgeGroup: { label: string; count: number }[];
    byPurok: { label: string; count: number }[];
  };
  households: number;
  disasters: number;
  pregnantResidents: number | null; // null when the role may not see maternal data
  recentActivities: ActivityEntry[];
}
