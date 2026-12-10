// Regenerate with: node database/seeds/generate-sample-data.mjs database/seeds/sample-data.json
// Generates database/seeds/sample-data.json — ALL people and records are fictional.
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const T = '2026-10-15T08:00:00.000Z';
const staff = 'staff@demo.irims.local', health = 'health@demo.irims.local', admin = 'admin@demo.irims.local';

const households = [
  ['HH-0001', 'Purok Yakal', 'Blk 2 Lot 5, Sampaguita St.', 'Owned', 18],
  ['HH-0002', 'Purok Yakal', '14 Mabini St.', 'Rented', 4],
  ['HH-0003', 'Purok Narra', '7 Rizal Ave. (near chapel)', 'Owned', 25],
  ['HH-0004', 'Purok Apitong', 'Riverside Rd., beside creek', 'Living with relatives', 2],
  ['HH-0005', 'Purok Apitong', '22 Bonifacio St.', 'Owned', 11],
  ['HH-0006', 'Purok Tanguile', 'Upper Hillside Rd.', 'Owned', 30],
  ['HH-0007', 'Purok Lawaan-A', '3 Coastal Rd.', 'Rented', 6],
  ['HH-0008', 'Purok Lawaan-B', '9 Dagohoy St.', 'Owned', 15],
].map(([householdNumber, purok, address, residencyType, yearsOfResidency], i) => ({
  id: `hh-${String(i + 1).padStart(4, '0')}`, householdNumber, purok, address, residencyType, yearsOfResidency, createdAt: T, updatedAt: T,
}));

// [first, middle, last, sex, birthDate, civil, household#, relationship, status, occupation]
const people = [
  ['Ramon', 'Delos Santos', 'Villanueva', 'male', '1978-03-12', 'married', 1, 'Head', 'active', 'Tricycle driver'],
  ['Lorna', 'Bautista', 'Villanueva', 'female', '1981-07-25', 'married', 1, 'Spouse', 'active', 'Sari-sari store owner'],
  ['Jericho', 'Bautista', 'Villanueva', 'male', '2004-11-02', 'single', 1, 'Son', 'active', 'Student'],
  ['Andrea Mae', 'Bautista', 'Villanueva', 'female', '2009-01-19', 'single', 1, 'Daughter', 'active', 'Student'],
  ['Felisa', 'Cruz', 'Villanueva', 'female', '1949-05-30', 'widowed', 1, 'Parent', 'deceased', ''],
  ['Mark Anthony', 'Reyes', 'Dumalagan', 'male', '1996-09-14', 'married', 2, 'Head', 'active', 'Construction worker'],
  ['Kristine Joy', 'Lim', 'Dumalagan', 'female', '1999-12-03', 'married', 2, 'Spouse', 'active', 'Online seller'],
  ['Princess', 'Lim', 'Dumalagan', 'female', '2025-08-21', 'single', 2, 'Daughter', 'active', ''],
  ['Eduardo', 'Pacheco', 'Salvador', 'male', '1960-02-08', 'married', 3, 'Head', 'active', 'Farmer'],
  ['Teresita', 'Gomez', 'Salvador', 'female', '1963-10-17', 'married', 3, 'Spouse', 'active', 'Retired teacher'],
  ['Rodel', 'Gomez', 'Salvador', 'male', '1988-06-29', 'single', 3, 'Son', 'transferred-out', 'OFW'],
  ['Maricel', 'Gomez', 'Salvador-Tan', 'female', '1992-04-11', 'married', 3, 'Daughter', 'active', 'Nurse aide'],
  ['Kyle', 'Salvador', 'Tan', 'male', '2017-03-05', 'single', 3, 'Grandchild', 'active', 'Student'],
  ['Joel', 'Manalo', 'Abellana', 'male', '1990-08-08', 'live-in', 4, 'Head', 'active', 'Fisherman'],
  ['Rhea', 'Pantaleon', 'Ocampo', 'female', '1998-02-14', 'live-in', 4, 'Spouse', 'active', 'Laundry worker'],
  ['Jhon Paul', 'Ocampo', 'Abellana', 'male', '2020-10-30', 'single', 4, 'Son', 'active', ''],
  ['Wilfredo', 'Lacson', 'Macaraeg', 'male', '1970-01-21', 'married', 5, 'Head', 'active', 'Barangay tanod'],
  ['Gemma', 'Uy', 'Macaraeg', 'female', '1974-09-09', 'married', 5, 'Spouse', 'active', 'Vendor'],
  ['Christian', 'Uy', 'Macaraeg', 'male', '2001-05-06', 'single', 5, 'Son', 'active', 'Call center agent'],
  ['Arnel', 'Quiambao', 'Dizon', 'male', '1955-11-11', 'married', 6, 'Head', 'deceased', 'Farmer'],
  ['Purificacion', 'Santos', 'Dizon', 'female', '1958-06-01', 'widowed', 6, 'Head', 'active', ''],
  ['Benjie', 'Santos', 'Dizon', 'male', '1985-12-24', 'married', 6, 'Son', 'active', 'Mechanic'],
  ['Shiela Marie', 'Robles', 'Dizon', 'female', '1993-03-27', 'married', 6, 'Other relative', 'active', 'Housekeeper'],
  ['Noel', 'Ferrer', 'Aquino', 'male', '1987-07-07', 'married', 7, 'Head', 'active', 'Jeepney driver'],
  ['Hazel', 'Domingo', 'Aquino', 'female', '1995-11-23', 'married', 7, 'Spouse', 'active', 'Cashier'],
  ['Cesar', 'Navarro', 'Gutierrez', 'male', '1968-04-04', 'married', 8, 'Head', 'active', 'Carpenter'],
  ['Divina', 'Mercado', 'Gutierrez', 'female', '1971-08-15', 'married', 8, 'Spouse', 'active', 'Dressmaker'],
  ['Angelica', 'Mercado', 'Gutierrez', 'female', '2007-02-28', 'single', 8, 'Daughter', 'active', 'Student'],
  ['Ronaldo', 'Esguerra', 'Pineda', 'male', '1993-01-30', 'single', 0, null, 'active', 'Security guard'],
  ['Janine', 'Torres', 'Robles', 'female', '2000-06-18', 'single', 0, null, 'active', 'Sales clerk'],
  ['Victor', 'Alonzo', 'Medina', 'male', '1982-10-10', 'separated', 0, null, 'transferred-out', 'Welder'],
  ['Liezl', 'Carpio', 'Sison', 'female', '1997-09-02', 'married', 0, null, 'active', 'Teacher'],
];

