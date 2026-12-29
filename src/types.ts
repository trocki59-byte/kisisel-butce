export type ThemeMode = 'light' | 'dark';
export type CurrencyCode = 'TRY' | 'USD' | 'EUR';
export type ProductType = 'account' | 'loan' | 'credit_card' | 'kmh';
export type AccountSubType = 'vadesiz' | 'vadeli' | 'altin' | 'doviz';
export type LoanSubType = 'ihtiyac' | 'konut' | 'tasit' | 'diger';
export type TransactionKind = 'income' | 'expense' | 'debt_payment' | 'transfer';

export interface UserSettings {
  ownerId: string;
  theme: ThemeMode;
  currency: CurrencyCode;
  monthlyIncomeTarget?: number;
  displayName?: string;
  notificationsEnabled?: boolean;
  defaultRemindDaysBefore?: number;
  updatedAt: string;
}

export interface RecurringPayment {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  amount: number;
  currency: CurrencyCode;
  dueDay: number; // 1-31
  remindDaysBefore: number; // 0-7 (default 1)
  productId?: string;
  bankId?: string;
  isActive: boolean;
  lastPaidMonth?: string; // YYYY-MM
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export const RECURRING_PAYMENT_CATEGORIES = [
  'Kira',
  'Aidat',
  'Elektrik Faturası',
  'Su Faturası',
  'Doğalgaz Faturası',
  'İnternet & Telefon',
  'Sigorta & Kasko',
  'Abonelik',
  'Eğitim / Okul',
  'Diğer Sabit Ödeme',
] as const;

export interface Bank {
  id: string;
  ownerId: string;
  name: string;
  shortCode: string;
  brandColor: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialProduct {
  id: string;
  ownerId: string;
  bankId: string;
  type: ProductType;
  name: string;
  currency: CurrencyCode;
  /** Positive balance for account; remaining/current debt for loan, credit_card, kmh */
  balance: number;
  limit?: number;
  accountSubType?: AccountSubType;
  iban?: string;
  statementDay?: number;
  dueDay?: number;
  lastFourDigits?: string;
  principalAmount?: number;
  monthlyInstallment?: number;
  totalInstallments?: number;
  paidInstallments?: number;
  interestRate?: number;
  loanSubType?: LoanSubType;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  ownerId: string;
  kind: TransactionKind;
  amount: number;
  category: string;
  title: string;
  date: string; // YYYY-MM-DD
  productId?: string;
  targetProductId?: string;
  bankId?: string;
  notes?: string;
  createdAt: string;
}

export interface BudgetLimit {
  id: string;
  ownerId: string;
  category: string;
  monthlyLimit: number;
  month: string; // YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export interface BankPreset {
  name: string;
  shortCode: string;
  brandColor: string;
}

export const TURKISH_BANK_PRESETS: BankPreset[] = [
  { name: 'Ziraat Bankası', shortCode: 'ZRT', brandColor: '#D91A21' },
  { name: 'Garanti BBVA', shortCode: 'GRN', brandColor: '#00854A' },
  { name: 'Türkiye İş Bankası', shortCode: 'ISB', brandColor: '#0A3D8F' },
  { name: 'Yapı Kredi', shortCode: 'YKB', brandColor: '#004990' },
  { name: 'Akbank', shortCode: 'AKB', brandColor: '#E11B22' },
  { name: 'QNB Bank', shortCode: 'QNB', brandColor: '#6D1D46' },
  { name: 'Enpara.com', shortCode: 'ENP', brandColor: '#00A3E0' },
  { name: 'VakıfBank', shortCode: 'VKF', brandColor: '#E5A100' },
  { name: 'Halkbank', shortCode: 'HLK', brandColor: '#0068B5' },
  { name: 'DenizBank', shortCode: 'DNZ', brandColor: '#005DAA' },
  { name: 'TEB', shortCode: 'TEB', brandColor: '#00915A' },
  { name: 'Kuveyt Türk', shortCode: 'KVT', brandColor: '#006B54' },
];

export const EXPENSE_CATEGORIES = [
  'Market',
  'Kira & Aidat',
  'Faturalar',
  'Yeme & İçme',
  'Ulaşım & Akaryakıt',
  'Sağlık',
  'Giyim & Alışveriş',
  'Eğitim',
  'Eğlence & Abonelik',
  'Ev & Bakım',
  'Diğer',
] as const;

export const INCOME_CATEGORIES = [
  'Maaş',
  'Ek Gelir',
  'Serbest Çalışma',
  'Kira Geliri',
  'Yatırım & Faiz',
  'İade & Bonus',
  'Diğer Gelir',
] as const;

export const DEBT_PAYMENT_CATEGORIES = [
  'Kredi Kartı Ödemesi',
  'Kredi Taksit Ödemesi',
  'KMH Ödemesi',
] as const;

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  account: 'Hesap',
  loan: 'Kredi',
  credit_card: 'Kredi Kartı',
  kmh: 'KMH (Ek Hesap)',
};

export const ACCOUNT_SUBTYPE_LABELS: Record<AccountSubType, string> = {
  vadesiz: 'Vadesiz',
  vadeli: 'Vadeli',
  altin: 'Altın',
  doviz: 'Döviz',
};

export const LOAN_SUBTYPE_LABELS: Record<LoanSubType, string> = {
  ihtiyac: 'İhtiyaç Kredisi',
  konut: 'Konut Kredisi',
  tasit: 'Taşıt Kredisi',
  diger: 'Diğer Kredi',
};

export const CATEGORY_COLORS: Record<string, string> = {
  Market: '#0D9488',
  'Kira & Aidat': '#2563EB',
  Faturalar: '#D97706',
  'Yeme & İçme': '#EA580C',
  'Ulaşım & Akaryakıt': '#0284C7',
  Sağlık: '#E11D48',
  'Giyim & Alışveriş': '#4F46E5',
  Eğitim: '#059669',
  'Eğlence & Abonelik': '#CA8A04',
  'Ev & Bakım': '#475569',
  Diğer: '#64748B',
};
