import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import type { AppUser } from '../types/auth';
import {
  MONTHS,
  SOCIETIES,
  type MonthId,
  type OtherDeductionRow,
  type PatsansthaRow,
  type SheetMetadata,
  type SocietyDef,
} from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import { hashPassword } from '../utils/passwordHash';

export interface TallySheetPayload {
  metadata: SheetMetadata;
  rows: PatsansthaRow[];
  otherDeductions?: OtherDeductionRow[];
  isModified: boolean;
}

export interface MonthSummaryStats {
  teacherCount: number;
  otherCount: number;
  mainEntered: number;
  mainExpected: number;
  otherEntered: number;
  otherExpected: number;
}

export interface YearSummaryPayload {
  year: number;
  isComplete: boolean;
  months: Partial<Record<MonthId, MonthSummaryStats>>;
}

export interface SocietySettingsPayload {
  societyNames: string[];
  extraSocieties: SocietyDef[];
  hiddenSocieties: boolean[];
  activeMonth?: MonthId;
  activeYear?: number;
}

export interface AppPreferencesPayload {
  activeMonth: MonthId;
  activeYear: number;
}

export const TALLY_YEARS = [2024, 2025, 2026, 2027, 2028, 2029, 2030] as const;

const COLLECTION_NAME = 'tallySheets';
const YEAR_SUMMARIES_COLLECTION = 'tallyYearSummaries';
const USERS_COLLECTION = 'appUsers';
const SETTINGS_COLLECTION = 'appSettings';

const SOCIETIES_SETTINGS_DOC = 'societies';
const LEGACY_PREFERENCES_DOC = 'preferences';

const LEGACY_PREFIX = 'patsanstha_';
const LEGACY_STORAGE_KEYS = {
  users: 'patsanstha_auth_users_v2',
  session: 'patsanstha_auth_session_v2',
  societyNames: 'patsanstha_society_names_v1',
  extraSocieties: 'patsanstha_extra_societies_v1',
  hiddenSocieties: 'patsanstha_hidden_societies_v1',
  activeMonth: 'patsanstha_tally_active_month_v1',
  activeYear: 'patsanstha_tally_active_year_v1',
  juneLegacy: 'patsanstha_tally_june_2025_v3',
  months2025: 'patsanstha_tally_12months_v1',
} as const;

export function getDefaultSocietyNames(): string[] {
  return SOCIETIES.map((s) => s.name);
}

export function getDefaultHiddenSocieties(): boolean[] {
  return new Array(SOCIETIES.length).fill(false);
}

export function getFirestoreDocIdForMonth(monthId: MonthId, year = 2025): string {
  if (year === 2025) {
    return monthId === 'jun' ? 'june_2025_v1' : `month_2025_${monthId}`;
  }
  return `month_${year}_${monthId}`;
}

export function computeMonthSummary(
  payload: Pick<TallySheetPayload, 'rows' | 'otherDeductions'>,
  hiddenSocieties?: boolean[]
): MonthSummaryStats {
  const teacherRows = (payload.rows ?? []).filter((r) => r.kind === 'teacher');
  const otherRows = payload.otherDeductions ?? [];

  let mainEntered = 0;
  let mainExpected = 0;
  for (const r of teacherRows) {
    mainEntered += sumDeductions(r.deductions, r.customDeductions, hiddenSocieties);
    mainExpected += r.expectedTotal;
  }

  let otherEntered = 0;
  let otherExpected = 0;
  for (const r of otherRows) {
    otherEntered += sumDeductions(r.deductions, r.customDeductions);
    otherExpected += r.expectedTotal;
  }

  return {
    teacherCount: teacherRows.length,
    otherCount: otherRows.length,
    mainEntered,
    mainExpected,
    otherEntered,
    otherExpected,
  };
}

/**
 * Strips empty optional fields from rows before writing to Firestore
 * to minimize document size, storage footprint, and download egress.
 */
function compactRowsForStorage(rows: PatsansthaRow[]): PatsansthaRow[] {
  return rows.map((row) => {
    const clean: PatsansthaRow = {
      id: row.id,
      rowNumber: row.rowNumber,
      kind: row.kind,
      serialNo: row.serialNo,
      schoolOrKendra: row.schoolOrKendra,
      teacherName: row.teacherName,
      kendra: row.kendra,
      deductions: row.deductions,
      expectedTotal: row.expectedTotal,
    };
    if (row.customDeductions && row.customDeductions.length > 0) {
      clean.customDeductions = row.customDeductions;
    }
    if (row.rawMatchFlag) {
      clean.rawMatchFlag = row.rawMatchFlag;
    }
    return clean;
  });
}

