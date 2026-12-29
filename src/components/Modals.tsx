import React, { useEffect, useState } from 'react';
import { Smartphone, Monitor, X, Download } from 'lucide-react';
import {
  ACCOUNT_SUBTYPE_LABELS,
  DEBT_PAYMENT_CATEGORIES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LOAN_SUBTYPE_LABELS,
  PRODUCT_TYPE_LABELS,
  RECURRING_PAYMENT_CATEGORIES,
  TURKISH_BANK_PRESETS,
  type AccountSubType,
  type Bank,
  type BudgetLimit,
  type CurrencyCode,
  type FinancialProduct,
  type LoanSubType,
  type ProductType,
  type RecurringPayment,
  type TransactionKind,
} from '../types';
import { getTodayISO } from '../utils/format';

/* ======================== BANK MODAL ======================== */
export interface BankFormValues {
  name: string;
  shortCode: string;
  brandColor: string;
  notes: string;
}

interface BankModalProps {
  open: boolean;
  initial?: Bank | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: BankFormValues) => Promise<void>;
}

export const BankModal: React.FC<BankModalProps> = ({
  open,
  initial,
  saving,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [brandColor, setBrandColor] = useState('#0F766E');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(initial?.name || '');
    setShortCode(initial?.shortCode || '');
    setBrandColor(initial?.brandColor || '#0F766E');
    setNotes(initial?.notes || '');
    setError('');
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanCode = (shortCode.trim() || cleanName.slice(0, 3)).toUpperCase().slice(0, 10);
    if (!cleanName) {
      setError('Lütfen banka adını girin.');
      return;
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(brandColor)) {
      setError('Geçerli bir renk kodu seçin.');
      return;
    }
    setError('');
    await onSubmit({
      name: cleanName.slice(0, 80),
      shortCode: cleanCode,
      brandColor,
      notes: notes.trim().slice(0, 300),
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="bank-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="bank-modal-title" className="modal-title">
            {initial ? 'Bankayı Düzenle' : 'Yeni Banka Ekle'}
          </h2>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {!initial && (
              <div className="field">
                <label>Hızlı Banka Seçimi</label>
                <div className="preset-chips">
                  {TURKISH_BANK_PRESETS.map((preset) => (
                    <button
                      key={preset.shortCode}
                      type="button"
                      className="preset-chip"
                      onClick={() => {
                        setName(preset.name);
                        setShortCode(preset.shortCode);
                        setBrandColor(preset.brandColor);
                      }}
                    >
                      <span
                        className="preset-dot"
                        style={{ backgroundColor: preset.brandColor }}
                      />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="form-grid">
              <div className="field full">
                <label htmlFor="bank-name-input">Banka Adı</label>
                <input
                  id="bank-name-input"
                  className="input"
                  type="text"
                  maxLength={80}
                  placeholder="Örn: Garanti BBVA"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="bank-code-input">Kısa Kod</label>
                <input
                  id="bank-code-input"
                  className="input"
                  type="text"
                  maxLength={10}
                  placeholder="Örn: GRN"
                  value={shortCode}
                  onChange={(e) => setShortCode(e.target.value.toUpperCase())}
                />
              </div>

              <div className="field">
                <label htmlFor="bank-color-input">Banka Rengi</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    id="bank-color-input"
                    type="color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    style={{
                      width: 44,
                      height: 38,
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 8,
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                  <span className="mono" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {brandColor.toUpperCase()}
                  </span>
                </div>
              </div>

              <div className="field full">
                <label htmlFor="bank-notes-input">Not (İsteğe bağlı)</label>
                <textarea
                  id="bank-notes-input"
                  className="textarea"
                  maxLength={300}
                  placeholder="Maaş hesabı, şube bilgisi veya hatırlatma..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>{error}</div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Kaydediliyor...' : initial ? 'Değişiklikleri Kaydet' : 'Banka Ekle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ======================== FINANCIAL PRODUCT MODAL ======================== */
export interface ProductFormValues {
  bankId: string;
  type: ProductType;
  name: string;
  currency: CurrencyCode;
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
}

interface ProductModalProps {
  open: boolean;
  banks: Bank[];
  defaultBankId?: string;
  defaultType?: ProductType;
  initial?: FinancialProduct | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: ProductFormValues) => Promise<void>;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  open,
  banks,
  defaultBankId,
  defaultType = 'account',
  initial,
  saving,
  onClose,
  onSubmit,
}) => {
  const [bankId, setBankId] = useState('');
  const [type, setType] = useState<ProductType>('account');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [balance, setBalance] = useState('0');
  const [limit, setLimit] = useState('');
  const [accountSubType, setAccountSubType] = useState<AccountSubType>('vadesiz');
  const [iban, setIban] = useState('');
  const [statementDay, setStatementDay] = useState('20');
  const [dueDay, setDueDay] = useState('1');
  const [lastFourDigits, setLastFourDigits] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [totalInstallments, setTotalInstallments] = useState('12');
  const [paidInstallments, setPaidInstallments] = useState('0');
  const [interestRate, setInterestRate] = useState('');
  const [loanSubType, setLoanSubType] = useState<LoanSubType>('ihtiyac');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setBankId(initial?.bankId || defaultBankId || banks[0]?.id || '');
    setType(initial?.type || defaultType);
    setName(initial?.name || '');
    setCurrency(initial?.currency || 'TRY');
    setBalance(initial ? String(initial.balance) : '0');
    setLimit(initial?.limit !== undefined ? String(initial.limit) : '');
    setAccountSubType(initial?.accountSubType || 'vadesiz');
    setIban(initial?.iban || '');
    setStatementDay(initial?.statementDay !== undefined ? String(initial.statementDay) : '20');
    setDueDay(initial?.dueDay !== undefined ? String(initial.dueDay) : '15');
    setLastFourDigits(initial?.lastFourDigits || '');
    setPrincipalAmount(
      initial?.principalAmount !== undefined ? String(initial.principalAmount) : ''
    );
    setMonthlyInstallment(
      initial?.monthlyInstallment !== undefined ? String(initial.monthlyInstallment) : ''
    );
    setTotalInstallments(
      initial?.totalInstallments !== undefined ? String(initial.totalInstallments) : '12'
    );
    setPaidInstallments(
      initial?.paidInstallments !== undefined ? String(initial.paidInstallments) : '0'
    );
    setInterestRate(initial?.interestRate !== undefined ? String(initial.interestRate) : '');
    setLoanSubType(initial?.loanSubType || 'ihtiyac');
    setNotes(initial?.notes || '');
    setError('');
  }, [open, initial, defaultBankId, defaultType, banks]);

  if (!open) return null;

  const parseNum = (v: string): number => {
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankId) {
      setError('Önce bir banka seçmelisiniz.');
      return;
    }
    if (!name.trim()) {
      setError('Lütfen ürün / hesap adını girin.');
      return;
    }

    const numericBalance = Math.max(0, parseNum(balance));
    const payload: ProductFormValues = {
      bankId,
      type,
      name: name.trim().slice(0, 100),
      currency,
      balance: numericBalance,
      notes: notes.trim().slice(0, 300) || undefined,
    };

    if (type === 'account') {
      payload.accountSubType = accountSubType;
      if (iban.trim()) payload.iban = iban.trim().toUpperCase().slice(0, 34);
    } else if (type === 'credit_card') {
      payload.limit = Math.max(0, parseNum(limit));
      const sd = Math.min(31, Math.max(1, Math.round(parseNum(statementDay) || 20)));
      const dd = Math.min(31, Math.max(1, Math.round(parseNum(dueDay) || 1)));
      payload.statementDay = sd;
      payload.dueDay = dd;
      if (lastFourDigits.trim()) {
        payload.lastFourDigits = lastFourDigits.replace(/\D/g, '').slice(0, 4);
      }
    } else if (type === 'loan') {
      payload.loanSubType = loanSubType;
      payload.principalAmount = Math.max(0, parseNum(principalAmount) || numericBalance);
      payload.monthlyInstallment = Math.max(0, parseNum(monthlyInstallment));
      payload.totalInstallments = Math.min(360, Math.max(1, Math.round(parseNum(totalInstallments) || 12)));
      payload.paidInstallments = Math.min(
        payload.totalInstallments,
        Math.max(0, Math.round(parseNum(paidInstallments) || 0))
      );
      if (interestRate.trim()) {
        payload.interestRate = Math.min(100, Math.max(0, parseNum(interestRate)));
      }
      payload.dueDay = Math.min(31, Math.max(1, Math.round(parseNum(dueDay) || 15)));
    } else if (type === 'kmh') {
      payload.limit = Math.max(0, parseNum(limit));
      if (interestRate.trim()) {
        payload.interestRate = Math.min(100, Math.max(0, parseNum(interestRate)));
      }
      payload.dueDay = Math.min(31, Math.max(1, Math.round(parseNum(dueDay) || 30)));
    }

    setError('');
    await onSubmit(payload);
  };

  const balanceLabel =
    type === 'account'
      ? 'Güncel Bakiye'
      : type === 'credit_card'
      ? 'Güncel Kart Borcu'
      : type === 'loan'
      ? 'Kalan Kredi Borcu'
      : 'Kullanılan KMH Tutarı (Borç)';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="product-modal-title" className="modal-title">
            {initial ? 'Banka Ürününü Düzenle' : 'Bankaya Hesap / Ürün Ekle'}
          </h2>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="field">
              <label>Ürün Türü</label>
              <div className="tab-group" style={{ width: '100%', justifyContent: 'space-between' }}>
                {(['account', 'credit_card', 'loan', 'kmh'] as ProductType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`tab-btn ${type === t ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setType(t)}
                  >
                    {PRODUCT_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="prod-bank-select">Banka</label>
                <select
                  id="prod-bank-select"
                  className="select"
                  value={bankId}
                  onChange={(e) => setBankId(e.target.value)}
                  required
                >
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="prod-currency-select">Para Birimi</label>
                <select
                  id="prod-currency-select"
                  className="select"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                >
                  <option value="TRY">TRY (₺)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>

              <div className="field full">
                <label htmlFor="prod-name-input">Ürün / Hesap Adı</label>
                <input
                  id="prod-name-input"
                  className="input"
                  type="text"
                  maxLength={100}
                  placeholder={
                    type === 'account'
                      ? 'Örn: Maaş Vadesiz Hesap'
                      : type === 'credit_card'
                      ? 'Örn: Bonus Platinum Kart'
                      : type === 'loan'
                      ? 'Örn: 24 Ay İhtiyaç Kredisi'
                      : 'Örn: Ana Ek Hesap (KMH)'
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="prod-balance-input">{balanceLabel}</label>
                <input
                  id="prod-balance-input"
                  className="input mono"
                  type="number"
                  step="0.01"
                  min="0"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  required
                />
              </div>

              {type === 'account' && (
                <>
                  <div className="field">
                    <label htmlFor="prod-acc-subtype">Hesap Tipi</label>
                    <select
                      id="prod-acc-subtype"
                      className="select"
                      value={accountSubType}
                      onChange={(e) => setAccountSubType(e.target.value as AccountSubType)}
                    >
                      {(Object.keys(ACCOUNT_SUBTYPE_LABELS) as AccountSubType[]).map((k) => (
                        <option key={k} value={k}>
                          {ACCOUNT_SUBTYPE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field full">
                    <label htmlFor="prod-iban-input">IBAN (İsteğe bağlı)</label>
                    <input
                      id="prod-iban-input"
                      className="input mono"
                      type="text"
                      maxLength={34}
                      placeholder="TR00 0000 0000 0000 0000 0000 00"
                      value={iban}
                      onChange={(e) => setIban(e.target.value)}
                    />
                  </div>
                </>
              )}

              {type === 'credit_card' && (
                <>
                  <div className="field">
                    <label htmlFor="prod-cc-limit">Toplam Kart Limiti</label>
                    <input
                      id="prod-cc-limit"
                      className="input mono"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Örn: 100000"
                      value={limit}
                      onChange={(e) => setLimit(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-cc-statement">Hesap Kesim Günü (1-31)</label>
                    <input
                      id="prod-cc-statement"
                      className="input mono"
                      type="number"
                      min="1"
                      max="31"
                      value={statementDay}
                      onChange={(e) => setStatementDay(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-cc-due">Son Ödeme Günü (1-31)</label>
                    <input
                      id="prod-cc-due"
                      className="input mono"
                      type="number"
                      min="1"
                      max="31"
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor="prod-cc-last4">Kart Son 4 Hanesi (İsteğe bağlı)</label>
                    <input
                      id="prod-cc-last4"
                      className="input mono"
                      type="text"
                      maxLength={4}
                      placeholder="Örn: 4821"
                      value={lastFourDigits}
                      onChange={(e) => setLastFourDigits(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    />
                  </div>
                </>
              )}

              {type === 'loan' && (
                <>
                  <div className="field">
                    <label htmlFor="prod-loan-subtype">Kredi Türü</label>
                    <select
                      id="prod-loan-subtype"
                      className="select"
                      value={loanSubType}
                      onChange={(e) => setLoanSubType(e.target.value as LoanSubType)}
                    >
                      {(Object.keys(LOAN_SUBTYPE_LABELS) as LoanSubType[]).map((k) => (
                        <option key={k} value={k}>
                          {LOAN_SUBTYPE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="prod-loan-principal">Toplam / Çekilen Tutar</label>
                    <input
                      id="prod-loan-principal"
                      className="input mono"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Örn: 180000"
                      value={principalAmount}
                      onChange={(e) => setPrincipalAmount(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-loan-installment">Aylık Taksit Tutarı</label>
                    <input
                      id="prod-loan-installment"
                      className="input mono"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Örn: 11200"
                      value={monthlyInstallment}
                      onChange={(e) => setMonthlyInstallment(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-loan-total">Toplam Taksit Sayısı</label>
                    <input
                      id="prod-loan-total"
                      className="input mono"
                      type="number"
                      min="1"
                      max="360"
                      value={totalInstallments}
                      onChange={(e) => setTotalInstallments(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-loan-paid">Ödenen Taksit Sayısı</label>
                    <input
                      id="prod-loan-paid"
                      className="input mono"
                      type="number"
                      min="0"
                      max="360"
                      value={paidInstallments}
                      onChange={(e) => setPaidInstallments(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-loan-rate">Aylık Faiz Oranı (%)</label>
                    <input
                      id="prod-loan-rate"
                      className="input mono"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      placeholder="Örn: 3.49"
                      value={interestRate}
                      onChange={(e) => setInterestRate(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-loan-due">Taksit Ödeme Günü (1-31)</label>
                    <input
                      id="prod-loan-due"
                      className="input mono"
                      type="number"
                      min="1"
                      max="31"
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                    />
                  </div>
                </>
              )}

              {type === 'kmh' && (
                <>
                  <div className="field">
                    <label htmlFor="prod-kmh-limit">Toplam KMH Limiti</label>
                    <input
                      id="prod-kmh-limit"
                      className="input mono"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Örn: 35000"
                      value={limit}
                      onChange={(e) => setLimit(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-kmh-rate">Aylık Akdi Faiz Oranı (%)</label>
                    <input
                      id="prod-kmh-rate"
                      className="input mono"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      placeholder="Örn: 5.00"
                      value={interestRate}
                      onChange={(e) => setInterestRate(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="prod-kmh-due">Faiz Kesim / Ödeme Günü (1-31)</label>
                    <input
                      id="prod-kmh-due"
                      className="input mono"
                      type="number"
                      min="1"
                      max="31"
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div className="field full">
                <label htmlFor="prod-notes-input">Not (İsteğe bağlı)</label>
                <input
                  id="prod-notes-input"
                  className="input"
                  type="text"
                  maxLength={300}
                  placeholder="Ek açıklama..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>{error}</div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Kaydediliyor...' : initial ? 'Güncelle' : 'Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ======================== TRANSACTION MODAL ======================== */
export interface TransactionFormValues {
  kind: TransactionKind;
  amount: number;
  category: string;
  title: string;
  date: string;
  productId?: string;
  targetProductId?: string;
  notes?: string;
}

interface TransactionModalProps {
  open: boolean;
  banks: Bank[];
  products: FinancialProduct[];
  defaultKind?: TransactionKind;
  defaultTargetProductId?: string;
  defaultProductId?: string;
  defaultCategory?: string;
  defaultAmount?: number;
  defaultTitle?: string;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: TransactionFormValues) => Promise<void>;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  banks,
  products,
  defaultKind = 'expense',
  defaultTargetProductId,
  defaultProductId,
  defaultCategory,
  defaultAmount,
  defaultTitle,
  saving,
  onClose,
  onSubmit,
}) => {
  const [kind, setKind] = useState<TransactionKind>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [productId, setProductId] = useState('');
  const [targetProductId, setTargetProductId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const depositAccounts = products.filter((p) => p.type === 'account');
  const spendingSources = products.filter(
    (p) => p.type === 'account' || p.type === 'credit_card' || p.type === 'kmh'
  );
  const debtProducts = products.filter(
    (p) => p.type === 'credit_card' || p.type === 'loan' || p.type === 'kmh'
  );

  const bankNameOf = (bId: string) => banks.find((b) => b.id === bId)?.name || 'Banka';

  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setAmount(defaultAmount ? String(defaultAmount) : '');
    setTitle(defaultTitle || '');
    setDate(getTodayISO());
    setNotes('');
    setError('');

    if (defaultKind === 'income') {
      setCategory(defaultCategory || INCOME_CATEGORIES[0]);
      setProductId(defaultProductId || depositAccounts[0]?.id || '');
      setTargetProductId('');
    } else if (defaultKind === 'expense') {
      setCategory(defaultCategory || EXPENSE_CATEGORIES[0]);
      setProductId(defaultProductId || spendingSources[0]?.id || '');
      setTargetProductId('');
    } else if (defaultKind === 'debt_payment') {
      const target =
        products.find((p) => p.id === defaultTargetProductId) || debtProducts[0] || null;
      setCategory(
        defaultCategory ||
          (target?.type === 'loan'
            ? 'Kredi Taksit Ödemesi'
            : target?.type === 'kmh'
            ? 'KMH Ödemesi'
            : 'Kredi Kartı Ödemesi')
      );
      setProductId(defaultProductId || depositAccounts[0]?.id || '');
      setTargetProductId(target?.id || '');
    } else {
      setCategory('Hesaplar Arası Transfer');
      setProductId(defaultProductId || depositAccounts[0]?.id || '');
      setTargetProductId(depositAccounts[1]?.id || '');
    }
  }, [open, defaultKind, defaultTargetProductId, defaultProductId, defaultCategory, defaultAmount, defaultTitle]);

  if (!open) return null;

  const handleKindChange = (next: TransactionKind) => {
    setKind(next);
    if (next === 'income') {
      setCategory(INCOME_CATEGORIES[0]);
      setProductId(depositAccounts[0]?.id || '');
      setTargetProductId('');
    } else if (next === 'expense') {
      setCategory(EXPENSE_CATEGORIES[0]);
      setProductId(spendingSources[0]?.id || '');
      setTargetProductId('');
    } else if (next === 'debt_payment') {
      setCategory(DEBT_PAYMENT_CATEGORIES[0]);
      setProductId(depositAccounts[0]?.id || '');
      setTargetProductId(debtProducts[0]?.id || '');
    } else {
      setCategory('Hesaplar Arası Transfer');
      setProductId(depositAccounts[0]?.id || '');
      setTargetProductId(depositAccounts[1]?.id || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(',', '.'));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Lütfen 0’dan büyük geçerli bir tutar girin.');
      return;
    }
    if (!title.trim()) {
      setError('Lütfen işlem açıklaması girin.');
      return;
    }
    if (kind === 'transfer' && (!productId || !targetProductId || productId === targetProductId)) {
      setError('Transfer için iki farklı hesap seçmelisiniz.');
      return;
    }
    if (kind === 'debt_payment' && !targetProductId) {
      setError('Ödeme yapılacak kredi, kredi kartı veya KMH hesabını seçin.');
      return;
    }
    setError('');
    await onSubmit({
      kind,
      amount: numericAmount,
      category: category.trim().slice(0, 60),
      title: title.trim().slice(0, 120),
      date,
      productId: productId || undefined,
      targetProductId: targetProductId || undefined,
      notes: notes.trim().slice(0, 300) || undefined,
    });
  };

  const categoryChoices =
    kind === 'income'
      ? INCOME_CATEGORIES
      : kind === 'expense'
      ? EXPENSE_CATEGORIES
      : kind === 'debt_payment'
      ? DEBT_PAYMENT_CATEGORIES
      : (['Hesaplar Arası Transfer'] as const);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tx-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="tx-modal-title" className="modal-title">
            Yeni Finansal İşlem
          </h2>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="tab-group" style={{ width: '100%' }}>
              {(
                [
                  ['expense', 'Gider'],
                  ['income', 'Gelir'],
                  ['debt_payment', 'Borç Öde'],
                  ['transfer', 'Transfer'],
                ] as [TransactionKind, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`tab-btn ${kind === k ? 'active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => handleKindChange(k)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="tx-amount-input">Tutar</label>
                <input
                  id="tx-amount-input"
                  className="input mono"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="tx-date-input">Tarih</label>
                <input
                  id="tx-date-input"
                  className="input"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="field full">
                <label htmlFor="tx-title-input">Açıklama</label>
                <input
                  id="tx-title-input"
                  className="input"
                  type="text"
                  maxLength={120}
                  placeholder={
                    kind === 'income'
                      ? 'Örn: Aralık Maaşı'
                      : kind === 'debt_payment'
                      ? 'Örn: Bonus Kart Ekstre Ödemesi'
                      : kind === 'transfer'
                      ? 'Örn: Birikim Hesabına Aktarım'
                      : 'Örn: Haftalık Market Alışverişi'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="field full">
                <label htmlFor="tx-category-select">Kategori</label>
                <select
                  id="tx-category-select"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categoryChoices.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field full">
                <label htmlFor="tx-source-select">
                  {kind === 'income'
                    ? 'Yatırılacak Hesap'
                    : kind === 'expense'
                    ? 'Ödeme Aracı (Hesap / Kredi Kartı / KMH)'
                    : 'Kaynak Hesap'}
                </label>
                <select
                  id="tx-source-select"
                  className="select"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                >
                  <option value="">Hesap seçmeden kaydet (Nakit)</option>
                  {(kind === 'expense' ? spendingSources : depositAccounts).map((p) => (
                    <option key={p.id} value={p.id}>
                      {bankNameOf(p.bankId)} — {p.name} ({PRODUCT_TYPE_LABELS[p.type]})
                    </option>
                  ))}
                </select>
              </div>

              {(kind === 'debt_payment' || kind === 'transfer') && (
                <div className="field full">
                  <label htmlFor="tx-target-select">
                    {kind === 'debt_payment'
                      ? 'Ödenecek Borç (Kredi / Kart / KMH)'
                      : 'Hedef Hesap'}
                  </label>
                  <select
                    id="tx-target-select"
                    className="select"
                    value={targetProductId}
                    onChange={(e) => setTargetProductId(e.target.value)}
                    required
                  >
                    <option value="">Seçiniz...</option>
                    {(kind === 'debt_payment' ? debtProducts : depositAccounts).map((p) => (
                      <option key={p.id} value={p.id}>
                        {bankNameOf(p.bankId)} — {p.name} ({PRODUCT_TYPE_LABELS[p.type]})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="field full">
                <label htmlFor="tx-notes-input">Not (İsteğe bağlı)</label>
                <input
                  id="tx-notes-input"
                  className="input"
                  type="text"
                  maxLength={300}
                  placeholder="Ek detay..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>{error}</div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'İşleniyor...' : 'İşlemi Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ======================== BUDGET LIMIT MODAL ======================== */
interface BudgetLimitModalProps {
  open: boolean;
  month: string;
  initial?: BudgetLimit | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (category: string, monthlyLimit: number) => Promise<void>;
}

export const BudgetLimitModal: React.FC<BudgetLimitModalProps> = ({
  open,
  month,
  initial,
  saving,
  onClose,
  onSubmit,
}) => {
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [monthlyLimit, setMonthlyLimit] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setCategory(initial?.category || EXPENSE_CATEGORIES[0]);
    setMonthlyLimit(initial ? String(initial.monthlyLimit) : '');
    setError('');
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(monthlyLimit.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) {
      setError('Lütfen 0’dan büyük bir aylık limit girin.');
      return;
    }
    setError('');
    await onSubmit(category, val);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-modal-title"
    >
      <div className="modal-card" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 id="budget-modal-title" className="modal-title">
            {initial ? 'Bütçe Limitini Düzenle' : `Aylık Kategori Limiti (${month})`}
          </h2>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="field">
              <label htmlFor="budget-category-select">Gider Kategorisi</label>
              <select
                id="budget-category-select"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={Boolean(initial)}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="budget-limit-input">Aylık Harcama Limiti</label>
              <input
                id="budget-limit-input"
                className="input mono"
                type="number"
                step="0.01"
                min="1"
                placeholder="Örn: 12000"
                value={monthlyLimit}
                onChange={(e) => setMonthlyLimit(e.target.value)}
                required
              />
            </div>

            {error && (
              <div style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>{error}</div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Kaydediliyor...' : 'Limiti Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ======================== INSTALL APP MODAL ======================== */
interface InstallGuideModalProps {
  open: boolean;
  canNativeInstall: boolean;
  onNativeInstall: () => Promise<void>;
  onClose: () => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  open,
  canNativeInstall,
  onNativeInstall,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
    >
      <div className="modal-card" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <h2 id="install-modal-title" className="modal-title">
            Bilgisayar ve Telefona Kurulum
          </h2>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Aynı Google hesabınızla giriş yaptığınızda bilgisayarınız ve telefonunuz anlık olarak
            aynı veritabanıyla eşitlenir. Uygulamayı her iki cihaza da bağımsız uygulama gibi
            ekleyebilirsiniz:
          </p>

          {canNativeInstall && (
            <button type="button" className="btn btn-primary" onClick={onNativeInstall}>
              <Download size={16} />
              Bu Cihaza Şimdi Yükle
            </button>
          )}

          <div className="due-row" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5 }}>
              <Smartphone size={16} className="text-positive" />
              Telefon (iOS & Android)
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              • <strong>iPhone (Safari):</strong> Alt menüdeki <em>Paylaş</em> simgesine dokunun ve{' '}
              <strong>Ana Ekrana Ekle</strong> seçeneğini seçin.
              <br />• <strong>Android (Chrome):</strong> Sağ üst menüden{' '}
              <strong>Uygulamayı Yükle</strong> veya <strong>Ana Ekrana Ekle</strong> seçeneğine
              dokunun.
            </div>
          </div>

          <div className="due-row" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5 }}>
              <Monitor size={16} className="text-info" />
              Bilgisayar (Windows, macOS, Linux)
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Chrome veya Edge adres çubuğunun sağındaki <strong>Uygulamayı Yükle</strong> simgesine
              tıklayarak masaüstü uygulaması olarak pencere içinde çalıştırabilirsiniz.
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Anladım
          </button>
        </div>
      </div>
    </div>
  );
};

/* ======================== RECURRING PAYMENT MODAL ======================== */
export interface RecurringPaymentFormValues {
  title: string;
  category: string;
  amount: number;
  currency: CurrencyCode;
  dueDay: number;
  remindDaysBefore: number;
  productId?: string;
  bankId?: string;
  isActive: boolean;
  notes?: string;
}

interface RecurringPaymentModalProps {
  open: boolean;
  banks: Bank[];
  products: FinancialProduct[];
  initial?: RecurringPayment | null;
  defaultCategory?: string;
  defaultTitle?: string;
  defaultRemindDaysBefore?: number;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: RecurringPaymentFormValues) => Promise<void>;
}

export const RecurringPaymentModal: React.FC<RecurringPaymentModalProps> = ({
  open,
  banks,
  products,
  initial,
  defaultCategory,
  defaultTitle,
  defaultRemindDaysBefore = 1,
  saving,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(RECURRING_PAYMENT_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [dueDay, setDueDay] = useState('1');
  const [remindDaysBefore, setRemindDaysBefore] = useState('1');
  const [productId, setProductId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const spendingSources = products.filter(
    (p) => p.type === 'account' || p.type === 'credit_card' || p.type === 'kmh'
  );
  const bankNameOf = (bId: string) => banks.find((b) => b.id === bId)?.name || 'Banka';

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title || defaultTitle || '');
    setCategory(initial?.category || defaultCategory || RECURRING_PAYMENT_CATEGORIES[0]);
    setAmount(initial ? String(initial.amount) : '');
    setCurrency(initial?.currency || 'TRY');
    setDueDay(initial ? String(initial.dueDay) : '1');
    setRemindDaysBefore(
      initial !== undefined && initial !== null
        ? String(initial.remindDaysBefore)
        : String(defaultRemindDaysBefore)
    );
    setProductId(initial?.productId || '');
    setIsActive(initial ? initial.isActive : true);
    setNotes(initial?.notes || '');
    setError('');
  }, [open, initial, defaultCategory, defaultTitle, defaultRemindDaysBefore]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(',', '.'));
    if (!title.trim()) {
      setError('Lütfen ödeme adını girin (örn: Ev Kirası, Site Aidatı).');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Lütfen 0’dan büyük geçerli bir tutar girin.');
      return;
    }
    const parsedDue = Math.min(31, Math.max(1, Math.round(Number(dueDay) || 1)));
    const parsedRemind = Math.min(7, Math.max(0, Math.round(Number(remindDaysBefore) || 0)));
    const linkedProd = products.find((p) => p.id === productId);

    setError('');
    await onSubmit({
      title: title.trim().slice(0, 100),
      category: category.trim().slice(0, 60),
      amount: numericAmount,
      currency,
      dueDay: parsedDue,
      remindDaysBefore: parsedRemind,
      productId: productId || undefined,
      bankId: linkedProd?.bankId || undefined,
      isActive,
      notes: notes.trim().slice(0, 300) || undefined,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-modal-title"
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="rec-modal-title" className="modal-title">
            {initial ? 'Sabit Ödemeyi Düzenle' : 'Sabit Ödeme & Hatırlatıcı Ekle'}
          </h2>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {!initial && (
              <div className="field">
                <label>Hızlı Seçim</label>
                <div className="preset-chips">
                  {[
                    ['Kira', 'Ev Kirası'],
                    ['Aidat', 'Site Aidatı'],
                    ['Elektrik Faturası', 'Elektrik Faturası'],
                    ['Doğalgaz Faturası', 'Doğalgaz Faturası'],
                    ['İnternet & Telefon', 'Ev İnterneti'],
                    ['Sigorta & Kasko', 'Araç Kasko / Sigorta'],
                  ].map(([cat, label]) => (
                    <button
                      key={label}
                      type="button"
                      className="preset-chip"
                      onClick={() => {
                        setCategory(cat);
                        setTitle(label);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="form-grid">
              <div className="field full">
                <label htmlFor="rec-title-input">Ödeme Adı</label>
                <input
                  id="rec-title-input"
                  className="input"
                  type="text"
                  maxLength={100}
                  placeholder="Örn: Ev Kirası, Site Aidatı, Fiber İnternet"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="rec-category-select">Kategori</label>
                <select
                  id="rec-category-select"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {RECURRING_PAYMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="rec-currency-select">Para Birimi</label>
                <select
                  id="rec-currency-select"
                  className="select"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                >
                  <option value="TRY">TRY (₺)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="rec-amount-input">Aylık Tutar</label>
                <input
                  id="rec-amount-input"
                  className="input mono"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Örn: 19500"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="rec-due-input">Her Ayın Ödeme Günü (1-31)</label>
                <input
                  id="rec-due-input"
                  className="input mono"
                  type="number"
                  min="1"
                  max="31"
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  required
                />
              </div>

              <div className="field full">
                <label htmlFor="rec-remind-select">Bildirim Zamanı</label>
                <select
                  id="rec-remind-select"
                  className="select"
                  value={remindDaysBefore}
                  onChange={(e) => setRemindDaysBefore(e.target.value)}
                >
                  <option value="1">1 gün önce (Varsayılan)</option>
                  <option value="2">2 gün önce</option>
                  <option value="3">3 gün önce</option>
                  <option value="5">5 gün önce</option>
                  <option value="0">Ödeme günü</option>
                </select>
              </div>

              <div className="field full">
                <label htmlFor="rec-source-select">Ödeme Yapılacak Hesap / Kart (İsteğe bağlı)</label>
                <select
                  id="rec-source-select"
                  className="select"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                >
                  <option value="">Hesap bağlamadan takip et</option>
                  {spendingSources.map((p) => (
                    <option key={p.id} value={p.id}>
                      {bankNameOf(p.bankId)} — {p.name} ({PRODUCT_TYPE_LABELS[p.type]})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field full">
                <label htmlFor="rec-notes-input">Not (İsteğe bağlı)</label>
                <input
                  id="rec-notes-input"
                  className="input"
                  type="text"
                  maxLength={300}
                  placeholder="IBAN, abone no veya açıklama..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>{error}</div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Kaydediliyor...' : initial ? 'Güncelle' : 'Hatırlatıcı Ekle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
