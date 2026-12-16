const inrFormatter = new Intl.NumberFormat('en-IN');

const MARATHI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toMarathiDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => MARATHI_DIGITS[Number(d)] ?? d);
}

export function formatINR(amount: number): string {
  return `₹${inrFormatter.format(Math.round(amount))}`;
}

export function formatNumberIN(amount: number): string {
  return inrFormatter.format(Math.round(amount));
}

const MARATHI_0_TO_99 = [
  'शून्य', 'एक', 'दोन', 'तीन', 'चार', 'पाच', 'सहा', 'सात', 'आठ', 'नऊ',
  'दहा', 'अकरा', 'बारा', 'तेरा', 'चौदा', 'पंधरा', 'सोळा', 'सतरा', 'अठरा', 'एकोणीस',
  'वीस', 'एकवीस', 'बावीस', 'तेवीस', 'चोवीस', 'पंचवीस', 'सव्वीस', 'सत्तावीस', 'अठ्ठावीस', 'एकोणतीस',
  'तीस', 'एकतीस', 'बत्तीस', 'तेहतीस', 'चौतीस', 'पस्तीस', 'छत्तीस', 'सदतीस', 'अडतीस', 'एकोणचाळीस',
  'चाळीस', 'एक्केचाळीस', 'बेचाळीस', 'त्रेचाळीस', 'चव्वेचाळीस', 'पंचेचाळीस', 'सेहेचाळीस', 'सत्तेचाळीस', 'अठ्ठेचाळीस', 'एकोणपन्नास',
  'पन्नास', 'एक्कावन्न', 'बावन्न', 'त्रेपन्न', 'चोपन्न', 'पंचावन्न', 'छप्पन्न', 'सत्तावन्न', 'अठ्ठावन्न', 'एकोणसाठ',
  'साठ', 'एकसष्ठ', 'बासष्ठ', 'त्रेसष्ठ', 'चौसष्ठ', 'पासष्ठ', 'सहासष्ठ', 'सदुसष्ठ', 'अडुसष्ठ', 'एकोणसत्तर',
  'सत्तर', 'एकाहत्तर', 'बाहत्तर', 'त्र्याहत्तर', 'चौऱ्याहत्तर', 'पंच्याहत्तर', 'शहात्तर', 'सत्त्याहत्तर', 'अठ्ठ्याहत्तर', 'एकोणऐंशी',
  'ऐंशी', 'एक्याऐंशी', 'ब्याऐंशी', 'त्र्याऐंशी', 'चौऱ्याऐंशी', 'पंच्याऐंशी', 'शहाऐंशी', 'सत्त्याऐंशी', 'अठ्ठ्याऐंशी', 'एकोणनव्वद',
  'नव्वद', 'एक्याण्णव', 'ब्याण्णव', 'त्र्याण्णव', 'चौऱ्याण्णव', 'पंच्याण्णव', 'शहाण्णव', 'सत्त्याण्णव', 'अठ्ठ्याण्णव', 'नव्याण्णव',
];

const MARATHI_HUNDREDS = [
  '',
  'एकशे',
  'दोनशे',
  'तीनशे',
  'चारशे',
  'पाचशे',
  'सहाशे',
  'सातशे',
  'आठशे',
  'नऊशे',
];

function threeDigitsToMarathi(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h === 0) return rem > 0 ? MARATHI_0_TO_99[rem] : '';
  if (rem === 0) return h === 1 ? 'शंभर' : MARATHI_HUNDREDS[h];
  return `${MARATHI_HUNDREDS[h]} ${MARATHI_0_TO_99[rem]}`;
}

/**
 * Converts an integer rupee amount into formal Marathi words (Indian numbering system).
 */
export function formatMarathiAmountInWords(amount: number): string {
  const num = Math.max(0, Math.round(amount));
  if (num === 0) return 'शून्य रुपये फक्त';

  const parts: string[] = [];
  const crores = Math.floor(num / 10000000);
  const lakhs = Math.floor((num % 10000000) / 100000);
  const thousands = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;

  if (crores > 0) {
    parts.push(
      `${crores >= 100 ? formatMarathiAmountInWords(crores).replace(/ रुपये फक्त$/, '') : MARATHI_0_TO_99[crores]} कोटी`
    );
  }
  if (lakhs > 0) {
    parts.push(`${MARATHI_0_TO_99[lakhs]} लाख`);
  }
  if (thousands > 0) {
    parts.push(`${MARATHI_0_TO_99[thousands]} हजार`);
  }
  if (rest > 0) {
    parts.push(threeDigitsToMarathi(rest));
  }

  return `${parts.join(' ')} रुपये फक्त`;
}