const residents = people.map(([firstName, middleName, lastName, sex, birthDate, civilStatus, hh, rel, status, occupation], i) => {
  const h = hh ? households[hh - 1] : null;
  return {
    id: `res-${String(i + 1).padStart(4, '0')}`, firstName, middleName, lastName, suffix: '', sex, birthDate, civilStatus,
    purok: h?.purok ?? ['Purok Narra', 'Purok Tanguile', 'Purok Lawaan-A', 'Purok Lawaan-B'][i % 4], address: h?.address ?? '',
    contactNumber: i % 3 === 0 ? `0917${String(5550000 + i * 137).slice(0, 7)}` : '',
    occupation, educationalAttainment: '', religion: '', isPwd: i === 4, is4psMember: hh === 4 || hh === 6,
    status, householdId: h?.id ?? null, relationshipToHead: rel, createdAt: T, updatedAt: T,
  };
});
// Arnel (deceased) is no longer the active head; Purificacion is listed as Head.
const householdMemberships = residents.filter((r) => r.householdId).map((r) => ({ id: `hm-${r.id}`, residentId: r.id, householdId: r.householdId, familyPosition: r.relationshipToHead, startDate: r.birthDate >= '2025-01-01' ? r.birthDate : '2026-10-15', endDate: null, endReason: '' }));
// Victor (res-0031) left HH-0007 before transferring out: closed membership kept as history.
householdMemberships.push({ id: 'hm-res-0031', residentId: 'res-0031', householdId: 'hh-0007', familyPosition: 'Other relative', startDate: '2026-10-15', endDate: '2026-11-20', endReason: 'Transferred out' });
const statusHistory = [];
residents.forEach((r) => statusHistory.push({ id: `sh-${r.id}-0`, residentId: r.id, fromStatus: null, toStatus: 'active', effectiveDate: '2026-10-15', reason: r.birthDate >= '2025-01-01' ? 'Registered – Newborn' : r.id === 'res-0030' ? 'Registered – Transferred in' : 'Registered – Existing resident', recordedBy: staff, recordedAt: T }));
const changes = { 'res-0005': ['deceased', '2026-10-28', 'Death reported by family; certificate no. SAMPLE-0001'], 'res-0020': ['deceased', '2026-11-05', 'Death reported by family; certificate no. SAMPLE-0002'], 'res-0011': ['transferred-out', '2026-11-12', 'Moved for overseas employment'], 'res-0031': ['transferred-out', '2026-11-20', 'Transferred to another municipality'] };
for (const [id, [toStatus, effectiveDate, reason]] of Object.entries(changes)) statusHistory.push({ id: `sh-${id}-1`, residentId: id, fromStatus: 'active', toStatus, effectiveDate, reason, recordedBy: staff, recordedAt: `${effectiveDate}T09:00:00.000Z` });

const disasters = [
  { id: 'dis-0001', name: 'Typhoon "Sample Ada" – Signal No. 2', type: 'Typhoon', dateOccurred: '2026-11-08', description: 'Strong winds and heavy rain. Pre-emptive evacuation of riverside and coastal households.', affectedHouseholdIds: ['hh-0004', 'hh-0005', 'hh-0007'] },
  { id: 'dis-0002', name: 'Flash flood – Purok Apitong creek overflow', type: 'Flood', dateOccurred: '2026-11-22', description: 'Creek overflow after continuous rain; knee-deep water along Riverside Rd.', affectedHouseholdIds: ['hh-0004', 'hh-0005'] },
  { id: 'dis-0003', name: 'Residential fire – Purok Yakal', type: 'Fire', dateOccurred: '2026-09-30', description: 'Kitchen fire, partially damaged house. No injuries reported.', affectedHouseholdIds: ['hh-0002'] },
  { id: 'dis-0004', name: 'Landslide risk – Upper Hillside', type: 'Landslide', dateOccurred: '2026-12-01', description: 'Soil cracks observed uphill; households advised to stay alert.', affectedHouseholdIds: ['hh-0006'] },
].map((d) => ({ ...d, recordedBy: staff, createdAt: `${d.dateOccurred}T10:00:00.000Z`, updatedAt: `${d.dateOccurred}T10:00:00.000Z` }));

