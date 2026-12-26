import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Download,
  RotateCcw,
  Table2,
  LayoutGrid,
  Landmark,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  Check,
  CalendarDays,
  LogOut,
  User,
  Users,
  ShieldCheck,
  CloudCheck,
  CloudUpload,
} from 'lucide-react';
import { isFirebaseConfigured } from './firebase';
import {
  TALLY_YEARS,
  computeMonthSummary,
  deleteUserFromCloud,
  getDefaultHiddenSocieties,
  getDefaultSocietyNames,
  loadAllMonthsFromCloud,
  loadTallySheetFromCloud,
  loadUsersFromCloud,
  loadYearSummaryFromCloud,
  migrateAndClearLegacyLocalStorage,
  recordUserLoginInCloud,
  saveAppPreferencesToCloud,
  saveCompleteYearSummaryToCloud,
  saveSocietySettingsToCloud,
  saveTallySheetToCloud,
  saveUserToCloud,
  subscribeSingleUserFromCloud,
  subscribeSocietySettingsFromCloud,
  subscribeUsersFromCloud,
  updateUserInCloud,
  type MonthSummaryStats,
} from './services/tallyFirestore';
import { hashPassword } from './utils/passwordHash';
import {
  MONTHS,
  SOCIETIES,
  type CustomDeductionItem,
  type MonthId,
  type OtherDeductionRow,
  type PatsansthaRow,
  type SheetMetadata,
  type SocietyDef,
} from './types/patsanstha';
import { parseRowsFromMatrix, sumDeductions } from './utils/csvParser';
import { normalizeKendraKey, toMarathiDigits } from './utils/formatters';
import * as XLSX from 'xlsx';
import { exportToXlsx } from './utils/excelExport';
import { KpiCards } from './components/KpiCards';
import { TallySheetTable } from './components/TallySheetTable';
import { KendraSummaryView, DEFAULT_KENDRAS } from './components/KendraSummaryView';
import { SocietySummaryView } from './components/SocietySummaryView';
import { OtherDeductionsTable } from './components/OtherDeductionsTable';
import { MonthlySummaryView } from './components/MonthlySummaryView';
import { TeacherEditModal } from './components/TeacherEditModal';
import { LoginScreen } from './components/LoginScreen';
import { AdminPanelView } from './components/AdminPanelView';
import { DynamicExcelUploadModal } from './components/DynamicExcelUploadModal';
import {
  type AppUser,
  type AuthSession,
  type UserRole,
} from './types/auth';

const YEARS = TALLY_YEARS;

type ActiveTab =
  | 'sheet'
  | 'kendras'
  | 'societies'
  | 'other_deductions'
  | 'months'
  | 'admin';

interface StoredState {
  metadata: SheetMetadata;
  rows: PatsansthaRow[];
  otherDeductions?: OtherDeductionRow[];
  isModified: boolean;
}

function createEmptyState(monthId: MonthId = 'jun', year = 2025): StoredState {
  const monthDef = MONTHS.find((m) => m.id === monthId);
  const monthLabel = monthDef ? monthDef.nameMr : 'जून';
  return {
    metadata: {
      title: 'शाहूवाडी पतसंस्था कपात',
      expectedColumnTitle: `संस्था कपात ${monthLabel} ${year} खालील प्रमाणे आहे`,
      sourceName: `${monthLabel} ${toMarathiDigits(year)}`,
    },
    rows: [],
    otherDeductions: [],
    isModified: false,
  };
}

function createEmptyMonthsMap(year = 2025): Record<MonthId, StoredState> {
  const base = {} as Record<MonthId, StoredState>;
  for (const m of MONTHS) {
    base[m.id] = createEmptyState(m.id, year);
  }
  return base;
}