const KENDRA_ALIASES: Record<string, string> = {
  'SHITTUR MALKAPUR': 'SHITTUR MALKPUR',
  'SHIRALE MALKPUR': 'SHIRALE MALKAPUR',
  'SHITTUR WAROON': 'SHITTUR WARUN',
  'SHITTUR VARUN': 'SHITTUR WARUN',
  BAMBAWADE: 'BAMBAVADE',
  BAMBAVDE: 'BAMBAVADE',
  BAMBAWDE: 'BAMBAVADE',
  'SHIVRE MANGAON': 'SHIVARE MANGAON',
  'PARLE NINAI': 'PARALE NINAI',
  'YELWAN JUGAI': 'YELVAN JUGAI',
  WIRALE: 'VIRALE',
  VARUL: 'WARUL',
  PISHAWI: 'PISHAVI',
  KADVE: 'KADAVE',
  MANJARI: 'MANJARE',
  ANASKURA: 'ANUSKURA',
  KARANJPHEN: 'KARANJFEN',
  PANUNDHRE: 'PANUNDRE',
  SONURALE: 'SONURLE',
  BHEDASGAO: 'BHEDASGAON',
  // Marathi (Devanagari) aliases for the 23 default Kendras
  'शिवारे माणगाव': 'SHIVARE MANGAON',
  'शिवरे माणगाव': 'SHIVARE MANGAON',
  'बांबवडे': 'BAMBAVADE',
  'शित्तूर मलकापूर': 'SHITTUR MALKPUR',
  'शित्तूर मलकपूर': 'SHITTUR MALKPUR',
  'सरूड': 'SARUD',
  'सरुड': 'SARUD',
  'शित्तूर वारुण': 'SHITTUR WARUN',
  'शित्तूर वारूण': 'SHITTUR WARUN',
  'परळे निनाई': 'PARALE NINAI',
  'परले निनाई': 'PARALE NINAI',
  'सोनुरले': 'SONURLE',
  'सोनूर्ले': 'SONURLE',
  'करंजफेण': 'KARANJFEN',
  'शाहूवाडी': 'SHAHUWADI',
  'मान': 'MAAN',
  'माण': 'MAAN',
  'पानंद्रे': 'PANUNDRE',
  'पानुंद्रे': 'PANUNDRE',
  'विरळे': 'VIRALE',
  'विरले': 'VIRALE',
  'येळवण जुगाई': 'YELVAN JUGAI',
  'येलवण जुगाई': 'YELVAN JUGAI',
  'वारूळ': 'WARUL',
  'वारुळ': 'WARUL',
  'पिशवी': 'PISHAVI',
  'उदगिरी': 'UDGIRI',
  'भेडसगाव': 'BHEDASGAON',
  'मलकापूर': 'MALKAPUR',
  'अनुस्कुरा': 'ANUSKURA',
  'आंबा': 'AMBA',
  'मांजरे': 'MANJARE',
  'कडवे': 'KADAVE',
  'शिराळे मलकापूर': 'SHIRALE MALKAPUR',
  'शिराले मलकापूर': 'SHIRALE MALKAPUR',
};

/**
 * Cleans a Kendra display name by stripping prefixes/suffixes and collapsing
 * accidentally doubled names (e.g. "BAMBAVADE BAMBAVADE" -> "BAMBAVADE").
 */
export function cleanKendraName(name: string): string {
  let cleaned = name
    .trim()
    .replace(/^(?:[\d०-९]+\s*[.)\-–—:]\s*)+/u, '')
    .replace(/^(?:केंद्र|KENDRA)\s*[:\-–—.]?\s*/i, '')
    .replace(/\s*[-–—]?\s*(?:एकूण|TOTAL)$/i, '')
    .replace(/\s*[-–—]?\s*(?:केंद्र|KENDRA)$/i, '')
    .replace(/\s*\(\s*[\d०-९]+\s*\)$/u, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip redundant parenthesized repeat like "BAMBAVADE (BAMBAVADE)" or "BAMBAVADE (बांबवडे)"
  const parenMatch = cleaned.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (parenMatch) {
    const p1 = parenMatch[1].trim().toUpperCase();
    const p2 = parenMatch[2].trim().toUpperCase();
    const k1 = KENDRA_ALIASES[p1] ?? p1;
    const k2 = KENDRA_ALIASES[p2] ?? p2;
    if (k1 === k2) {
      cleaned = parenMatch[1].trim();
    }
  }

  // Deduplicate segments separated by punctuation (e.g. "A - A" or "बांबवडे - BAMBAVADE")
  const sepParts = cleaned.split(/\s*[-–—/|,]\s*/).filter(Boolean);
  if (sepParts.length > 1) {
    const seenSegs = new Set<string>();
    const uniqueSegs: string[] = [];
    for (const part of sepParts) {
      const upper = part.trim().toUpperCase();
      const canonical = KENDRA_ALIASES[upper] ?? upper;
      if (!seenSegs.has(canonical)) {
        seenSegs.add(canonical);
        uniqueSegs.push(part.trim());
      }
    }
    cleaned = uniqueSegs.join(' - ');
  }

  // Collapse consecutive duplicate words (e.g. "BAMBAVADE BAMBAVADE", "SHIVARE SHIVARE MANGAON")
  const rawWords = cleaned.split(' ').filter(Boolean);
  const dedupedWords: string[] = [];
  for (const w of rawWords) {
    const prev = dedupedWords[dedupedWords.length - 1];
    if (!prev || prev.toUpperCase() !== w.toUpperCase()) {
      dedupedWords.push(w);
    }
  }
  cleaned = dedupedWords.join(' ');

  // Collapse identical repeated multi-word halves (e.g. "SHIVARE MANGAON SHIVARE MANGAON")
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length >= 2 && words.length % 2 === 0) {
    const half = words.length / 2;
    const firstHalf = words.slice(0, half).join(' ').toUpperCase();
    const secondHalf = words.slice(half).join(' ').toUpperCase();
    if (firstHalf === secondHalf) {
      cleaned = words.slice(0, half).join(' ');
    }
  }

  return cleaned;
}

/**
 * Returns a canonical uppercase key for a Kendra name so spelling/spacing
 * variants never create duplicate rows in summaries or PDFs.
 */
export function normalizeKendraKey(name: string): string {
  const cleaned = cleanKendraName(name)
    .toUpperCase()
    .replace(/[-–—_.,/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    !cleaned ||
    cleaned === 'ALL' ||
    cleaned === 'सर्व केंद्रे' ||
    cleaned === 'SUB TOTAL' ||
    cleaned === 'GRAND TOTAL'
  ) {
    return '';
  }

  return KENDRA_ALIASES[cleaned] ?? cleaned;
}