const healthAssessments = [
  ['res-0001', '2026-11-03', 168, 72, '130/85', 'General check-up. Advised to reduce salt intake.', 'Follow up in 3 months.'],
  ['res-0010', '2026-11-03', 155, 61, '140/90', 'Elevated BP reading on assessment day.', 'Referred to RHU for evaluation.'],
  ['res-0016', '2026-11-10', 102, 16, '', 'Child well visit. No concerns noted.', ''],
  ['res-0021', '2026-11-17', 150, 54, '120/80', 'Senior citizen check-up.', ''],
  ['res-0013', '2026-11-24', 128, 27, '', 'School-age check-up.', 'Sample record only.'],
].map(([residentId, assessmentDate, heightCm, weightKg, bloodPressure, findings, remarks], i) => ({
  id: `ha-${String(i + 1).padStart(4, '0')}`, residentId, assessmentDate, heightCm, weightKg, bloodPressure, findings, remarks,
  assessedBy: health, createdAt: `${assessmentDate}T09:00:00.000Z`, updatedAt: `${assessmentDate}T09:00:00.000Z`,
}));

const pregnancies = [
  { id: 'preg-0001', residentId: 'res-0015', lmp: '2026-05-10', edd: '2027-02-14', gravida: 2, para: 1, status: 'ongoing', outcomeDate: null, remarks: 'Sample record.' },
  { id: 'preg-0002', residentId: 'res-0025', lmp: '2026-08-02', edd: '2027-05-09', gravida: 1, para: 0, status: 'ongoing', outcomeDate: null, remarks: 'First pregnancy (sample).' },
  { id: 'preg-0003', residentId: 'res-0032', lmp: '2026-03-20', edd: '2026-12-25', gravida: 3, para: 2, status: 'ongoing', outcomeDate: null, remarks: 'Not yet assigned to a household (sample).' },
  { id: 'preg-0004', residentId: 'res-0007', lmp: '2024-11-14', edd: '2025-08-21', gravida: 1, para: 0, status: 'delivered', outcomeDate: '2025-08-21', remarks: 'Delivered; newborn registered as resident (sample).' },
].map((p) => ({ ...p, recordedBy: health, createdAt: T, updatedAt: T }));

const prenatalVisits = [
  ['preg-0001', '2026-07-20', 10, 52, '110/70', 'First check-up (sample).', '2026-09-20'],
  ['preg-0001', '2026-09-21', 19, 55, '110/70', 'Routine check-up (sample).', '2026-11-20'],
  ['preg-0002', '2026-10-05', 9, 58, '100/70', 'First check-up (sample).', '2026-12-10'],
  ['preg-0003', '2026-06-15', 12, 60, '120/80', 'First check-up (sample).', '2026-09-15'],
  ['preg-0003', '2026-09-16', 25, 63, '120/80', 'Routine check-up (sample).', '2026-11-25'],
].map(([pregnancyId, visitDate, gestationWeeks, weightKg, bloodPressure, remarks, nextVisitDate], i) => ({
  id: `pv-${String(i + 1).padStart(4, '0')}`, pregnancyId, visitDate, gestationWeeks, weightKg, bloodPressure, remarks, nextVisitDate,
  recordedBy: health, createdAt: `${visitDate}T09:00:00.000Z`,
}));

const activities = [
  ['2026-11-20T09:00:00.000Z', staff, 'Changed status to transferred out', 'resident', 'res-0031', 'Victor A. Medina', false],
  ['2026-11-22T10:00:00.000Z', staff, 'Recorded disaster', 'disaster', 'dis-0002', 'Flash flood – Purok Apitong creek overflow', false],
  ['2026-11-24T09:00:00.000Z', health, 'Recorded health assessment', 'health-assessment', 'ha-0005', 'Kyle S. Tan', true],
  ['2026-12-01T10:00:00.000Z', admin, 'Recorded disaster', 'disaster', 'dis-0004', 'Landslide risk – Upper Hillside', false],
].map(([at, userEmail, action, entityType, entityId, summary, sensitive], i) => ({ id: `act-${String(i + 1).padStart(4, '0')}`, at, userEmail, action, entityType, entityId, summary, sensitive }));

writeFileSync(out, JSON.stringify({ version: 1, _notice: 'FICTIONAL SAMPLE DATA ONLY. No real persons or medical information.', residents, statusHistory, households, householdMemberships, disasters, healthAssessments, pregnancies, prenatalVisits, activities, sessions: [] }, null, 2));
console.log('residents', residents.length, 'households', households.length);