function compactOtherDeductions(
  rows?: OtherDeductionRow[]
): OtherDeductionRow[] {
  if (!rows || rows.length === 0) return [];
  return rows.map((row) => {
    const clean: OtherDeductionRow = {
      id: row.id,
      serialNo: row.serialNo,
      schoolName: row.schoolName,
      teacherName: row.teacherName,
      deductions: row.deductions,
      expectedTotal: row.expectedTotal,
    };
    if (row.customDeductions && row.customDeductions.length > 0) {
      clean.customDeductions = row.customDeductions;
    }
    return clean;
  });
}

/**
 * Loads a single month's tally sheet from Firestore (1 read), or null if empty/missing.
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
 * Loads all 12 months' sheets from Firestore in parallel (used only for one-time
 * year summary backfill if a year has no summary document yet).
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
 * Persists a month's tally sheet to Firestore in compact form and updates the
 * lightweight 1 KB year summary document so the 12-month view costs only 1 tiny read.
 */
export async function saveTallySheetToCloud(
  payload: TallySheetPayload,
  monthId: MonthId = 'jun',
  year = 2025,
  hiddenSocieties?: boolean[]
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase configure केलेले नाही.');
  }

  const compactedRows = compactRowsForStorage(payload.rows);
  const compactedOther = compactOtherDeductions(payload.otherDeductions);
  const summary = computeMonthSummary(
    { rows: compactedRows, otherDeductions: compactedOther },
    hiddenSocieties
  );

  await Promise.all([
    setDoc(doc(db, COLLECTION_NAME, getFirestoreDocIdForMonth(monthId, year)), {
      metadata: payload.metadata,
      rows: compactedRows,
      otherDeductions: compactedOther,
      isModified: payload.isModified,
      year,
      monthId,
      updatedAt: serverTimestamp(),
    }),
    setDoc(
      doc(db, YEAR_SUMMARIES_COLLECTION, String(year)),
      {
        year,
        months: {
          [monthId]: summary,
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ),
  ]);
}

/**
 * Loads the lightweight 12-month summary document for a year (~1 KB, 1 read).
 */
export async function loadYearSummaryFromCloud(
  year: number
): Promise<YearSummaryPayload | null> {
  if (!isFirebaseConfigured || !db) {
    return null;
  }

  const snapshot = await getDoc(
    doc(db, YEAR_SUMMARIES_COLLECTION, String(year))
  );
  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data() as Partial<YearSummaryPayload>;
  return {
    year,
    isComplete: Boolean(data.isComplete),
    months: (data.months ?? {}) as Partial<Record<MonthId, MonthSummaryStats>>,
  };
}

/**
 * Saves a complete 12-month summary cache document for a year so future
 * 12-month summary opens never re-download all 12 full sheets.
 */
export async function saveCompleteYearSummaryToCloud(
  year: number,
  months: Partial<Record<MonthId, MonthSummaryStats>>
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    return;
  }

  await setDoc(
    doc(db, YEAR_SUMMARIES_COLLECTION, String(year)),
    {
      year,
      isComplete: true,
      months,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

/* -------------------------------------------------------------------------- */
/* Users (`appUsers` collection in Firestore)                                 */
/* -------------------------------------------------------------------------- */

function parseUserDoc(id: string, raw: Record<string, unknown>): AppUser | null {
  const username = typeof raw.username === 'string' ? raw.username : '';
  const displayName = typeof raw.displayName === 'string' ? raw.displayName : '';
  const password = typeof raw.password === 'string' ? raw.password : '';
  const role = raw.role === 'admin' || raw.role === 'user' ? raw.role : null;

  if (!username || !role) return null;
  if (id === 'usr_admin_1' || id === 'usr_user_1') return null;

  return {
    id,
    username,
    email: typeof raw.email === 'string' && raw.email ? raw.email : undefined,
    password,
    displayName: displayName || username,
    role,
    active: raw.active !== false,
    canEditAll: role === 'admin' ? true : Boolean(raw.canEditAll),
    canAccessAdminPanel: role === 'admin' ? true : Boolean(raw.canAccessAdminPanel),
    createdAt:
      typeof raw.createdAt === 'string'
        ? raw.createdAt
        : new Date().toISOString().slice(0, 10),
  };
}

export async function loadUsersFromCloud(): Promise<AppUser[]> {
  if (!isFirebaseConfigured || !db) {
    return [];
  }

  const snapshot = await getDocs(collection(db, USERS_COLLECTION));
  const list: AppUser[] = [];
  snapshot.forEach((docSnap) => {
    const parsed = parseUserDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
    if (parsed) list.push(parsed);
  });
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Real-time subscription to ALL users (used ONLY for logged-in users with Admin Panel access).
 */
export function subscribeUsersFromCloud(
  onUsers: (users: AppUser[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUsers([]);
    return () => {};
  }

  return onSnapshot(
    collection(db, USERS_COLLECTION),
    (snapshot) => {
      const list: AppUser[] = [];
      snapshot.forEach((docSnap) => {
        const parsed = parseUserDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) list.push(parsed);
      });
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onUsers(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Lightweight 1-document real-time subscription for a regular logged-in user
 * (costs only 1 read instead of reading the whole `appUsers` collection).
 */
export function subscribeSingleUserFromCloud(
  userId: string,
  onUser: (user: AppUser | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUser(null);
    return () => {};
  }

  return onSnapshot(
    doc(db, USERS_COLLECTION, userId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUser(null);
        return;
      }
      onUser(parseUserDoc(snapshot.id, snapshot.data() as Record<string, unknown>));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function saveUserToCloud(user: AppUser): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase configure केलेले नाही.');
  }

  await setDoc(doc(db, USERS_COLLECTION, user.id), {
    id: user.id,
    username: user.username.trim().toLowerCase(),
    email: user.email ? user.email.trim().toLowerCase() : null,
    password: hashPassword(user.password),
    displayName: user.displayName.trim(),
    role: user.role,
    active: user.active,
    canEditAll: user.role === 'admin' ? true : Boolean(user.canEditAll),
    canAccessAdminPanel:
      user.role === 'admin' ? true : Boolean(user.canAccessAdminPanel),
    createdAt: user.createdAt,
    updatedAt: serverTimestamp(),
  });
}

export async function updateUserInCloud(
  userId: string,
  patch: Partial<
    Pick<
      AppUser,
      'password' | 'active' | 'canEditAll' | 'canAccessAdminPanel' | 'role' | 'displayName'
    >
  >
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase configure केलेले नाही.');
  }

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.password !== undefined) {
    payload.password = hashPassword(patch.password);
  }
  if (patch.active !== undefined) {
    payload.active = patch.active;
  }
  if (patch.canEditAll !== undefined) {
    payload.canEditAll = patch.canEditAll;
  }
  if (patch.canAccessAdminPanel !== undefined) {
    payload.canAccessAdminPanel = patch.canAccessAdminPanel;
  }
  if (patch.role !== undefined) {
    payload.role = patch.role;
    if (patch.role === 'admin') {
      payload.canEditAll = true;
      payload.canAccessAdminPanel = true;
    }
  }
  if (patch.displayName !== undefined) {
    payload.displayName = patch.displayName;
  }

  await updateDoc(doc(db, USERS_COLLECTION, userId), payload);
}

export async function deleteUserFromCloud(userId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase configure केलेले नाही.');
  }

  await deleteDoc(doc(db, USERS_COLLECTION, userId));
}

/**
 * Updates `lastLoginAt` on the user's own document instead of creating unbounded
 * session documents (0 extra documents, 0 logout writes).
 */
export async function recordUserLoginInCloud(userId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    return;
  }

  await updateDoc(doc(db, USERS_COLLECTION, userId), {
    lastLoginAt: serverTimestamp(),
  });
}

/* -------------------------------------------------------------------------- */
/* App Settings (`appSettings/societies` — unified 1-doc config in Firestore) */
/* -------------------------------------------------------------------------- */

function normalizeSocietySettings(
  raw?: Partial<SocietySettingsPayload> | null
): SocietySettingsPayload {
  const defaultNames = getDefaultSocietyNames();
  const defaultHidden = getDefaultHiddenSocieties();

  const societyNames =
    Array.isArray(raw?.societyNames) && raw.societyNames.length === defaultNames.length
      ? raw.societyNames.map((val, idx) =>
          typeof val === 'string' && val.trim() ? val.trim() : defaultNames[idx]
        )
      : defaultNames;

  const extraSocieties = Array.isArray(raw?.extraSocieties)
    ? raw.extraSocieties.filter(
        (item): item is SocietyDef =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.index === 'number' &&
          typeof item.name === 'string'
      )
    : [];

  const hiddenSocieties =
    Array.isArray(raw?.hiddenSocieties) && raw.hiddenSocieties.length >= defaultHidden.length
      ? raw.hiddenSocieties.map((val) => Boolean(val))
      : defaultHidden;

  const activeMonth: MonthId | undefined =
    raw?.activeMonth && MONTHS.some((m) => m.id === raw.activeMonth)
      ? raw.activeMonth
      : undefined;

  const activeYear =
    typeof raw?.activeYear === 'number' &&
    TALLY_YEARS.includes(raw.activeYear as (typeof TALLY_YEARS)[number])
      ? raw.activeYear
      : undefined;

  return {
    societyNames,
    extraSocieties,
    hiddenSocieties,
    activeMonth,
    activeYear,
  };
}

/**
 * Subscribes to the unified `appSettings/societies` document (only 1 read on login).
 */
export function subscribeSocietySettingsFromCloud(
  onSettings: (settings: SocietySettingsPayload) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onSettings(normalizeSocietySettings(null));
    return () => {};
  }

  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, SOCIETIES_SETTINGS_DOC),
    (snapshot) => {
      if (!snapshot.exists()) {
        onSettings(normalizeSocietySettings(null));
        return;
      }
      onSettings(normalizeSocietySettings(snapshot.data() as Partial<SocietySettingsPayload>));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function saveSocietySettingsToCloud(
  settings: Pick<SocietySettingsPayload, 'societyNames' | 'extraSocieties' | 'hiddenSocieties'>
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase configure केलेले नाही.');
  }

  await setDoc(
    doc(db, SETTINGS_COLLECTION, SOCIETIES_SETTINGS_DOC),
    {
      societyNames: settings.societyNames,
      extraSocieties: settings.extraSocieties,
      hiddenSocieties: settings.hiddenSocieties,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

/**
 * Stores activeMonth & activeYear inside the unified `appSettings/societies` doc
 * so settings + preferences always cost 1 read instead of 2.
 */
export async function saveAppPreferencesToCloud(
  prefs: Partial<AppPreferencesPayload>
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    return;
  }

  await setDoc(
    doc(db, SETTINGS_COLLECTION, SOCIETIES_SETTINGS_DOC),
    {
      ...prefs,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

/* -------------------------------------------------------------------------- */
/* One-Time Migration & Removal of Any Legacy Browser localStorage Data       */
/* -------------------------------------------------------------------------- */

export interface LegacyMigrationResult {
  migratedCount: number;
  clearedKeys: number;
}

let legacyMigrationPromise: Promise<LegacyMigrationResult> | null = null;

function getLegacyStorageKeys(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(LEGACY_PREFIX)) {
        keys.push(k);
      }
    }
    return keys;
  } catch {
    return [];
  }
}

/**
 * If any legacy `patsanstha_*` keys remain in browser localStorage from older
 * versions, safely migrates missing records into Cloud Firestore once and then
 * deletes all `patsanstha_*` keys from localStorage so nothing stays locally.
 * Costs 0 Firestore reads when localStorage is already clean.
 */
export function migrateAndClearLegacyLocalStorage(): Promise<LegacyMigrationResult> {
  if (legacyMigrationPromise) return legacyMigrationPromise;

  legacyMigrationPromise = (async () => {
    const legacyKeys = getLegacyStorageKeys();
    if (legacyKeys.length === 0) {
      return { migratedCount: 0, clearedKeys: 0 };
    }

    if (!isFirebaseConfigured || !db) {
      return { migratedCount: 0, clearedKeys: 0 };
    }

    let migratedCount = 0;

    // 1. Migrate legacy users if Firestore `appUsers` is currently empty
    const rawUsers = window.localStorage.getItem(LEGACY_STORAGE_KEYS.users);
    if (rawUsers) {
      try {
        const parsed = JSON.parse(rawUsers) as AppUser[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cloudUsers = await loadUsersFromCloud();
          if (cloudUsers.length === 0) {
            for (const u of parsed) {
              if (
                u &&
                u.id &&
                u.username &&
                u.id !== 'usr_admin_1' &&
                u.id !== 'usr_user_1'
              ) {
                await saveUserToCloud(u);
                migratedCount++;
              }
            }
          }
        }
      } catch {
        // ignore corrupted legacy JSON
      }
    }

    // 2. Migrate legacy society settings + preferences into unified `appSettings/societies`
    const rawNames = window.localStorage.getItem(LEGACY_STORAGE_KEYS.societyNames);
    const rawExtra = window.localStorage.getItem(LEGACY_STORAGE_KEYS.extraSocieties);
    const rawHidden = window.localStorage.getItem(LEGACY_STORAGE_KEYS.hiddenSocieties);
    const rawMonth = window.localStorage.getItem(LEGACY_STORAGE_KEYS.activeMonth);
    const rawYear = window.localStorage.getItem(LEGACY_STORAGE_KEYS.activeYear);
    if (rawNames || rawExtra || rawHidden || rawMonth || rawYear) {
      const socSnap = await getDoc(
        doc(db, SETTINGS_COLLECTION, SOCIETIES_SETTINGS_DOC)
      );
      if (!socSnap.exists()) {
        try {
          const parsedNames = rawNames ? JSON.parse(rawNames) : undefined;
          const parsedExtra = rawExtra ? JSON.parse(rawExtra) : undefined;
          const parsedHidden = rawHidden ? JSON.parse(rawHidden) : undefined;
          const activeMonth: MonthId =
            rawMonth && MONTHS.some((m) => m.id === rawMonth)
              ? (rawMonth as MonthId)
              : 'jun';
          const parsedYr = Number(rawYear);
          const activeYear = TALLY_YEARS.includes(parsedYr as (typeof TALLY_YEARS)[number])
            ? parsedYr
            : 2025;
          const normalized = normalizeSocietySettings({
            societyNames: parsedNames,
            extraSocieties: parsedExtra,
            hiddenSocieties: parsedHidden,
            activeMonth,
            activeYear,
          });
          await saveSocietySettingsToCloud(normalized);
          await saveAppPreferencesToCloud({ activeMonth, activeYear });
          migratedCount++;
        } catch {
          // ignore corrupted legacy JSON
        }
      } else {
        // Check legacy preferences doc only if not merged yet
        const legacyPrefSnap = await getDoc(
          doc(db, SETTINGS_COLLECTION, LEGACY_PREFERENCES_DOC)
        );
        if (legacyPrefSnap.exists()) {
          const lp = legacyPrefSnap.data() as Partial<AppPreferencesPayload>;
          if (lp.activeMonth || lp.activeYear) {
            await saveAppPreferencesToCloud({
              ...(lp.activeMonth ? { activeMonth: lp.activeMonth } : {}),
              ...(lp.activeYear ? { activeYear: lp.activeYear } : {}),
            });
          }
        }
      }
    }

    // 3. Migrate any local-only tally sheets that do not exist yet in Firestore
    const yearKeys: Array<{ key: string; year: number }> = [
      { key: LEGACY_STORAGE_KEYS.months2025, year: 2025 },
      ...TALLY_YEARS.filter((yr) => yr !== 2025).map((yr) => ({
        key: `patsanstha_tally_12months_${yr}_v1`,
        year: yr,
      })),
    ];

    for (const { key, year } of yearKeys) {
      const rawMap = window.localStorage.getItem(key);
      if (!rawMap) continue;
      try {
        const parsed = JSON.parse(rawMap) as Partial<Record<MonthId, TallySheetPayload>>;
        for (const m of MONTHS) {
          const entry = parsed?.[m.id];
          if (!entry) continue;
          const hasRows = Array.isArray(entry.rows) && entry.rows.length > 0;
          const hasOther =
            Array.isArray(entry.otherDeductions) && entry.otherDeductions.length > 0;
          if (!hasRows && !hasOther) continue;

          const existingCloud = await loadTallySheetFromCloud(m.id, year);
          if (!existingCloud) {
            await saveTallySheetToCloud(entry, m.id, year);
            migratedCount++;
          }
        }
      } catch {
        // ignore corrupted legacy JSON
      }
    }

    const rawLegacyJun = window.localStorage.getItem(LEGACY_STORAGE_KEYS.juneLegacy);
    if (rawLegacyJun) {
      try {
        const parsed = JSON.parse(rawLegacyJun) as TallySheetPayload;
        if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0) {
          const existingCloud = await loadTallySheetFromCloud('jun', 2025);
          if (!existingCloud) {
            await saveTallySheetToCloud(parsed, 'jun', 2025);
            migratedCount++;
          }
        }
      } catch {
        // ignore corrupted legacy JSON
      }
    }

    // 4. Remove ALL legacy `patsanstha_*` keys from browser localStorage
    let clearedKeys = 0;
    for (const key of legacyKeys) {
      try {
        window.localStorage.removeItem(key);
        clearedKeys++;
      } catch {
        // ignore
      }
    }

    return { migratedCount, clearedKeys };
  })().catch((err) => {
    legacyMigrationPromise = null;
    throw err;
  });

  return legacyMigrationPromise;
}