const EXTRA_SOCIETY_COLORS = ['#0ea5e9', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#84cc16'];

export function App() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(isFirebaseConfigured);
  const [session, setSession] = useState<AuthSession | null>(null);
  const sessionRef = useRef<AuthSession | null>(null);
  const [skipLoginSplash, setSkipLoginSplash] = useState(false);

  const [societyNames, setSocietyNames] = useState<string[]>(() =>
    getDefaultSocietyNames()
  );
  const [extraSocieties, setExtraSocieties] = useState<SocietyDef[]>([]);
  const [hiddenSocieties, setHiddenSocieties] = useState<boolean[]>(() =>
    getDefaultHiddenSocieties()
  );

  const [activeYear, setActiveYear] = useState<number>(2025);
  const [activeMonth, setActiveMonth] = useState<MonthId>('jun');
  const [monthsData, setMonthsData] = useState<Record<MonthId, StoredState>>(() =>
    createEmptyMonthsMap(2025)
  );
  // Pure in-memory RAM caches (zero localStorage) to eliminate repeat Firestore reads
  const yearCacheRef = useRef<Map<number, Record<MonthId, StoredState>>>(new Map());
  const [loadedMonthKeys, setLoadedMonthKeys] = useState<Set<string>>(() => new Set());
  const [yearSummaries, setYearSummaries] = useState<
    Partial<Record<number, Partial<Record<MonthId, MonthSummaryStats>>>>
  >({});
  const [loadedSummaryYears, setLoadedSummaryYears] = useState<Set<number>>(
    () => new Set()
  );
  const lastSavedSigRef = useRef<Map<string, string>>(new Map());
  const hasAppliedInitialPrefsRef = useRef(false);
  const prefSaveTimerRef = useRef<number | null>(null);
  const hiddenSocietiesRef = useRef<boolean[]>(hiddenSocieties);
  useEffect(() => {
    hiddenSocietiesRef.current = hiddenSocieties;
  }, [hiddenSocieties]);

  const [syncStatus, setSyncStatus] = useState<'saved' | 'pending' | 'saving' | 'error'>(
    'saved'
  );
  const dirtyTargetRef = useRef<{
    year: number;
    month: MonthId;
    immediate: boolean;
  } | null>(null);
  const pendingSaveRef = useRef<{
    timer: number;
    year: number;
    month: MonthId;
    payload: StoredState;
  } | null>(null);

  const dataState = monthsData[activeMonth];

  const [activeTab, setActiveTab] = useState<ActiveTab>('sheet');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKendra, setSelectedKendra] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'matched' | 'mismatched'>('all');

  const [editingRow, setEditingRow] = useState<PatsansthaRow | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [pendingExcelUpload, setPendingExcelUpload] = useState<{
    file: File;
    workbook: XLSX.WorkBook;
  } | null>(null);
  const [societyMenuOpen, setSocietyMenuOpen] = useState(false);
  const societyMenuRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const updateSession = (next: AuthSession | null) => {
    sessionRef.current = next;
    setSession(next);
  };

  const commitSheetSaveToCloud = (
    payload: StoredState,
    month: MonthId,
    year: number
  ) => {
    if (!isFirebaseConfigured) return;
    const key = `${year}:${month}`;
    const signature = JSON.stringify(payload);
    if (lastSavedSigRef.current.get(key) === signature) {
      setSyncStatus('saved');
      return;
    }

    setSyncStatus('saving');
    void saveTallySheetToCloud(payload, month, year, hiddenSocietiesRef.current)
      .then(() => {
        lastSavedSigRef.current.set(key, signature);
        const summary = computeMonthSummary(payload, hiddenSocietiesRef.current);
        setYearSummaries((prev) => ({
          ...prev,
          [year]: {
            ...(prev[year] ?? {}),
            [month]: summary,
          },
        }));
        setSyncStatus((curr) => (curr === 'saving' ? 'saved' : curr));
      })
      .catch((err) => {
        console.error('Firestore save failed:', err);
        setSyncStatus('error');
        showToast(
          'Firestore मध्ये डेटा सेव्ह करताना त्रुटी आली. कृपया Firestore Rules तपासा.',
          'error'
        );
      });
  };

  const flushPendingSave = () => {
    const pending = pendingSaveRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pendingSaveRef.current = null;
    commitSheetSaveToCloud(pending.payload, pending.month, pending.year);
  };

  const schedulePreferenceSave = (nextMonth: MonthId, nextYear: number) => {
    if (!isFirebaseConfigured) return;
    if (prefSaveTimerRef.current !== null) {
      window.clearTimeout(prefSaveTimerRef.current);
    }
    prefSaveTimerRef.current = window.setTimeout(() => {
      prefSaveTimerRef.current = null;
      void saveAppPreferencesToCloud({
        activeMonth: nextMonth,
        activeYear: nextYear,
      }).catch((err) => console.error('Firestore preference save failed:', err));
    }, 3000);
  };

  const resetMemoryCaches = (year = 2025) => {
    yearCacheRef.current.clear();
    lastSavedSigRef.current.clear();
    hasAppliedInitialPrefsRef.current = false;
    setLoadedMonthKeys(new Set());
    setYearSummaries({});
    setLoadedSummaryYears(new Set());
    setMonthsData(createEmptyMonthsMap(year));
    setSyncStatus('saved');
  };

  const persistSocietySettings = (
    nextNames: string[],
    nextExtra: SocietyDef[],
    nextHidden: boolean[]
  ) => {
    if (!isFirebaseConfigured) return;
    void saveSocietySettingsToCloud({
      societyNames: nextNames,
      extraSocieties: nextExtra,
      hiddenSocieties: nextHidden,
    }).catch((err: unknown) => {
      console.error('Firestore society settings save failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Firebase मध्ये पतसंस्था सेटिंग्ज सेव्ह झाले नाहीत: ${msg}`, 'error');
    });
  };

  const handleToggleHideSociety = (index: number) => {
    const nextHidden = [...hiddenSocieties];
    while (nextHidden.length <= index) nextHidden.push(false);
    nextHidden[index] = !nextHidden[index];
    setHiddenSocieties(nextHidden);
    persistSocietySettings(societyNames, extraSocieties, nextHidden);
    const socName =
      index < SOCIETIES.length
        ? societyNames[index] || SOCIETIES[index]?.name
        : extraSocieties[index - SOCIETIES.length]?.name || 'पतसंस्था';
    showToast(
      nextHidden[index]
        ? `"${socName}" मुख्य स्क्रीनवरून लपवली!`
        : `"${socName}" पुन्हा मुख्य स्क्रीनवर दाखवली!`
    );
  };

  const handleUpdateSocietyName = (index: number, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (index < SOCIETIES.length) {
      const nextNames = societyNames.map((curr, idx) =>
        idx === index ? trimmed : curr
      );
      setSocietyNames(nextNames);
      persistSocietySettings(nextNames, extraSocieties, hiddenSocieties);
    } else {
      const nextExtra = extraSocieties.map((soc) =>
        soc.index === index
          ? { ...soc, name: trimmed, shortName: trimmed }
          : soc
      );
      setExtraSocieties(nextExtra);
      persistSocietySettings(societyNames, nextExtra, hiddenSocieties);
    }
    showToast('पतसंस्थेचे नाव Firebase मध्ये अद्ययावत केले!');
  };

  const handleAddSociety = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const nextIndex = SOCIETIES.length + extraSocieties.length;
    const color =
      EXTRA_SOCIETY_COLORS[extraSocieties.length % EXTRA_SOCIETY_COLORS.length];
    const nextExtra: SocietyDef[] = [
      ...extraSocieties,
      {
        id: `extra_${Date.now()}`,
        index: nextIndex,
        name: trimmed,
        shortName: trimmed,
        color,
      },
    ];
    setExtraSocieties(nextExtra);
    persistSocietySettings(societyNames, nextExtra, hiddenSocieties);
    showToast(`"${trimmed}" पतसंस्था Firebase मध्ये जोडली!`);
  };

  const handleChangeMonth = (nextMonth: MonthId, switchToSheet = false) => {
    flushPendingSave();
    setActiveMonth(nextMonth);
    setSelectedKendra('ALL');
    setSearchQuery('');
    if (switchToSheet) {
      setActiveTab('sheet');
    }
    schedulePreferenceSave(nextMonth, activeYear);
    const label = MONTHS.find((m) => m.id === nextMonth)?.nameMr ?? nextMonth;
    showToast(
      switchToSheet
        ? `${label} महिन्याची शीट उघडली!`
        : `${label} ${toMarathiDigits(activeYear)} महिना निवडला!`
    );
  };

  const handleChangeYear = (nextYear: number) => {
    if (nextYear === activeYear) return;
    flushPendingSave();
    yearCacheRef.current.set(activeYear, monthsData);
    const cachedNextYear =
      yearCacheRef.current.get(nextYear) ?? createEmptyMonthsMap(nextYear);
    setMonthsData(cachedNextYear);
    setActiveYear(nextYear);
    setSelectedKendra('ALL');
    setSearchQuery('');
    schedulePreferenceSave(activeMonth, nextYear);
    showToast(`${toMarathiDigits(nextYear)} (${nextYear}) वर्ष निवडले!`);
  };

  const setDataState = (
    updater: StoredState | ((prev: StoredState) => StoredState),
    immediate = false
  ) => {
    dirtyTargetRef.current = { year: activeYear, month: activeMonth, immediate };
    setSyncStatus('pending');
    setMonthsData((prevMap) => {
      const current = prevMap[activeMonth];
      const next =
        typeof updater === 'function' ? updater(current) : updater;
      const updatedMap = {
        ...prevMap,
        [activeMonth]: next,
      };
      yearCacheRef.current.set(activeYear, updatedMap);
      return updatedMap;
    });
  };

  useEffect(() => {
    if (!societyMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        societyMenuRef.current &&
        !societyMenuRef.current.contains(e.target as Node)
      ) {
        setSocietyMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSocietyMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [societyMenuOpen]);

  // One-time legacy localStorage cleanup + one-shot users fetch for Login screen (no open listeners pre-login)
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    let cancelled = false;

    const initLoginUsers = async () => {
      try {
        await migrateAndClearLegacyLocalStorage();
      } catch (err: unknown) {
        console.error('Legacy localStorage migration failed:', err);
      }

      if (cancelled) return;

      try {
        const cloudUsers = await loadUsersFromCloud();
        if (cancelled) return;
        setUsers(cloudUsers);
        setIsLoadingUsers(false);
      } catch (err: unknown) {
        console.error('Firestore users load failed:', err);
        if (cancelled) return;
        setIsLoadingUsers(false);
        const msg = err instanceof Error ? err.message : String(err);
        setToast({
          text: `Firebase युजर्स लोड त्रुटी: ${msg}`,
          type: 'error',
        });
      }
    };

    void initLoginUsers();

    return () => {
      cancelled = true;
    };
  }, []);

  const loggedInUserId = session?.userId ?? null;
  const activeUserRecord = session
    ? users.find((u) => u.id === session.userId)
    : undefined;
  const effectiveRole = activeUserRecord?.role ?? session?.role ?? 'user';
  const hasAdminPanelAccess = Boolean(
    session &&
      (effectiveRole === 'admin' ||
        (activeUserRecord?.canAccessAdminPanel ?? session.canAccessAdminPanel))
  );
  const effectiveTab: ActiveTab =
    activeTab === 'admin' && !hasAdminPanelAccess ? 'sheet' : activeTab;

  // Authenticated-only unified settings listener (1 read for societies + preferences)
  useEffect(() => {
    if (!isFirebaseConfigured || !loggedInUserId) return;

    let cancelled = false;
    const unsubSocieties = subscribeSocietySettingsFromCloud(
      (settings) => {
        if (cancelled) return;
        setSocietyNames(settings.societyNames);
        setExtraSocieties(settings.extraSocieties);
        setHiddenSocieties(settings.hiddenSocieties);

        if (!hasAppliedInitialPrefsRef.current) {
          hasAppliedInitialPrefsRef.current = true;
          if (settings.activeYear) {
            setActiveYear(settings.activeYear);
          }
          if (settings.activeMonth) {
            setActiveMonth(settings.activeMonth);
          }
        }
      },
      (err: unknown) => {
        console.error('Firestore societies sync failed:', err);
      }
    );

    return () => {
      cancelled = true;
      unsubSocieties();
    };
  }, [loggedInUserId]);

  // Role-optimized user listener: Admins watch `appUsers`, regular Users watch ONLY their own 1 doc!
  useEffect(() => {
    if (!isFirebaseConfigured || !loggedInUserId) return;

    let cancelled = false;

    if (hasAdminPanelAccess) {
      const unsubAll = subscribeUsersFromCloud(
        (cloudUsers) => {
          if (cancelled) return;
          setUsers(cloudUsers);
          const activeSession = sessionRef.current;
          if (activeSession) {
            const found = cloudUsers.find((u) => u.id === activeSession.userId);
            if (!found || !found.active) {
              resetMemoryCaches(activeYear);
              setSkipLoginSplash(true);
              updateSession(null);
            }
          }
        },
        (err: unknown) => {
          console.error('Firestore users sync failed:', err);
        }
      );
      return () => {
        cancelled = true;
        unsubAll();
      };
    }

    const unsubSelf = subscribeSingleUserFromCloud(
      loggedInUserId,
      (cloudSelf) => {
        if (cancelled) return;
        if (!cloudSelf || !cloudSelf.active) {
          resetMemoryCaches(activeYear);
          setSkipLoginSplash(true);
          updateSession(null);
          return;
        }
        setUsers((prev) => {
          const exists = prev.some((u) => u.id === cloudSelf.id);
          return exists
            ? prev.map((u) => (u.id === cloudSelf.id ? cloudSelf : u))
            : [...prev, cloudSelf];
        });
      },
      (err: unknown) => {
        console.error('Firestore self user sync failed:', err);
      }
    );

    return () => {
      cancelled = true;
      unsubSelf();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedInUserId, hasAdminPanelAccess]);

  // Lazy per-month loader (1 read per visited month; 0 reads on revisit via RAM cache!)
  const activeMonthKey = `${activeYear}:${activeMonth}`;
  const isLoadingActiveMonth = Boolean(
    isFirebaseConfigured && loggedInUserId && !loadedMonthKeys.has(activeMonthKey)
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !loggedInUserId) return;
    if (loadedMonthKeys.has(activeMonthKey)) return;

    let cancelled = false;
    const yearToLoad = activeYear;
    const monthToLoad = activeMonth;
    const keyToLoad = activeMonthKey;

    loadTallySheetFromCloud(monthToLoad, yearToLoad)
      .then((cloudSheet) => {
        if (cancelled) return;
        const resolved = cloudSheet ?? createEmptyState(monthToLoad, yearToLoad);
        lastSavedSigRef.current.set(keyToLoad, JSON.stringify(resolved));
        setMonthsData((prev) => {
          const nextMap = { ...prev, [monthToLoad]: resolved };
          yearCacheRef.current.set(yearToLoad, nextMap);
          return nextMap;
        });
        setYearSummaries((prev) => ({
          ...prev,
          [yearToLoad]: {
            ...(prev[yearToLoad] ?? {}),
            [monthToLoad]: computeMonthSummary(resolved, hiddenSocietiesRef.current),
          },
        }));
        setLoadedMonthKeys((prev) => {
          const next = new Set(prev);
          next.add(keyToLoad);
          return next;
        });
      })
      .catch((err: unknown) => {
        console.error('Firestore month load failed:', err);
        if (cancelled) return;
        setLoadedMonthKeys((prev) => {
          const next = new Set(prev);
          next.add(keyToLoad);
          return next;
        });
        const msg = err instanceof Error ? err.message : String(err);
        setToast({
          text: `Firebase त्रुटी: ${msg}`,
          type: 'error',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [loggedInUserId, activeYear, activeMonth, activeMonthKey, loadedMonthKeys]);

  // Lightweight 12-month summary loader: 1 tiny 1 KB read when user opens `१२ महिने खर्च` tab!
  const isLoadingYearSummary = Boolean(
    isFirebaseConfigured &&
      loggedInUserId &&
      effectiveTab === 'months' &&
      !loadedSummaryYears.has(activeYear)
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !loggedInUserId || effectiveTab !== 'months') return;
    if (loadedSummaryYears.has(activeYear)) return;

    let cancelled = false;
    const yearToLoad = activeYear;

    const loadSummary = async () => {
      try {
        const cloudSummary = await loadYearSummaryFromCloud(yearToLoad);
        if (cancelled) return;

        if (cloudSummary && cloudSummary.isComplete) {
          setYearSummaries((prev) => ({
            ...prev,
            [yearToLoad]: {
              ...cloudSummary.months,
              ...(prev[yearToLoad] ?? {}),
            },
          }));
          setLoadedSummaryYears((prev) => {
            const next = new Set(prev);
            next.add(yearToLoad);
            return next;
          });
          return;
        }

        // One-time backfill for a year that has legacy sheets but no complete summary doc yet
        const allCloudMonths = await loadAllMonthsFromCloud(yearToLoad);
        if (cancelled) return;

        const computedMap: Partial<Record<MonthId, MonthSummaryStats>> = {};
        const nextLoadedKeys: string[] = [];

        setMonthsData((prev) => {
          const base =
            yearCacheRef.current.get(yearToLoad) ?? createEmptyMonthsMap(yearToLoad);
          const merged = { ...base };
          for (const m of MONTHS) {
            const k = `${yearToLoad}:${m.id}`;
            const sheet = allCloudMonths[m.id] ?? createEmptyState(m.id, yearToLoad);
            merged[m.id] = sheet;
            lastSavedSigRef.current.set(k, JSON.stringify(sheet));
            computedMap[m.id] = computeMonthSummary(sheet, hiddenSocietiesRef.current);
            nextLoadedKeys.push(k);
          }
          yearCacheRef.current.set(yearToLoad, merged);
          return yearToLoad === activeYear ? merged : prev;
        });

        setLoadedMonthKeys((prev) => {
          const next = new Set(prev);
          for (const k of nextLoadedKeys) next.add(k);
          return next;
        });

        setYearSummaries((prev) => ({
          ...prev,
          [yearToLoad]: computedMap,
        }));
        setLoadedSummaryYears((prev) => {
          const next = new Set(prev);
          next.add(yearToLoad);
          return next;
        });

        void saveCompleteYearSummaryToCloud(yearToLoad, computedMap).catch((err) =>
          console.error('Year summary backfill save failed:', err)
        );
      } catch (err: unknown) {
        console.error('Firestore year summary load failed:', err);
        if (cancelled) return;
        setLoadedSummaryYears((prev) => {
          const next = new Set(prev);
          next.add(yearToLoad);
          return next;
        });
      }
    };

    void loadSummary();

    return () => {
      cancelled = true;
    };
  }, [loggedInUserId, effectiveTab, activeYear, loadedSummaryYears]);

  // Smart batched auto-save: 2.5s debounce for typing edits, immediate for Excel upload / Reset
  useEffect(() => {
    const dirty = dirtyTargetRef.current;
    if (!dirty || !isFirebaseConfigured) return;
    dirtyTargetRef.current = null;

    if (pendingSaveRef.current) {
      window.clearTimeout(pendingSaveRef.current.timer);
      pendingSaveRef.current = null;
    }

    const monthToSave = dirty.month;
    const yearToSave = dirty.year;
    const payloadToSave = monthsData[monthToSave];

    if (dirty.immediate) {
      commitSheetSaveToCloud(payloadToSave, monthToSave, yearToSave);
      return;
    }

    const timer = window.setTimeout(() => {
      pendingSaveRef.current = null;
      commitSheetSaveToCloud(payloadToSave, monthToSave, yearToSave);
    }, 2500);

    pendingSaveRef.current = {
      timer,
      year: yearToSave,
      month: monthToSave,
      payload: payloadToSave,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthsData]);

  // Flush any pending unsaved sheet edit if user hides/closes tab (zero data loss with 2.5s debounce!)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };
    const handlePageHide = () => {
      flushPendingSave();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      if (pendingSaveRef.current) {
        window.clearTimeout(pendingSaveRef.current.timer);
      }
      if (prefSaveTimerRef.current !== null) {
        window.clearTimeout(prefSaveTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Compute global KPIs from teacher rows
  const stats = useMemo(() => {
    const teacherRows = dataState.rows.filter((r) => r.kind === 'teacher');
    const schoolSet = new Set<string>();
    const kendraList: string[] = [];
    const kendraSet = new Set<string>();

    let totalExpected = 0;
    let totalEntered = 0;
    let matchedCount = 0;
    let mismatchedCount = 0;

    for (const r of dataState.rows) {
      if (
        (r.kind === 'teacher' || r.kind === 'kendra_header') &&
        r.kendra &&
        !kendraSet.has(r.kendra)
      ) {
        kendraSet.add(r.kendra);
        kendraList.push(r.kendra);
      }
      if (r.kind === 'teacher') {
        schoolSet.add(r.schoolOrKendra);
        const rowSum = sumDeductions(r.deductions, r.customDeductions, hiddenSocieties);
        totalExpected += r.expectedTotal;
        totalEntered += rowSum;
        if (rowSum === r.expectedTotal) matchedCount++;
        else mismatchedCount++;
      }
    }

    return {
      totalTeachers: teacherRows.length,
      totalSchools: schoolSet.size,
      totalKendras: kendraList.length,
      kendras: kendraList,
      totalExpected,
      totalEntered,
      matchedCount,
      mismatchedCount,
    };
  }, [dataState.rows, hiddenSocieties]);

  const handleAddKendra = (kendraName: string) => {
    const formatted = kendraName.trim().toUpperCase();
    if (!formatted) return;

    const existing = stats.kendras.find(
      (k) => k.toUpperCase() === formatted
    );
    if (existing) {
      setSelectedKendra(existing);
      showToast(`"${existing}" केंद्र आधीच उपलब्ध आहे!`);
      return;
    }

    const ts = Date.now();
    const headerRow: PatsansthaRow = {
      id: `kendra-header-${ts}`,
      rowNumber: dataState.rows.length + 1,
      kind: 'kendra_header',
      serialNo: '',
      schoolOrKendra: formatted,
      teacherName: '',
      kendra: formatted,
      deductions: new Array(9).fill(0),
      expectedTotal: 0,
    };
    const starterTeacherRow: PatsansthaRow = {
      id: `row-custom-${ts}`,
      rowNumber: dataState.rows.length + 2,
      kind: 'teacher',
      serialNo: '1',
      schoolOrKendra: '',
      teacherName: '',
      kendra: formatted,
      deductions: new Array(9).fill(0),
      expectedTotal: 0,
    };
    const breakRow: PatsansthaRow = {
      id: `kendra-break-${ts}`,
      rowNumber: dataState.rows.length + 3,
      kind: 'kendra_break',
      serialNo: '',
      schoolOrKendra: `${formatted} एकूण`,
      teacherName: '',
      kendra: formatted,
      deductions: new Array(9).fill(0),
      expectedTotal: 0,
    };

    setDataState((prev) => {
      const nextRows = [...prev.rows];
      const subtotalIdx = nextRows.findIndex((r) => r.kind === 'subtotal');
      if (subtotalIdx === -1) {
        nextRows.push(headerRow, starterTeacherRow, breakRow);
      } else {
        nextRows.splice(subtotalIdx, 0, headerRow, starterTeacherRow, breakRow);
      }
      return {
        ...prev,
        isModified: true,
        rows: nextRows,
      };
    });

    setSelectedKendra(formatted);
    setActiveTab('sheet');
    showToast(`"${formatted}" केंद्र जोडले — आता थेट नोंद भरा!`);
  };

  const handleUpdateRowFields = (
    rowId: string,
    patch: Partial<
      Pick<PatsansthaRow, 'serialNo' | 'schoolOrKendra' | 'teacherName' | 'expectedTotal'>
    >
  ) => {
    setDataState((prev) => ({
      ...prev,
      isModified: true,
      rows: prev.rows.map((r) => (r.id !== rowId ? r : { ...r, ...patch })),
    }));
  };

  const handleAddBlankTeacherInKendra = (kendraName: string) => {
    const newRow: PatsansthaRow = {
      id: `row-custom-${Date.now()}`,
      rowNumber: dataState.rows.length + 1,
      kind: 'teacher',
      serialNo: String(
        dataState.rows.filter((r) => r.kind === 'teacher' && r.kendra === kendraName)
          .length + 1
      ),
      schoolOrKendra: '',
      teacherName: '',
      kendra: kendraName,
      deductions: new Array(9).fill(0),
      expectedTotal: 0,
    };

    setDataState((prev) => {
      const nextRows = [...prev.rows];
      let insertIdx = nextRows.findIndex(
        (r) => (r.kind === 'kendra_break' || r.kind === 'total') && r.kendra === kendraName
      );
      if (insertIdx === -1) {
        insertIdx = nextRows.findIndex((r) => r.kind === 'total' || r.kind === 'subtotal');
      }
      if (insertIdx === -1) nextRows.push(newRow);
      else nextRows.splice(insertIdx, 0, newRow);

      return {
        ...prev,
        isModified: true,
        rows: nextRows,
      };
    });
  };

  const handleUpdateCell = (rowId: string, societyIndex: number, value: number) => {
    setDataState((prev) => ({
      ...prev,
      isModified: true,
      rows: prev.rows.map((r) => {
        if (r.id !== rowId) return r;
        const nextDeductions = [...r.deductions];
        while (nextDeductions.length <= societyIndex) {
          nextDeductions.push(0);
        }
        nextDeductions[societyIndex] = value;
        return { ...r, deductions: nextDeductions };
      }),
    }));
  };

  const handleSaveRowModal = (
    rowId: string,
    deductions: number[],
    expectedTotal: number,
    customDeductions: CustomDeductionItem[]
  ) => {
    setDataState(
      (prev) => ({
        ...prev,
        isModified: true,
        rows: prev.rows.map((r) =>
          r.id !== rowId
            ? r
            : { ...r, deductions, expectedTotal, customDeductions }
        ),
      }),
      true
    );
    showToast('शिक्षकाची कपात रक्कम यशस्वीरित्या अद्ययावत केली!');
  };

  const handleAddNewTeacher = (payload: {
    serialNo: string;
    schoolOrKendra: string;
    teacherName: string;
    kendra: string;
    deductions: number[];
    customDeductions: CustomDeductionItem[];
    expectedTotal: number;
  }) => {
    const newRow: PatsansthaRow = {
      id: `row-custom-${Date.now()}`,
      rowNumber: dataState.rows.length + 1,
      kind: 'teacher',
      serialNo: payload.serialNo,
      schoolOrKendra: payload.schoolOrKendra,
      teacherName: payload.teacherName,
      kendra: payload.kendra,
      deductions: payload.deductions,
      customDeductions: payload.customDeductions,
      expectedTotal: payload.expectedTotal,
    };

    setDataState(
      (prev) => {
        // Insert right before the break/total row for that kendra, or before TOTAL
        const nextRows = [...prev.rows];
        let insertIdx = nextRows.findIndex(
          (r) => (r.kind === 'kendra_break' || r.kind === 'total') && r.kendra === payload.kendra
        );
        if (insertIdx === -1) {
          insertIdx = nextRows.findIndex((r) => r.kind === 'total' || r.kind === 'subtotal');
        }
        if (insertIdx === -1) nextRows.push(newRow);
        else nextRows.splice(insertIdx, 0, newRow);

        return {
          ...prev,
          isModified: true,
          rows: nextRows,
        };
      },
      true
    );
    showToast(`${payload.teacherName} यांची नोंद शीटमध्ये जोडली!`);
  };

  const handleDeleteTeacher = (row: PatsansthaRow) => {
    if (!window.confirm(`${row.teacherName} यांची नोंद कायमची delete करायची का?`)) {
      return;
    }
    setDataState(
      (prev) => ({
        ...prev,
        isModified: true,
        rows: prev.rows.filter((r) => r.id !== row.id),
      }),
      true
    );
    showToast(`${row.teacherName} यांची नोंद delete केली!`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
        showToast('अपलोड केलेल्या फाइलमध्ये कोणतीही शीट आढळली नाही.', 'error');
        return;
      }

      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const matrix = XLSX.utils.sheet_to_json<
        (string | number | boolean | null | undefined)[]
      >(firstSheet, {
        header: 1,
        defval: '',
        raw: true,
      });

      const parsed = parseRowsFromMatrix(matrix, file.name);
      const teacherCount = parsed.rows.filter((r) => r.kind === 'teacher').length;

      if (teacherCount > 0) {
        setDataState(
          (prev) => ({
            ...prev,
            metadata: parsed.metadata,
            rows: parsed.rows,
            isModified: true,
          }),
          true
        );
        setSelectedKendra('ALL');
        setSearchQuery('');
        setStatusFilter('all');
        setActiveTab('sheet');
        showToast(`"${file.name}" मधून ${teacherCount} शिक्षकांचा डेटा थेट पॅनेलमध्ये लोड झाला!`);
        return;
      }

      // Fallback to dynamic column-mapping modal if headers weren't auto-matched
      setPendingExcelUpload({ file, workbook });
    } catch (err) {
      console.error(err);
      showToast('Excel/CSV फाइल वाचताना त्रुटी आली. कृपया फॉरमॅट तपासा.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleDynamicImport = (payload: {
    metadata: SheetMetadata;
    rows: PatsansthaRow[];
    mode: 'replace' | 'append';
  }) => {
    const teacherCount = payload.rows.filter((r) => r.kind === 'teacher').length;
    if (payload.mode === 'replace') {
      setDataState(
        (prev) => ({
          ...prev,
          metadata: payload.metadata,
          rows: payload.rows,
          isModified: true,
        }),
        true
      );
    } else {
      setDataState(
        (prev) => {
          const existingWithoutSubtotal = prev.rows.filter(
            (r) => r.kind !== 'subtotal'
          );
          return {
            ...prev,
            rows: [...existingWithoutSubtotal, ...payload.rows],
            isModified: true,
          };
        },
        true
      );
    }
    setSelectedKendra('ALL');
    setSearchQuery('');
    setStatusFilter('all');
    setActiveTab('sheet');
    showToast(`"${payload.metadata.sourceName}" मधून ${teacherCount} शिक्षकांचा डेटा यशस्वीरित्या अपलोड झाला!`);
  };

  const handleResetToDefault = () => {
    if (!session) return;
    const currentUser = users.find((u) => u.id === session.userId);
    const currentRole = currentUser?.role ?? session.role;
    if (currentRole !== 'admin') return;
    const emptyState = createEmptyState(activeMonth, activeYear);
    setDataState(emptyState, true);
    setSelectedKendra('ALL');
    setSearchQuery('');
    setStatusFilter('all');
    setIsResetConfirmOpen(false);
    showToast('या महिन्याचा डेटा Firebase मधून साफ केला आहे.');
  };

  const handleAddUser = async (
    newUser: Omit<AppUser, 'id' | 'createdAt'>,
    fromPublicRegister = false
  ): Promise<boolean> => {
    const hasAdmin = users.some((u) => u.role === 'admin');
    if (fromPublicRegister && newUser.role === 'admin' && hasAdmin) {
      showToast('अ‍ॅडमिन खाते आधीच नोंदणीकृत आहे. नवीन अ‍ॅडमिन फक्त अ‍ॅडमिन पॅनेलमधून जोडता येतो.', 'error');
      return false;
    }
    const created: AppUser = {
      ...newUser,
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    try {
      await saveUserToCloud(created);
      if (!sessionRef.current) {
        const hashedCreated: AppUser = {
          ...created,
          password: hashPassword(created.password),
        };
        setUsers((prev) => [...prev, hashedCreated]);
      }
      showToast(`"${created.displayName}" खाते Firebase मध्ये तयार केले!`);
      return true;
    } catch (err: unknown) {
      console.error('Firestore create user failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Firebase मध्ये खाते तयार झाले नाही: ${msg}`, 'error');
      return false;
    }
  };

  const handleUpdateUserPassword = async (
    userId: string,
    newPassword: string
  ): Promise<boolean> => {
    try {
      await updateUserInCloud(userId, { password: newPassword });
      if (!sessionRef.current) {
        const hashed = hashPassword(newPassword);
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, password: hashed } : u))
        );
      }
      showToast('पासवर्ड Firebase मध्ये यशस्वीरित्या बदलला!');
      return true;
    } catch (err: unknown) {
      console.error('Firestore password update failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`पासवर्ड अपडेट करताना त्रुटी: ${msg}`, 'error');
      return false;
    }
  };

  const handleSetUserActive = async (userId: string, active: boolean) => {
    const target = users.find((u) => u.id === userId);
    const activeAdmins = users.filter((u) => u.role === 'admin' && u.active);
    if (
      !active &&
      target?.role === 'admin' &&
      activeAdmins.length <= 1
    ) {
      showToast('किमान एक सक्रिय अ‍ॅडमिन खाते आवश्यक आहे.', 'error');
      return;
    }
    try {
      await updateUserInCloud(userId, { active });
      showToast(
        active
          ? 'युजर प्रवेश परवानगी True (सक्रिय) केली!'
          : 'युजर प्रवेश परवानगी False (बंद) केली!'
      );
    } catch (err: unknown) {
      console.error('Firestore active toggle failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`प्रवेश बदलताना त्रुटी: ${msg}`, 'error');
    }
  };

  const handleSetUserCanEditAll = async (userId: string, canEditAll: boolean) => {
    try {
      await updateUserInCloud(userId, { canEditAll });
      showToast(
        canEditAll
          ? 'युजरला पूर्ण बदल अधिकार (True) दिले!'
          : 'युजरला फक्त रक्कम बदलण्याचा अधिकार (False) ठेवला!'
      );
    } catch (err: unknown) {
      console.error('Firestore canEditAll toggle failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`अधिकार बदलताना त्रुटी: ${msg}`, 'error');
    }
  };

  const handleSetUserCanAccessAdminPanel = async (
    userId: string,
    canAccessAdminPanel: boolean
  ) => {
    try {
      await updateUserInCloud(userId, { canAccessAdminPanel });
      showToast(
        canAccessAdminPanel
          ? 'युजरला अ‍ॅडमिन पॅनेलचा प्रवेश (True) दिला!'
          : 'युजरचा अ‍ॅडमिन पॅनेल प्रवेश (False) बंद केला!'
      );
    } catch (err: unknown) {
      console.error('Firestore admin panel access toggle failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`अ‍ॅडमिन पॅनेल प्रवेश बदलताना त्रुटी: ${msg}`, 'error');
    }
  };

  const handleChangeUserRole = async (userId: string, role: UserRole) => {
    const target = users.find((u) => u.id === userId);
    const activeAdmins = users.filter((u) => u.role === 'admin' && u.active);
    if (
      role === 'user' &&
      target?.role === 'admin' &&
      activeAdmins.length <= 1
    ) {
      showToast('किमान एक सक्रिय अ‍ॅडमिन खाते आवश्यक आहे.', 'error');
      return;
    }
    try {
      await updateUserInCloud(userId, { role });
      showToast('युजरचा प्रकार (Role) Firebase मध्ये अद्ययावत केला!');
    } catch (err: unknown) {
      console.error('Firestore role update failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`प्रकार बदलताना त्रुटी: ${msg}`, 'error');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    const activeAdmins = users.filter((u) => u.role === 'admin' && u.active);
    if (target?.role === 'admin' && activeAdmins.length <= 1) {
      showToast('शेवटचे सक्रिय अ‍ॅडमिन खाते हटवता येत नाही.', 'error');
      return;
    }
    try {
      await deleteUserFromCloud(userId);
      showToast('युजर खाते Firebase मधून हटवले!');
    } catch (err: unknown) {
      console.error('Firestore delete user failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`खाते हटवताना त्रुटी: ${msg}`, 'error');
    }
  };

  const loadedMonthIdsForYear = useMemo(() => {
    const set = new Set<MonthId>();
    const prefix = `${activeYear}:`;
    loadedMonthKeys.forEach((k) => {
      if (k.startsWith(prefix)) {
        set.add(k.slice(prefix.length) as MonthId);
      }
    });
    return set;
  }, [loadedMonthKeys, activeYear]);

  if (!session) {
    return (
      <LoginScreen
        users={users}
        isLoadingUsers={isLoadingUsers}
        isFirebaseConfigured={isFirebaseConfigured}
        skipSplash={skipLoginSplash}
        onLogin={(nextSession) => {
          updateSession(nextSession);
          const canOpenAdmin =
            nextSession.role === 'admin' || Boolean(nextSession.canAccessAdminPanel);
          setActiveTab(
            nextSession.loginPortal === 'admin' && canOpenAdmin ? 'admin' : 'sheet'
          );
          showToast(`स्वागत आहे, ${nextSession.displayName}!`);
          void recordUserLoginInCloud(nextSession.userId).catch((err) => {
            console.error('Firestore lastLoginAt update failed:', err);
          });
        }}
        onRegister={(newUser) => handleAddUser(newUser, true)}
        onResetPassword={handleUpdateUserPassword}
      />
    );
  }

  const canFullEdit =
    effectiveRole === 'admin' || Boolean(activeUserRecord?.canEditAll);

  const activeMonthName =
    MONTHS.find((m) => m.id === activeMonth)?.nameMr ?? 'जून';
  const activeMonthYearLabel = `${activeMonthName} ${toMarathiDigits(activeYear)}`;
  const activeExpectedTitle = `संस्था कपात ${activeMonthName} ${activeYear} खालील प्रमाणे आहे`;

  const societyCountMr = toMarathiDigits(SOCIETIES.length + extraSocieties.length);
  const kendraCountMr = toMarathiDigits(
    new Set(
      [...DEFAULT_KENDRAS, ...stats.kendras]
        .map((k) => normalizeKendraKey(k))
        .filter(Boolean)
    ).size
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-br from-[#c8d4e3] via-[#d2ddeb] to-[#c5d2e2] text-slate-900 flex flex-col">
      {/* Top Navbar / Hero Header */}
      <header className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-lg border-b border-indigo-900/60 no-print">
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="relative max-w-[1600px] mx-auto px-4 sm:px-6 py-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            {/* Title & Logo */}
            <div className="flex items-center gap-3.5">
              <div className="h-12 sm:h-14 md:h-16 aspect-[3/4] rounded-xl sm:rounded-2xl overflow-hidden shadow-md ring-2 ring-amber-400/60 shrink-0 bg-[#466373]">
                <img
                  src="/shahu-maharaj-logo.jpg"
                  alt="राजर्षी शाहू महाराज"
                  className="w-full h-full object-contain object-center"
                />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-brand text-xl sm:text-2xl font-extrabold tracking-tight leading-tight bg-gradient-to-r from-white via-sky-100 to-cyan-200 bg-clip-text text-transparent">
                    शाहूवाडी पतसंस्था कपात
                  </h1>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              {canFullEdit && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shadow-indigo-600/20 hover:-translate-y-0.5 hover:shadow-md transition-all cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Excel / CSV अपलोड
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  exportToXlsx(
                    dataState.rows,
                    {
                      ...dataState.metadata,
                      expectedColumnTitle: activeExpectedTitle,
                    },
                    activeMonthName,
                    societyNames,
                    activeYear,
                    extraSocieties,
                    hiddenSocieties
                  );
                  showToast(`${activeMonthName} ${toMarathiDigits(activeYear)} ची Excel (.xlsx) फाइल डाउनलोड झाली!`);
                }}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 hover:-translate-y-0.5 hover:shadow-md transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Excel डाउनलोड ({activeMonthName} {toMarathiDigits(activeYear)})
              </button>

              {effectiveRole === 'admin' && (dataState.isModified || dataState.rows.length > 0) && (
                <button
                  type="button"
                  onClick={() => setIsResetConfirmOpen(true)}
                  className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/35 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="या महिन्याचा डेटा रीसेट करा (फक्त अ‍ॅडमिन)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  रीसेट
                </button>
              )}

              {hasAdminPanelAccess && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    effectiveTab === 'admin'
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                      : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/35'
                  }`}
                  title="अ‍ॅडमिन पॅनेल उघडा (युजर व अ‍ॅडमिन प्रवेश व्यवस्थापित करा)"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>अ‍ॅडमिन पॅनेल ({users.length})</span>
                  {users.some((u) => !u.active) && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white tabular-nums">
                      {users.filter((u) => !u.active).length} बंद
                    </span>
                  )}
                </button>
              )}

              <span
                title={
                  session.email
                    ? `${session.displayName} (${session.email})`
                    : `${session.displayName} (@${session.username})`
                }
                className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border max-w-full truncate ${
                  effectiveRole === 'admin'
                    ? 'bg-indigo-500/25 text-indigo-100 border-indigo-400/40'
                    : 'bg-slate-800/80 text-sky-100 border-slate-600/60'
                }`}
              >
                {effectiveRole === 'admin' ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                ) : (
                  <User className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                )}
                <span className="truncate">
                  {effectiveRole === 'admin' ? 'Admin' : 'User'}:{' '}
                  {session.displayName || session.email || session.username}
                </span>
              </span>

              {/* Live Firebase Save Status Pill */}
              {isFirebaseConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    if (syncStatus === 'pending') {
                      flushPendingSave();
                    } else if (syncStatus === 'error') {
                      commitSheetSaveToCloud(dataState, activeMonth, activeYear);
                    }
                  }}
                  title={
                    syncStatus === 'saved'
                      ? 'सर्व बदल Firebase मध्ये सुरक्षित सेव्ह आहेत'
                      : syncStatus === 'pending'
                        ? 'लगेच Firebase मध्ये सेव्ह करण्यासाठी क्लिक करा'
                        : syncStatus === 'saving'
                          ? 'Firebase मध्ये सेव्ह होत आहे...'
                          : 'पुन्हा सेव्ह करण्यासाठी क्लिक करा'
                  }
                  className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                    syncStatus === 'saved'
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30 cursor-default'
                      : syncStatus === 'pending'
                        ? 'bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border-amber-400/40 cursor-pointer'
                        : syncStatus === 'saving'
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/35 cursor-wait'
                          : 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-200 border-rose-400/45 cursor-pointer'
                  }`}
                >
                  {syncStatus === 'saved' ? (
                    <>
                      <CloudCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>सेव्ह ✓</span>
                    </>
                  ) : syncStatus === 'pending' ? (
                    <>
                      <CloudUpload className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>सेव्ह करा</span>
                    </>
                  ) : syncStatus === 'saving' ? (
                    <>
                      <CloudUpload className="w-3.5 h-3.5 text-sky-300 animate-pulse shrink-0" />
                      <span>सेव्ह होत आहे...</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      <span>पुन्हा सेव्ह करा</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  flushPendingSave();
                  const needsUsersRefresh = !hasAdminPanelAccess;
                  resetMemoryCaches(activeYear);
                  setSkipLoginSplash(true);
                  updateSession(null);
                  setActiveTab('sheet');
                  if (needsUsersRefresh && isFirebaseConfigured) {
                    void loadUsersFromCloud()
                      .then((cloudUsers) => setUsers(cloudUsers))
                      .catch(() => {});
                  }
                }}
                className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-rose-500/25 text-slate-200 hover:text-white border border-slate-600/60 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="लॉगआउट करा"
              >
                <LogOut className="w-3.5 h-3.5" />
                बाहेर पडा
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Print-Only Header */}
      <div className="hidden print:block p-4 text-center border-b border-slate-300">
        <h1 className="text-xl font-bold">शाहूवाडी पतसंस्था कपात</h1>
        <p className="text-xs text-slate-600">पतसंस्था कपात पडताळणी अहवाल</p>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
        {/* KPI Dashboard Cards */}
        <KpiCards
          totalTeachers={stats.totalTeachers}
          totalSchools={stats.totalSchools}
          totalKendras={stats.totalKendras}
          totalExpected={stats.totalExpected}
          totalEntered={stats.totalEntered}
          matchedCount={stats.matchedCount}
          mismatchedCount={stats.mismatchedCount}
          activeStatusFilter={statusFilter}
          monthLabel={activeMonthYearLabel}
          onFilterStatus={(st) => {
            setStatusFilter(st);
            setActiveTab('sheet');
          }}
        />

        {/* View Tabs */}
        <div className="relative z-30 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap w-full xl:w-auto p-1.5 rounded-2xl bg-[#dde6f2]/95 backdrop-blur-md border border-indigo-200/80 shadow-sm gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('sheet');
                setSocietyMenuOpen(false);
              }}
              className={`w-full lg:w-auto justify-center text-center px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
                effectiveTab === 'sheet'
                  ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-600 hover:text-indigo-700 hover:bg-indigo-50/70'
              }`}
            >
              <Table2 className="w-4 h-4 shrink-0" />
              मुख्य Excel शीट (Tally Sheet)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('kendras');
                setSocietyMenuOpen(false);
              }}
              className={`w-full lg:w-auto justify-center text-center px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
                effectiveTab === 'kendras'
                  ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-600 hover:text-indigo-700 hover:bg-indigo-50/70'
              }`}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              केंद्रनिहाय सारांश ({kendraCountMr})
            </button>
            <div className="relative w-full lg:w-auto" ref={societyMenuRef}>
              <div
                className={`flex w-full lg:w-auto items-center rounded-xl transition-all ${
                  effectiveTab === 'societies' || effectiveTab === 'other_deductions'
                    ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 text-white shadow-md shadow-indigo-600/25'
                    : 'text-slate-600 hover:bg-indigo-50/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('societies');
                    setSocietyMenuOpen(false);
                  }}
                  className={`flex-1 lg:flex-initial justify-center text-center pl-3 sm:pl-3.5 pr-2 sm:pr-2.5 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer rounded-l-xl whitespace-nowrap ${
                    effectiveTab === 'societies' || effectiveTab === 'other_deductions'
                      ? 'text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Landmark className="w-4 h-4 shrink-0" />
                  <span>
                    {effectiveTab === 'other_deductions'
                      ? `पतसंस्थानिहाय सारांश (${societyCountMr}) • इतर कपात`
                      : `पतसंस्थानिहाय सारांश (${societyCountMr})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSocietyMenuOpen((prev) => !prev)}
                  aria-expanded={societyMenuOpen}
                  aria-haspopup="menu"
                  title="इतर कपात पर्याय उघडा"
                  className={`px-2 py-2 border-l cursor-pointer rounded-r-xl transition-colors ${
                    effectiveTab === 'societies' || effectiveTab === 'other_deductions'
                      ? 'border-white/20 text-white hover:bg-[#dde6f2]/10'
                      : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-150 ${
                      societyMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {societyMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 sm:left-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#dde6f2] border border-indigo-200/80 shadow-2xl shadow-slate-900/20 p-1.5 z-50 animate-fade-slide-up"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveTab('societies');
                      setSocietyMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      effectiveTab === 'societies'
                        ? 'bg-blue-50 text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-1.5 rounded-lg ${
                          effectiveTab === 'societies'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Landmark className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold">पतसंस्थानिहाय सारांश ({societyCountMr})</p>
                        <p className="text-[11px] text-slate-500">
                          सर्व {societyCountMr} पतसंस्थांचा एकत्रित सारांश
                        </p>
                      </div>
                    </div>
                    {effectiveTab === 'societies' && (
                      <Check className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveTab('other_deductions');
                      setSocietyMenuOpen(false);
                    }}
                    className={`mt-1 w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      effectiveTab === 'other_deductions'
                        ? 'bg-blue-50 text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-1.5 rounded-lg ${
                          effectiveTab === 'other_deductions'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Table2 className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold">इतर कपात</p>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 tabular-nums">
                            {(dataState.otherDeductions ?? []).length}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          स्वतंत्र कपात नोंद व Tally Match तक्ता
                        </p>
                      </div>
                    </div>
                    {effectiveTab === 'other_deductions' && (
                      <Check className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('months');
                setSocietyMenuOpen(false);
              }}
              className={`w-full lg:w-auto justify-center text-center px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
                effectiveTab === 'months'
                  ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-600 hover:text-indigo-700 hover:bg-indigo-50/70'
              }`}
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              १२ महिने खर्च
            </button>
            {hasAdminPanelAccess && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin');
                  setSocietyMenuOpen(false);
                }}
                className={`w-full lg:w-auto justify-center text-center px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  effectiveTab === 'admin'
                    ? 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-amber-300 shadow-md shadow-slate-900/25'
                    : 'text-slate-700 hover:text-indigo-900 hover:bg-amber-50/80'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                अ‍ॅडमिन पॅनेल ({users.length})
              </button>
            )}
          </div>

          {/* Month & Year Switcher */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto self-start lg:self-auto bg-[#dde6f2]/95 backdrop-blur-xs border border-indigo-200/80 rounded-2xl p-1.5 shadow-sm">
            {/* Month Select */}
            <div className="flex-1 sm:flex-none flex items-center gap-1.5 rounded-xl bg-indigo-50/80 border border-indigo-200/80 px-2.5 py-1.5">
              <CalendarDays className="w-4 h-4 text-indigo-600 shrink-0" />
              <select
                id="active-month-select"
                aria-label="महिना निवडा"
                value={activeMonth}
                onChange={(e) => {
                  handleChangeMonth(e.target.value as MonthId, false);
                }}
                className="w-full sm:w-auto bg-transparent text-xs sm:text-sm font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                {MONTHS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.number}. {m.nameMr} ({m.nameEn})
                  </option>
                ))}
              </select>
            </div>

            {/* Year Select */}
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200/90 px-2.5 py-1.5">
              <CalendarDays className="w-4 h-4 text-slate-600 shrink-0" />
              <select
                id="active-year-select"
                aria-label="वर्ष निवडा"
                value={activeYear}
                onChange={(e) => handleChangeYear(Number(e.target.value))}
                className="bg-transparent text-xs sm:text-sm font-extrabold text-slate-800 focus:outline-none cursor-pointer"
              >
                {YEARS.map((yr) => (
                  <option key={yr} value={yr}>
                    {toMarathiDigits(yr)} ({yr})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Active View */}
        {effectiveTab === 'admin' && hasAdminPanelAccess && (
          <AdminPanelView
            session={session}
            users={users}
            onAddUser={(newUser) => handleAddUser(newUser, false)}
            onSetActive={handleSetUserActive}
            onSetCanEditAll={handleSetUserCanEditAll}
            onSetCanAccessAdminPanel={handleSetUserCanAccessAdminPanel}
            onChangeRole={handleChangeUserRole}
            onUpdatePassword={handleUpdateUserPassword}
            onDeleteUser={handleDeleteUser}
            onNotify={(msg, type) => showToast(msg, type)}
          />
        )}

        {effectiveTab === 'sheet' && isLoadingActiveMonth && stats.totalTeachers === 0 && (
          <div className="animate-fade-slide-up bg-[#dde6f2] rounded-3xl border border-indigo-200/80 shadow-lg shadow-slate-900/5 p-10 text-center max-w-xl mx-auto">
            <p className="text-base font-extrabold text-slate-900">
              Firebase मधून डेटा लोड होत आहे...
            </p>
            <p className="mt-1.5 text-xs text-slate-600">
              कृपया थांबा, {activeMonthName} {toMarathiDigits(activeYear)} ची पतसंस्था कपात शीट आणली जात आहे.
            </p>
          </div>
        )}

        {effectiveTab === 'sheet' && !isLoadingActiveMonth && stats.totalTeachers === 0 && (
          <div className="animate-fade-slide-up relative overflow-hidden bg-[#dde6f2] rounded-3xl border border-indigo-200/80 shadow-lg shadow-slate-900/5 p-8 sm:p-12 text-center max-w-2xl mx-auto">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-lg shadow-blue-600/25 ring-4 ring-blue-50">
              <Upload className="w-8 h-8" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold text-slate-900 tracking-tight">
              नवीन पतसंस्था कपात नोंद सुरू करा
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              सध्या शीट रिकामी आहे. तुमची Excel / CSV फाइल अपलोड करून कपात नोंद सुरू करा.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-600">
              <span className="px-3 py-1 rounded-full bg-slate-50 border border-slate-200">
                १. Excel / CSV अपलोड
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-3 py-1 rounded-full bg-slate-50 border border-slate-200">
                २. कपात रक्कम भरा
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                ३. Firebase व Excel सेव्ह
              </span>
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {canFullEdit ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Excel / CSV अपलोड करा
                </button>
              ) : (
                <p className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                  या महिन्यात नवीन शीट जोडण्यासाठी अ‍ॅडमिनची परवानगी आवश्यक आहे.
                </p>
              )}
            </div>
          </div>
        )}

        {effectiveTab === 'sheet' && stats.totalTeachers > 0 && (
          <TallySheetTable
            rows={dataState.rows}
            societyNames={societyNames}
            extraSocieties={extraSocieties}
            hiddenSocieties={hiddenSocieties}
            expectedColumnTitle={activeExpectedTitle}
            monthLabel={activeMonthYearLabel}
            kendras={stats.kendras}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedKendra={selectedKendra}
            onKendraChange={setSelectedKendra}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            onUpdateCell={handleUpdateCell}
            onUpdateRowFields={handleUpdateRowFields}
            onEditRowModal={(row) => setEditingRow(row)}
            onDeleteRow={handleDeleteTeacher}
            onAddKendra={handleAddKendra}
            onAddRowInKendra={handleAddBlankTeacherInKendra}
            canFullEdit={canFullEdit}
            isAdmin={effectiveRole === 'admin'}
          />
        )}

        {effectiveTab === 'kendras' && (
          <KendraSummaryView
            rows={dataState.rows}
            societyNames={societyNames}
            extraSocieties={extraSocieties}
            hiddenSocieties={hiddenSocieties}
            monthYearLabel={activeMonthYearLabel}
            onSelectKendra={(k) => {
              setSelectedKendra(k);
              setActiveTab('sheet');
            }}
            onNotify={(msg) => showToast(msg)}
          />
        )}

        {effectiveTab === 'societies' && (
          <SocietySummaryView
            rows={dataState.rows}
            societyNames={societyNames}
            extraSocieties={extraSocieties}
            hiddenSocieties={hiddenSocieties}
            isAdmin={effectiveRole === 'admin'}
            onToggleHideSociety={handleToggleHideSociety}
            onAddSociety={handleAddSociety}
            sheetTitle={dataState.metadata.title}
            monthYearLabel={activeMonthYearLabel}
            onEditRowModal={(row) => setEditingRow(row)}
            onUpdateCell={handleUpdateCell}
            onUpdateTeacherName={(rowId, teacherName) =>
              handleUpdateRowFields(rowId, { teacherName })
            }
            onUpdateSocietyName={handleUpdateSocietyName}
            onNotify={(msg) => showToast(msg)}
          />
        )}

        {effectiveTab === 'months' && (
          <MonthlySummaryView
            year={activeYear}
            years={YEARS}
            onChangeYear={handleChangeYear}
            activeMonth={activeMonth}
            monthsData={monthsData}
            yearSummary={yearSummaries[activeYear]}
            loadedMonthIds={loadedMonthIdsForYear}
            hiddenSocieties={hiddenSocieties}
            isLoadingSummary={isLoadingYearSummary}
            onSelectMonth={(monthId) => {
              handleChangeMonth(monthId, true);
            }}
            onNotify={(msg) => showToast(msg)}
          />
        )}

        {effectiveTab === 'other_deductions' && (
          <OtherDeductionsTable
            rows={dataState.otherDeductions ?? []}
            societyNames={societyNames}
            year={activeYear}
            expectedColumnTitle={activeExpectedTitle}
            canFullEdit={canFullEdit}
            isAdmin={effectiveRole === 'admin'}
            onAddRow={(data) => {
              setDataState((prev) => {
                const current = prev.otherDeductions ?? [];
                const nextRow: OtherDeductionRow = {
                  id: `other_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  serialNo: data.serialNo || String(current.length + 1),
                  schoolName: data.schoolName,
                  teacherName: data.teacherName,
                  deductions: data.deductions,
                  customDeductions: data.customDeductions,
                  expectedTotal: data.expectedTotal,
                };
                return {
                  ...prev,
                  otherDeductions: [...current, nextRow],
                  isModified: true,
                };
              });
            }}
            onUpdateRow={(rowId, updater) => {
              setDataState((prev) => ({
                ...prev,
                otherDeductions: (prev.otherDeductions ?? []).map((r) =>
                  r.id === rowId ? updater(r) : r
                ),
                isModified: true,
              }));
            }}
            onDeleteRow={(rowId) => {
              setDataState((prev) => ({
                ...prev,
                otherDeductions: (prev.otherDeductions ?? []).filter(
                  (r) => r.id !== rowId
                ),
                isModified: true,
              }));
              showToast('इतर कपात मधील नोंद हटवली');
            }}
            onNotify={(msg) => showToast(msg)}
          />
        )}
      </main>

      {/* Edit Existing Teacher Modal */}
      {editingRow && (
        <TeacherEditModal
          row={editingRow}
          societyNames={societyNames}
          extraSocieties={extraSocieties}
          hiddenSocieties={hiddenSocieties}
          kendras={stats.kendras}
          monthLabel={activeMonthYearLabel}
          canFullEdit={canFullEdit}
          isAdmin={effectiveRole === 'admin'}
          onClose={() => setEditingRow(null)}
          onSaveExisting={handleSaveRowModal}
          onAddNew={handleAddNewTeacher}
          onDelete={handleDeleteTeacher}
        />
      )}

      {/* Dynamic Excel Upload Modal */}
      {pendingExcelUpload && (
        <DynamicExcelUploadModal
          file={pendingExcelUpload.file}
          workbook={pendingExcelUpload.workbook}
          kendras={stats.kendras}
          onClose={() => setPendingExcelUpload(null)}
          onImport={handleDynamicImport}
        />
      )}

      {/* Admin Reset Warning Modal */}
      {isResetConfirmOpen && effectiveRole === 'admin' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-warning-title"
        >
          <div className="bg-[#dde6f2] rounded-2xl border border-rose-200 shadow-2xl max-w-md w-full p-6 animate-fade-slide-up">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 id="reset-warning-title" className="text-base font-extrabold text-slate-900">
                  सावधान! डेटा रीसेट करायचा आहे का?
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  <strong>
                    {activeMonthName} {toMarathiDigits(activeYear)}
                  </strong>{' '}
                  या महिन्यातील सर्व शिक्षक, पतसंस्था कपात आणि इतर कपात डेटा कायमचा साफ केला जाईल. ही क्रिया पूर्ववत करता येणार नाही.
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-[#dde6f2] hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
              >
                रद्द करा
              </button>
              <button
                type="button"
                onClick={handleResetToDefault}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                होय, डेटा रीसेट करा
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 z-50 px-4 py-3 rounded-xl shadow-lg border flex items-center gap-2.5 text-xs sm:text-sm font-semibold transition-all no-print ${
            toast.type === 'success'
              ? 'bg-slate-900 text-white border-emerald-500/40'
              : 'bg-rose-950 text-rose-100 border-rose-500/50'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}

export default App;
