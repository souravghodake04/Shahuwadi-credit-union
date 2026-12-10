import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import {
  MONTHS,
  SOCIETIES,
  type MonthId,
  type OtherDeductionRow,
  type PatsansthaRow,
  type SheetMetadata,
} from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';

export interface TallySheetPayload {
  metadata: SheetMetadata;
  rows: PatsansthaRow[];
  otherDeductions?: OtherDeductionRow[];
  isModified: boolean;
}

const COLLECTION_NAME = 'tallySheets';
const TEACHERS_COLLECTION = 'teachers';

export function getFirestoreDocIdForMonth(monthId: MonthId, year = 2025): string {
  if (year === 2025) {
    return monthId === 'jun' ? 'june_2025_v1' : `month_2025_${monthId}`;
  }
  return `month_${year}_${monthId}`;
}

/**
 * Loads the saved tally sheet from Firestore, or returns null if not found or unconfigured.
 */
export async function loadTallySheetFromCloud(
  monthId: MonthId = 'jun',
  year = 2025
): Promise<TallySheetPayload | null> {
  if (!isFirebaseConfigured || !db) {
    return null;
  }

  const snapshot = await getDoc(
    doc(db, COLLECTION_NAME, getFirestoreDocIdForMonth(monthId, year))
  );
  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data() as Partial<TallySheetPayload>;
  const hasRows = Array.isArray(data.rows) && data.rows.length > 0;
  const hasOther = Array.isArray(data.otherDeductions) && data.otherDeductions.length > 0;
  if (!data.metadata || !Array.isArray(data.rows) || (!hasRows && !hasOther)) {
    return null;
  }

  return {
    metadata: data.metadata,
    rows: data.rows,
    otherDeductions: Array.isArray(data.otherDeductions) ? data.otherDeductions : [],
    isModified: Boolean(data.isModified),
  };
}

/**
 * Loads all 12 months' sheets from Firestore in parallel.
 */
export async function loadAllMonthsFromCloud(year = 2025): Promise<
  Partial<Record<MonthId, TallySheetPayload>>
> {
  if (!isFirebaseConfigured || !db) {
    return {};
  }

  const results = await Promise.all(
    MONTHS.map(async (m) => {
      const payload = await loadTallySheetFromCloud(m.id, year);
      return [m.id, payload] as const;
    })
  );

  const map: Partial<Record<MonthId, TallySheetPayload>> = {};
  for (const [id, payload] of results) {
    if (payload) {
      map[id] = payload;
    }
  }
  return map;
}

/**
 * Persists a month's tally sheet state to Firestore.
 */
export async function saveTallySheetToCloud(
  payload: TallySheetPayload,
  monthId: MonthId = 'jun',
  year = 2025
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    return;
  }

  await setDoc(doc(db, COLLECTION_NAME, getFirestoreDocIdForMonth(monthId, year)), {
    metadata: payload.metadata,
    rows: payload.rows,
    otherDeductions: payload.otherDeductions ?? [],
    isModified: payload.isModified,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Saves an individual teacher entry in the `teachers` collection so new/edited
 * entries are cleanly visible as individual documents in Firebase Console.
 */
export async function saveTeacherEntryToCloud(row: PatsansthaRow): Promise<void> {
  if (!isFirebaseConfigured || !db || row.kind !== 'teacher') {
    return;
  }

  const deductionsBySociety: Record<string, number> = {};
  SOCIETIES.forEach((society, idx) => {
    deductionsBySociety[society.name] = row.deductions[idx] ?? 0;
  });

  await setDoc(doc(db, TEACHERS_COLLECTION, row.id), {
    serialNo: row.serialNo,
    teacherName: row.teacherName,
    schoolOrKendra: row.schoolOrKendra,
    kendra: row.kendra,
    deductions: row.deductions,
    customDeductions: row.customDeductions ?? [],
    deductionsBySociety,
    enteredTotal: sumDeductions(row.deductions, row.customDeductions),
    expectedTotal: row.expectedTotal,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Deletes an individual teacher entry document from Firestore.
 */
export async function deleteTeacherEntryFromCloud(rowId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    return;
  }

  await deleteDoc(doc(db, TEACHERS_COLLECTION, rowId));
}
