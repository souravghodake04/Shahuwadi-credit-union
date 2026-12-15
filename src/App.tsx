import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Download,
  RotateCcw,
  UserPlus,
  Table2,
  LayoutGrid,
  Landmark,
  CheckCircle2,
  AlertCircle,
  Cloud,
  CloudOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  CalendarDays,
  LogOut,
  User,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth, isFirebaseConfigured } from './firebase';
import {
  loadAllMonthsFromCloud,
  saveTallySheetToCloud,
  saveTeacherEntryToCloud,
  deleteTeacherEntryFromCloud,
} from './services/tallyFirestore';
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
import { UserAccessModal } from './components/UserAccessModal';
import { DynamicExcelUploadModal } from './components/DynamicExcelUploadModal';
import {
  AUTH_SESSION_STORAGE_KEY,
  AUTH_USERS_STORAGE_KEY,
  loadStoredSession,
  loadStoredUsers,
  type AppUser,
  type AuthSession,
  type UserRole,
} from './types/auth';

const LEGACY_STORAGE_KEY = 'patsanstha_tally_june_2025_v3';
const MONTHS_STORAGE_KEY = 'patsanstha_tally_12months_v1';
const ACTIVE_MONTH_STORAGE_KEY = 'patsanstha_tally_active_month_v1';
const ACTIVE_YEAR_STORAGE_KEY = 'patsanstha_tally_active_year_v1';
const YEARS = [2024, 2025, 2026, 2027, 2028, 2029, 2030] as const;

function getMonthsStorageKey(year: number): string {
  return year === 2025
    ? MONTHS_STORAGE_KEY
    : `patsanstha_tally_12months_${year}_v1`;
}

function getInitialActiveYear(): number {
  try {
    const saved = Number(localStorage.getItem(ACTIVE_YEAR_STORAGE_KEY));
    if (YEARS.includes(saved as (typeof YEARS)[number])) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 2025;
}

type ActiveTab =
  | 'sheet'
  | 'kendras'
  | 'societies'
  | 'other_deductions'
  | 'months';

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

function createInitialMonthsMap(year = 2025): Record<MonthId, StoredState> {
  const base = {} as Record<MonthId, StoredState>;
  for (const m of MONTHS) {
    base[m.id] = createEmptyState(m.id, year);
  }

  try {
    const savedMap = localStorage.getItem(getMonthsStorageKey(year));
    if (savedMap) {
      const parsed = JSON.parse(savedMap) as Partial<Record<MonthId, StoredState>>;
      for (const m of MONTHS) {
        const entry = parsed[m.id];
        if (entry && Array.isArray(entry.rows)) {
          base[m.id] = entry;
        }
      }
      return base;
    }

    // Migrate legacy single-month June 2025 data seamlessly
    if (year === 2025) {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy) as StoredState;
        if (parsed && Array.isArray(parsed.rows)) {
          base.jun = parsed;
        }
      }
    }
  } catch {
    // ignore corrupted localStorage
  }

  return base;
}

