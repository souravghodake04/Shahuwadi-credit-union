export interface SocietyDef {
  id: string;
  index: number;
  name: string;
  shortName: string;
  color: string;
}

export const SOCIETIES: SocietyDef[] = [
  {
    id: 'zp_karmachari',
    index: 0,
    name: 'जिल्हा परिषद कर्मचारी सोसा',
    shortName: 'जि. प. कर्मचारी सोसा',
    color: '#2563eb',
  },
  {
    id: 'yashwant_sarud',
    index: 1,
    name: 'यशवंत पत संस्था सरूड',
    shortName: 'यशवंत सरूड',
    color: '#7c3aed',
  },
  {
    id: 'radhakrishna_bambavade',
    index: 2,
    name: 'राधाकृष्ण पत संस्था बांबवडे',
    shortName: 'राधाकृष्ण बांबवडे',
    color: '#db2777',
  },
  {
    id: 'dinkar_patil_bambavade',
    index: 3,
    name: 'दिनकर पाटील पत संस्था बांबवडे',
    shortName: 'दिनकर पाटील बांबवडे',
    color: '#ea580c',
  },
  {
    id: 'shivaji_rode_gruh',
    index: 4,
    name: 'शिवाजी रोडे पाटील गृह तारण',
    shortName: 'शिवाजी रोडे गृह तारण',
    color: '#059669',
  },
  {
    id: 'rajarshi_shahu_malkapur',
    index: 5,
    name: 'राजश्री शाहू पत संस्था मलकापूर',
    shortName: 'राजश्री शाहू मलकापूर',
    color: '#0891b2',
  },
  {
    id: 'mohite_guruji_gruh',
    index: 6,
    name: 'मोहिते गुरूजी गृह तारण पत संस्था',
    shortName: 'मोहिते गुरूजी गृह तारण',
    color: '#4f46e5',
  },
  {
    id: 'sanjay_sinh_bambavade',
    index: 7,
    name: 'संजय सिंह पत संस्था बांबवडे',
    shortName: 'संजय सिंह बांबवडे',
    color: '#b45309',
  },
  {
    id: 'sahyadri_gruh_bambavade',
    index: 8,
    name: 'सहयाद्री गृह तारण पत संस्था बांबवडे',
    shortName: 'सहयाद्री गृह तारण',
    color: '#0d9488',
  },
];

export type RowKind = 'kendra_header' | 'teacher' | 'kendra_break' | 'total' | 'subtotal';

export interface CustomDeductionItem {
  id: string;
  name: string;
  amount: number;
}

export interface PatsansthaRow {
  id: string;
  rowNumber: number;
  kind: RowKind;
  serialNo: string;
  schoolOrKendra: string;
  teacherName: string;
  /** The Kendra (center) this teacher belongs to (e.g. SHIVARE MANGAON, BAMBAVADE, etc.) */
  kendra: string;
  /** 9 society deduction amounts (editable for teacher rows) */
  deductions: number[];
  /** Additional custom societies beyond the 9 fixed ones */
  customDeductions?: CustomDeductionItem[];
  /** Expected deduction from column 15 (संस्था कपात जून 2025 खालील प्रमाणे आहे) */
  expectedTotal: number;
  /** Original raw boolean text from Excel for reference */
  rawMatchFlag?: string;
}

export interface SheetMetadata {
  title: string;
  expectedColumnTitle: string;
  sourceName: string;
}

export interface OtherDeductionRow {
  id: string;
  serialNo: string;
  schoolName: string;
  teacherName: string;
  deductions: number[];
  customDeductions?: CustomDeductionItem[];
  expectedTotal: number;
}

export type MonthId =
  | 'jan'
  | 'feb'
  | 'mar'
  | 'apr'
  | 'may'
  | 'jun'
  | 'jul'
  | 'aug'
  | 'sep'
  | 'oct'
  | 'nov'
  | 'dec';

export interface MonthDef {
  id: MonthId;
  number: number;
  nameMr: string;
  nameEn: string;
}

export const MONTHS: MonthDef[] = [
  { id: 'jan', number: 1, nameMr: 'जानेवारी', nameEn: 'January' },
  { id: 'feb', number: 2, nameMr: 'फेब्रुवारी', nameEn: 'February' },
  { id: 'mar', number: 3, nameMr: 'मार्च', nameEn: 'March' },
  { id: 'apr', number: 4, nameMr: 'एप्रिल', nameEn: 'April' },
  { id: 'may', number: 5, nameMr: 'मे', nameEn: 'May' },
  { id: 'jun', number: 6, nameMr: 'जून', nameEn: 'June' },
  { id: 'jul', number: 7, nameMr: 'जुलै', nameEn: 'July' },
  { id: 'aug', number: 8, nameMr: 'ऑगस्ट', nameEn: 'August' },
  { id: 'sep', number: 9, nameMr: 'सप्टेंबर', nameEn: 'September' },
  { id: 'oct', number: 10, nameMr: 'ऑक्टोबर', nameEn: 'October' },
  { id: 'nov', number: 11, nameMr: 'नोव्हेंबर', nameEn: 'November' },
  { id: 'dec', number: 12, nameMr: 'डिसेंबर', nameEn: 'December' },
];
