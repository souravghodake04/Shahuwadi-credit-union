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