function getInitialActiveMonth(): MonthId {
  try {
    const saved = localStorage.getItem(ACTIVE_MONTH_STORAGE_KEY) as MonthId | null;
    if (saved && MONTHS.some((m) => m.id === saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'jun';
}

const SOCIETY_NAMES_STORAGE_KEY = 'patsanstha_society_names_v1';
const EXTRA_SOCIETIES_STORAGE_KEY = 'patsanstha_extra_societies_v1';
const HIDDEN_SOCIETIES_STORAGE_KEY = 'patsanstha_hidden_societies_v1';
const EXTRA_SOCIETY_COLORS = ['#0ea5e9', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#84cc16'];

export function App() {
  const [users, setUsers] = useState<AppUser[]>(() => loadStoredUsers());
  const [session, setSession] = useState<AuthSession | null>(() =>
    loadStoredSession()
  );
  const [skipLoginSplash, setSkipLoginSplash] = useState(false);
  const [societyNames, setSocietyNames] = useState<string[]>(() => {
    const defaults = SOCIETIES.map((s) => s.name);
    try {
      const raw = localStorage.getItem(SOCIETY_NAMES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === defaults.length) {
          return parsed.map((val, idx) =>
            typeof val === 'string' && val.trim() ? val : defaults[idx]
          );
        }
      }
    } catch {
      // ignore storage errors
    }
    return defaults;
  });

  const [extraSocieties, setExtraSocieties] = useState<SocietyDef[]>(() => {
    try {
      const raw = localStorage.getItem(EXTRA_SOCIETIES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        EXTRA_SOCIETIES_STORAGE_KEY,
        JSON.stringify(extraSocieties)
      );
    } catch {
      // ignore storage errors
    }
  }, [extraSocieties]);

  const [hiddenSocieties, setHiddenSocieties] = useState<boolean[]>(() => {
    const defaults = new Array(SOCIETIES.length).fill(false);
    try {
      const raw = localStorage.getItem(HIDDEN_SOCIETIES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= defaults.length) {
          return parsed.map((val) => Boolean(val));
        }
      }
    } catch {
      // ignore storage errors
    }
    return defaults;
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        HIDDEN_SOCIETIES_STORAGE_KEY,
        JSON.stringify(hiddenSocieties)
      );
    } catch {
      // ignore storage errors
    }
  }, [hiddenSocieties]);

  const handleToggleHideSociety = (index: number) => {
    setHiddenSocieties((prev) => {
      const next = [...prev];
      while (next.length <= index) next.push(false);
      next[index] = !next[index];
      const socName =
        index < SOCIETIES.length
          ? societyNames[index] || SOCIETIES[index]?.name
          : extraSocieties[index - SOCIETIES.length]?.name || 'पतसंस्था';
      showToast(
        next[index]
          ? `"${socName}" मुख्य स्क्रीनवरून लपवली!`
          : `"${socName}" पुन्हा मुख्य स्क्रीनवर दाखवली!`
      );
      return next;
    });
  };

  useEffect(() => {
    try {
      localStorage.setItem(
        SOCIETY_NAMES_STORAGE_KEY,
        JSON.stringify(societyNames)
      );
    } catch {
      // ignore storage errors
    }
  }, [societyNames]);

  const handleUpdateSocietyName = (index: number, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (index < SOCIETIES.length) {
      setSocietyNames((prev) =>
        prev.map((curr, idx) => (idx === index ? trimmed : curr))
      );
    } else {
      setExtraSocieties((prev) =>
        prev.map((soc) =>
          soc.index === index
            ? { ...soc, name: trimmed, shortName: trimmed }
            : soc
        )
      );
    }
    showToast('पतसंस्थेचे नाव अद्ययावत केले!');
  };

  const handleAddSociety = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setExtraSocieties((prev) => {
      const nextIndex = SOCIETIES.length + prev.length;
      const color = EXTRA_SOCIETY_COLORS[prev.length % EXTRA_SOCIETY_COLORS.length];
      return [
        ...prev,
        {
          id: `extra_${Date.now()}`,
          index: nextIndex,
          name: trimmed,
          shortName: trimmed,
          color,
        },
      ];
    });
    showToast(`"${trimmed}" पतसंस्था जोडली!`);
  };

  useEffect(() => {
    try {
      localStorage.setItem(AUTH_USERS_STORAGE_KEY, JSON.stringify(users));
    } catch {
      // ignore storage errors
    }
  }, [users]);

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [session]);

  const [activeYear, setActiveYear] = useState<number>(() =>
    getInitialActiveYear()
  );
  const [monthsData, setMonthsData] = useState<Record<MonthId, StoredState>>(() =>
    createInitialMonthsMap(getInitialActiveYear())
  );
  const [activeMonth, setActiveMonth] = useState<MonthId>(() =>
    getInitialActiveMonth()
  );
  const dataState = monthsData[activeMonth];

  const handleChangeYear = (nextYear: number) => {
    if (nextYear === activeYear) return;
    try {
      localStorage.setItem(
        getMonthsStorageKey(activeYear),
        JSON.stringify(monthsData)
      );
      localStorage.setItem(ACTIVE_YEAR_STORAGE_KEY, String(nextYear));
    } catch {
      // ignore storage errors
    }
    hasLoadedCloudRef.current = false;
    setMonthsData(createInitialMonthsMap(nextYear));
    setActiveYear(nextYear);
    setSelectedKendra('ALL');
    setSearchQuery('');
    showToast(`${toMarathiDigits(nextYear)} (${nextYear}) वर्ष निवडले!`);
  };

  const setDataState = (
    updater: StoredState | ((prev: StoredState) => StoredState)
  ) => {
    setMonthsData((prevMap) => {
      const current = prevMap[activeMonth];
      const next =
        typeof updater === 'function' ? updater(current) : updater;
      return {
        ...prevMap,
        [activeMonth]: next,
      };
    });
  };

  const [activeTab, setActiveTab] = useState<ActiveTab>('sheet');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKendra, setSelectedKendra] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'matched' | 'mismatched'>('all');

  const [editingRow, setEditingRow] = useState<PatsansthaRow | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [isUserAccessOpen, setIsUserAccessOpen] = useState(false);
  const [pendingExcelUpload, setPendingExcelUpload] = useState<{
    file: File;
    workbook: XLSX.WorkBook;
  } | null>(null);
  const [societyMenuOpen, setSocietyMenuOpen] = useState(false);
  const societyMenuRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'unconfigured' | 'syncing' | 'synced' | 'error'>(
    isFirebaseConfigured ? 'syncing' : 'unconfigured',
  );
  const hasLoadedCloudRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  // Load initial data for all 12 months from Firestore for activeYear
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    let cancelled = false;
    const yearToLoad = activeYear;
    loadAllMonthsFromCloud(yearToLoad)
      .then(async (cloudMap) => {
        if (cancelled) return;
        const hasAnyCloud = Object.keys(cloudMap).length > 0;
        if (hasAnyCloud) {
          setMonthsData((prev) => {
            const merged = { ...prev };
            for (const m of MONTHS) {
              if (cloudMap[m.id]) {
                merged[m.id] = cloudMap[m.id]!;
              }
            }
            return merged;
          });
        } else if (monthsData[activeMonth].rows.length > 0) {
          await saveTallySheetToCloud(
            monthsData[activeMonth],
            activeMonth,
            yearToLoad
          );
        }
        if (cancelled) return;
        hasLoadedCloudRef.current = true;
        setCloudStatus('synced');
      })
      .catch((err: unknown) => {
        console.error('Firestore initial sync failed:', err);
        if (cancelled) return;
        hasLoadedCloudRef.current = true;
        setCloudStatus('error');
        const msg = err instanceof Error ? err.message : String(err);
        setToast({
          text: `Firebase त्रुटी: ${msg}`,
          type: 'error',
        });
      });

  return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeYear]);

  // Persist changes to localStorage and debounced to Firestore for activeMonth & activeYear
  useEffect(() => {
    try {
      localStorage.setItem(
        getMonthsStorageKey(activeYear),
        JSON.stringify(monthsData)
      );
      localStorage.setItem(ACTIVE_MONTH_STORAGE_KEY, activeMonth);
      localStorage.setItem(ACTIVE_YEAR_STORAGE_KEY, String(activeYear));
    } catch {
      // ignore storage quota errors
    }

    if (!isFirebaseConfigured || !hasLoadedCloudRef.current) return;

    setCloudStatus('syncing');
    const monthToSave = activeMonth;
    const yearToSave = activeYear;
    const payloadToSave = monthsData[monthToSave];
    const timer = window.setTimeout(() => {
      saveTallySheetToCloud(payloadToSave, monthToSave, yearToSave)
        .then(() => setCloudStatus('synced'))
        .catch((err) => {
          console.error('Firestore save failed:', err);
          setCloudStatus('error');
          setToast({
            text: 'Firestore मध्ये डेटा सेव्ह करताना त्रुटी आली. कृपया Firestore Rules तपासा.',
            type: 'error',
          });
        });
    }, 600);

  return () => window.clearTimeout(timer);
  }, [monthsData, activeMonth, activeYear]);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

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
    let updatedRow: PatsansthaRow | null = null;
    setDataState((prev) => ({
      ...prev,
      isModified: true,
      rows: prev.rows.map((r) => {
        if (r.id !== rowId) return r;
        updatedRow = { ...r, ...patch };
        return updatedRow;
      }),
    }));
    if (updatedRow) {
      void saveTeacherEntryToCloud(updatedRow).catch((err) => {
        console.error('Firestore teacher entry sync failed:', err);
      });
    }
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
    let updatedRow: PatsansthaRow | null = null;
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
        updatedRow = { ...r, deductions: nextDeductions };
        return updatedRow;
      }),
    }));
    if (updatedRow) {
      void saveTeacherEntryToCloud(updatedRow).catch((err) => {
        console.error('Firestore teacher entry sync failed:', err);
      });
    }
  };

  const handleSaveRowModal = (
    rowId: string,
    deductions: number[],
    expectedTotal: number,
    customDeductions: CustomDeductionItem[]
  ) => {
    let updatedRow: PatsansthaRow | null = null;
    setDataState((prev) => ({
      ...prev,
      isModified: true,
      rows: prev.rows.map((r) => {
        if (r.id !== rowId) return r;
        updatedRow = { ...r, deductions, expectedTotal, customDeductions };
        return updatedRow;
      }),
    }));
    if (updatedRow) {
      void saveTeacherEntryToCloud(updatedRow).catch((err) => {
        console.error('Firestore teacher entry sync failed:', err);
      });
    }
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

    setDataState((prev) => {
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
    });
    void saveTeacherEntryToCloud(newRow).catch((err: unknown) => {
      console.error('Firestore new teacher sync failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Firebase मध्ये सेव्ह झाले नाही: ${msg}`, 'error');
    });
    showToast(`${payload.teacherName} यांची नोंद शीटमध्ये जोडली!`);
  };

  const handleDeleteTeacher = (row: PatsansthaRow) => {
    if (!window.confirm(`${row.teacherName} यांची नोंद कायमची delete करायची का?`)) {
      return;
    }
    setDataState((prev) => ({
      ...prev,
      isModified: true,
      rows: prev.rows.filter((r) => r.id !== row.id),
    }));
    void deleteTeacherEntryFromCloud(row.id).catch((err: unknown) => {
      console.error('Firestore teacher delete failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Firebase मधून delete झाले नाही: ${msg}`, 'error');
    });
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
        setDataState((prev) => ({
          ...prev,
          metadata: parsed.metadata,
          rows: parsed.rows,
          isModified: true,
        }));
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
      setDataState((prev) => ({
        ...prev,
        metadata: payload.metadata,
        rows: payload.rows,
        isModified: true,
      }));
    } else {
      setDataState((prev) => {
        const existingWithoutSubtotal = prev.rows.filter(
          (r) => r.kind !== 'subtotal'
        );
        return {
          ...prev,
          rows: [...existingWithoutSubtotal, ...payload.rows],
          isModified: true,
        };
      });
    }
    setSelectedKendra('ALL');
    setSearchQuery('');
    setStatusFilter('all');
    setActiveTab('sheet');
    showToast(`"${payload.metadata.sourceName}" मधून ${teacherCount} शिक्षकांचा डेटा यशस्वीरित्या अपलोड झाला!`);
  };

  const handleResetToDefault = () => {
    setDataState(createEmptyState(activeMonth));
    setSelectedKendra('ALL');
    setSearchQuery('');
    setStatusFilter('all');
    showToast('या महिन्याचा डेटा साफ केला आहे.');
  };

  const handleAddUser = (newUser: Omit<AppUser, 'id' | 'createdAt'>) => {
    const created: AppUser = {
      ...newUser,
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setUsers((prev) => [...prev, created]);
    showToast(`"${created.displayName}" खाते तयार केले!`);
  };

  const handleUpdateUserPassword = (userId: string, newPassword: string) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, password: newPassword } : u))
    );
    showToast('पासवर्ड यशस्वीरित्या बदलला!');
  };

  const handleSetUserActive = (userId: string, active: boolean) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, active } : u))
    );
    showToast(
      active
        ? 'युजर प्रवेश परवानगी True (सक्रिय) केली!'
        : 'युजर प्रवेश परवानगी False (बंद) केली!'
    );
  };

  const handleSetUserCanEditAll = (userId: string, canEditAll: boolean) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, canEditAll } : u))
    );
    showToast(
      canEditAll
        ? 'युजरला पूर्ण बदल अधिकार (True) दिले!'
        : 'युजरला फक्त रक्कम बदलण्याचा अधिकार (False) ठेवला!'
    );
  };

  const handleChangeUserRole = (userId: string, role: UserRole) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role } : u))
    );
    showToast('युजरचा प्रकार (Role) अद्ययावत केला!');
  };

  const handleDeleteUser = (userId: string) => {
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    showToast('युजर खाते हटवले!');
  };

  // Auto-logout if the currently logged-in user's access was revoked
  useEffect(() => {
    if (!session) return;
    const found = users.find((u) => u.id === session.userId);
    if (found && !found.active) {
      setSkipLoginSplash(true);
      setSession(null);
    }
  }, [users, session]);

  if (!session) {
  return (
      <LoginScreen
        users={users}
        skipSplash={skipLoginSplash}
        onLogin={(nextSession) => {
          setSession(nextSession);
          setActiveTab('sheet');
          showToast(`स्वागत आहे, ${nextSession.displayName}!`);
        }}
        onRegister={handleAddUser}
        onResetPassword={handleUpdateUserPassword}
      />
    );
  }

  const activeUserRecord = users.find((u) => u.id === session.userId);
  const effectiveRole = activeUserRecord?.role ?? session.role;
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
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-br from-slate-50 via-blue-50/25 to-slate-100/70 text-slate-900 flex flex-col">
      {/* Top Navbar / Hero Header */}
      <header className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 text-white shadow-xl border-b border-white/10 no-print">
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-blue-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative max-w-[1600px] mx-auto px-4 sm:px-6 py-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            {/* Title & Logo */}
            <div className="flex items-center gap-3.5">
              <div className="h-12 sm:h-14 md:h-16 aspect-[3/4] rounded-xl sm:rounded-2xl overflow-hidden shadow-lg shadow-amber-500/20 ring-2 ring-amber-400/50 shrink-0 bg-[#466373]">
                <img
                  src="/shahu-maharaj-logo.jpg"
                  alt="राजर्षी शाहू महाराज"
                  className="w-full h-full object-contain object-center"
                />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-brand text-xl sm:text-2xl font-extrabold tracking-tight leading-tight bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent">
                    शाहूवाडी पतसंस्था कपात
                  </h1>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border backdrop-blur-md ${
                  cloudStatus === 'synced'
                    ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
                    : cloudStatus === 'syncing'
                      ? 'bg-sky-500/15 text-sky-200 border-sky-400/30'
                      : cloudStatus === 'error'
                        ? 'bg-rose-500/15 text-rose-200 border-rose-400/30'
                        : 'bg-white/10 text-slate-300 border-white/15'
                }`}
                title={
                  cloudStatus === 'unconfigured'
                    ? '.env.local मध्ये Firebase keys टाका'
                    : 'Firebase Firestore Sync Status'
                }
              >
                {cloudStatus === 'synced' && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
                {cloudStatus === 'unconfigured' || cloudStatus === 'error' ? (
                  <CloudOff className="w-3.5 h-3.5" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
                {cloudStatus === 'synced'
                  ? 'Firebase जोडलेले'
                  : cloudStatus === 'syncing'
                    ? 'Sync होत आहे...'
                    : cloudStatus === 'error'
                      ? 'Firebase त्रुटी'
                      : 'Firebase Config बाकी'}
              </span>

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
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md shadow-cyan-600/20 border border-cyan-400/30 transition-all cursor-pointer"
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
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Excel डाउनलोड ({activeMonthName} {toMarathiDigits(activeYear)})
              </button>

              {canFullEdit && (dataState.isModified || dataState.rows.length > 0) && (
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="मूळ Excel डेटावर परत जा"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  रीसेट
                </button>
              )}

              {session.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setIsUserAccessOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="एकूण युजर्स पहा व परवानगी (Access) व्यवस्थापित करा"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>युजर्स ({users.length})</span>
                  {users.some((u) => !u.active) && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white tabular-nums">
                      {users.filter((u) => !u.active).length} बंद
                    </span>
                  )}
                </button>
              )}

              <span
                title={session.email ? `${session.displayName} (${session.email})` : session.displayName}
                className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border max-w-full truncate ${
                  session.role === 'admin'
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                    : 'bg-cyan-500/20 text-cyan-200 border-cyan-400/30'
                }`}
              >
                {session.role === 'admin' ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
                {session.role === 'admin' ? 'Admin' : 'User'}: {session.email || session.username}
              </span>

              <button
                type="button"
                onClick={() => {
                  if (auth) {
                    void signOut(auth).catch(() => {});
                  }
                  setSkipLoginSplash(true);
                  setSession(null);
                  setActiveTab('sheet');
                }}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-500/25 text-slate-200 hover:text-white border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap w-full xl:w-auto p-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-sm gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('sheet');
                setSocietyMenuOpen(false);
              }}
              className={`w-full lg:w-auto justify-center px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sheet'
                  ? 'bg-gradient-to-r from-slate-900 to-blue-900 text-white shadow-md shadow-slate-900/15'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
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
              className={`w-full lg:w-auto justify-center px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'kendras'
                  ? 'bg-gradient-to-r from-slate-900 to-blue-900 text-white shadow-md shadow-slate-900/15'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              केंद्रनिहाय सारांश ({kendraCountMr})
            </button>
            <div className="relative w-full lg:w-auto" ref={societyMenuRef}>
              <div
                className={`flex w-full lg:w-auto items-center rounded-xl transition-all ${
                  activeTab === 'societies' || activeTab === 'other_deductions'
                    ? 'bg-gradient-to-r from-slate-900 to-blue-900 text-white shadow-md shadow-slate-900/15'
                    : 'text-slate-600 hover:bg-slate-100/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('societies');
                    setSocietyMenuOpen(false);
                  }}
                  className={`flex-1 lg:flex-initial justify-center pl-3 sm:pl-3.5 pr-2 sm:pr-2.5 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer rounded-l-xl whitespace-nowrap ${
                    activeTab === 'societies' || activeTab === 'other_deductions'
                      ? 'text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Landmark className="w-4 h-4 shrink-0" />
                  <span>
                    {activeTab === 'other_deductions'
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
                    activeTab === 'societies' || activeTab === 'other_deductions'
                      ? 'border-white/20 text-white hover:bg-white/10'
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
                  className="absolute left-0 sm:left-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-slate-200 shadow-2xl shadow-slate-900/20 p-1.5 z-50 animate-fade-slide-up"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveTab('societies');
                      setSocietyMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      activeTab === 'societies'
                        ? 'bg-blue-50 text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-1.5 rounded-lg ${
                          activeTab === 'societies'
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
                    {activeTab === 'societies' && (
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
                      activeTab === 'other_deductions'
                        ? 'bg-blue-50 text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-1.5 rounded-lg ${
                          activeTab === 'other_deductions'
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
                    {activeTab === 'other_deductions' && (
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
              className={`w-full lg:w-auto justify-center px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'months'
                  ? 'bg-gradient-to-r from-slate-900 to-blue-900 text-white shadow-md shadow-slate-900/15'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              १२ महिने खर्च
            </button>
          </div>

          {/* Attractive & Easy Year + Month Switcher */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto self-start lg:self-auto bg-white/95 backdrop-blur-xs border border-slate-200/90 rounded-2xl p-1.5 shadow-sm">
            {/* Year Quick Stepper + Select */}
            <div className="flex items-center gap-0.5 rounded-xl bg-gradient-to-r from-slate-900 via-slate-800 to-blue-950 text-white px-1 py-1 shadow-xs">
              <button
                type="button"
                disabled={YEARS.indexOf(activeYear as (typeof YEARS)[number]) <= 0}
                onClick={() => {
                  const idx = YEARS.indexOf(activeYear as (typeof YEARS)[number]);
                  if (idx > 0) handleChangeYear(YEARS[idx - 1]);
                }}
                title="मागील वर्ष"
                className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <select
                id="active-year-select"
                aria-label="वर्ष निवडा"
                value={activeYear}
                onChange={(e) => handleChangeYear(Number(e.target.value))}
                className="bg-transparent text-white text-xs sm:text-sm font-extrabold px-1.5 py-0.5 focus:outline-none cursor-pointer"
              >
                {YEARS.map((yr) => (
                  <option key={yr} value={yr} className="text-slate-900 bg-white font-bold">
                    {toMarathiDigits(yr)} ({yr})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={
                  YEARS.indexOf(activeYear as (typeof YEARS)[number]) >=
                  YEARS.length - 1
                }
                onClick={() => {
                  const idx = YEARS.indexOf(activeYear as (typeof YEARS)[number]);
                  if (idx >= 0 && idx < YEARS.length - 1) {
                    handleChangeYear(YEARS[idx + 1]);
                  }
                }}
                title="पुढील वर्ष"
                className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Month Select */}
            <div className="flex-1 sm:flex-none flex items-center gap-1.5 rounded-xl bg-blue-50/80 border border-blue-200/70 px-2.5 py-1.5">
              <CalendarDays className="w-4 h-4 text-blue-600 shrink-0" />
              <select
                id="active-month-select"
                aria-label="महिना निवडा"
                value={activeMonth}
                onChange={(e) => {
                  const nextMonth = e.target.value as MonthId;
                  setActiveMonth(nextMonth);
                  setSelectedKendra('ALL');
                  setSearchQuery('');
                  const label = MONTHS.find((m) => m.id === nextMonth)?.nameMr ?? nextMonth;
                  showToast(`${label} ${toMarathiDigits(activeYear)} महिना निवडला!`);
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
          </div>
        </div>

        {/* Active View */}
        {activeTab === 'sheet' && stats.totalTeachers === 0 && (
          <div className="animate-fade-slide-up relative overflow-hidden bg-white rounded-3xl border border-slate-200/90 shadow-lg shadow-slate-200/50 p-8 sm:p-12 text-center max-w-2xl mx-auto">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-lg shadow-blue-600/25 ring-4 ring-blue-50">
              <UserPlus className="w-8 h-8" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold text-slate-900 tracking-tight">
              नवीन पतसंस्था कपात नोंद सुरू करा
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              सध्या शीट रिकामी आहे. तुम्ही थेट नवीन शिक्षक जोडू शकता किंवा तुमची Excel / CSV फाइल अपलोड करू शकता.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-600">
              <span className="px-3 py-1 rounded-full bg-slate-50 border border-slate-200">
                १. नवीन शिक्षक जोडा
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
                <>
                  <button
                    type="button"
                    onClick={() => setIsAddingNew(true)}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    नवीन शिक्षक जोडा
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-6 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-blue-600" />
                    Excel / CSV अपलोड करा
                  </button>
                </>
              ) : (
                <p className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                  या महिन्यात नवीन शीट किंवा शिक्षक जोडण्यासाठी अ‍ॅडमिनची परवानगी आवश्यक आहे.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'sheet' && stats.totalTeachers > 0 && (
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

        {activeTab === 'kendras' && (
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

        {activeTab === 'societies' && (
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

        {activeTab === 'months' && (
          <MonthlySummaryView
            year={activeYear}
            years={YEARS}
            onChangeYear={handleChangeYear}
            activeMonth={activeMonth}
            monthsData={monthsData}
            onSelectMonth={(monthId) => {
              setActiveMonth(monthId);
              setSelectedKendra('ALL');
              setSearchQuery('');
              setActiveTab('sheet');
              const label = MONTHS.find((m) => m.id === monthId)?.nameMr ?? monthId;
              showToast(`${label} महिन्याची शीट उघडली!`);
            }}
            onNotify={(msg) => showToast(msg)}
          />
        )}

        {activeTab === 'other_deductions' && (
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

      {/* Add New Teacher Modal */}
      {isAddingNew && (
        <TeacherEditModal
          row={null}
          isNew
          societyNames={societyNames}
          extraSocieties={extraSocieties}
          hiddenSocieties={hiddenSocieties}
          kendras={stats.kendras}
          monthLabel={activeMonthYearLabel}
          onClose={() => setIsAddingNew(false)}
          onSaveExisting={handleSaveRowModal}
          onAddNew={handleAddNewTeacher}
          onDelete={handleDeleteTeacher}
        />
      )}

      {/* Admin User Access Control Modal */}
      {isUserAccessOpen && session.role === 'admin' && (
        <UserAccessModal
          session={session}
          users={users}
          onClose={() => setIsUserAccessOpen(false)}
          onAddUser={handleAddUser}
          onSetActive={handleSetUserActive}
          onSetCanEditAll={handleSetUserCanEditAll}
          onChangeRole={handleChangeUserRole}
          onUpdatePassword={handleUpdateUserPassword}
          onDeleteUser={handleDeleteUser}
          onNotify={(msg, type) => showToast(msg, type)}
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
