import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BellRing,
  Building2,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Landmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  Moon,
  Pencil,
  PieChart,
  Plus,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  auth,
  db,
  ensureSignedInUser,
  getStandaloneSignInUrl,
  handleFirestoreError,
  isEmbeddedIframe,
  OperationType,
  signInWithGooglePopup,
  signOutUser,
} from './firebase';
import {
  ACCOUNT_SUBTYPE_LABELS,
  LOAN_SUBTYPE_LABELS,
  PRODUCT_TYPE_LABELS,
  type Bank,
  type BudgetLimit,
  type CurrencyCode,
  type FinancialProduct,
  type ProductType,
  type RecurringPayment,
  type ThemeMode,
  type Transaction,
  type TransactionKind,
  type UserSettings,
} from './types';
import {
  estimateKmhMonthlyCost,
  formatDateTR,
  formatMoney,
  formatMonthLabel,
  getCurrentMonthISO,
  getUpcomingDueMonthISO,
  shiftMonth,
} from './utils/format';
import {
  buildUnifiedReminders,
  dispatchDueNotifications,
  type UnifiedPaymentReminder,
} from './utils/notifications';
import { BankComparisonBars, CategoryDonutChart } from './components/Charts';
import { ReportsView } from './components/ReportsView';
import { RemindersView } from './components/RemindersView';
import {
  BankModal,
  BudgetLimitModal,
  InstallGuideModal,
  ProductModal,
  RecurringPaymentModal,
  TransactionModal,
  type BankFormValues,
  type ProductFormValues,
  type RecurringPaymentFormValues,
  type TransactionFormValues,
} from './components/Modals';
import { seedStarterPortfolio } from './data/sampleData';

type NavTab =
  | 'overview'
  | 'banks'
  | 'products'
  | 'transactions'
  | 'budgets'
  | 'reports'
  | 'reminders';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: React.ReactNode; showInMobileBar?: boolean }[] = [
  { id: 'overview', label: 'Genel Bakış', shortLabel: 'Genel', icon: <LayoutDashboard size={18} />, showInMobileBar: true },
  { id: 'banks', label: 'Bankalarım', shortLabel: 'Bankalar', icon: <Building2 size={18} />, showInMobileBar: true },
  { id: 'products', label: 'Hesaplar & Ürünler', shortLabel: 'Ürünler', icon: <CreditCard size={18} />, showInMobileBar: true },
  { id: 'transactions', label: 'İşlemler', shortLabel: 'İşlemler', icon: <Receipt size={18} />, showInMobileBar: true },
  { id: 'budgets', label: 'Bütçe Planı', shortLabel: 'Bütçe', icon: <PieChart size={18} />, showInMobileBar: true },
  { id: 'reports', label: 'Raporlar', shortLabel: 'Raporlar', icon: <BarChart3 size={18} />, showInMobileBar: true },
  { id: 'reminders', label: 'Hatırlatıcılar', shortLabel: 'Bildirim', icon: <Bell size={18} />, showInMobileBar: false },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthISO());

  // Database-backed state
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [monthlyIncomeTarget, setMonthlyIncomeTarget] = useState<number>(0);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true);
  const [defaultRemindDaysBefore, setDefaultRemindDaysBefore] = useState<number>(1);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [products, setProducts] = useState<FinancialProduct[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgetLimits, setBudgetLimits] = useState<BudgetLimit[]>([]);
  const [recurringPayments, setRecurringPayments] = useState<RecurringPayment[]>([]);
  const [syncReady, setSyncReady] = useState(false);

  // Filters
  const [productTypeFilter, setProductTypeFilter] = useState<'all' | ProductType>('all');
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [txKindFilter, setTxKindFilter] = useState<'all' | TransactionKind>('all');
  const [txSearch, setTxSearch] = useState('');

  // Modals & UI feedback
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<Bank | null>(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<FinancialProduct | null>(null);
  const [productModalBankId, setProductModalBankId] = useState<string | undefined>(undefined);
  const [productModalType, setProductModalType] = useState<ProductType>('account');

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalDefaults, setTxModalDefaults] = useState<{
    kind: TransactionKind;
    targetProductId?: string;
    productId?: string;
    category?: string;
    amount?: number;
    title?: string;
    recurringId?: string;
  }>({ kind: 'expense' });

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetLimit | null>(null);

  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [editingRecurring, setEditingRecurring] = useState<RecurringPayment | null>(null);
  const [recurringDefaults, setRecurringDefaults] = useState<{
    category?: string;
    title?: string;
  }>({});

  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [showBrowserSignInFallback, setShowBrowserSignInFallback] = useState<boolean>(
    isEmbeddedIframe()
  );

  // Apply theme to document & mobile status bar
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0B1117' : '#0F766E');
    }
  }, [theme]);

  // Capture PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Auth state & scoped real-time Firestore listeners
  useEffect(() => {
    const unsubs: Unsubscribe[] = [];
    const clearListeners = () => {
      while (unsubs.length > 0) {
        const u = unsubs.pop();
        u?.();
      }
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      clearListeners();
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setBanks([]);
        setProducts([]);
        setTransactions([]);
        setBudgetLimits([]);
        setRecurringPayments([]);
        setSyncReady(false);
        return;
      }

      setErrorBanner(null);

      // 1. User settings (theme + currency + monthly target + notification prefs)
      const settingsRef = doc(db, 'userSettings', currentUser.uid);
      unsubs.push(
        onSnapshot(
          settingsRef,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as UserSettings;
              if (data.theme === 'dark' || data.theme === 'light') {
                setTheme(data.theme);
              }
              if (data.currency === 'TRY' || data.currency === 'USD' || data.currency === 'EUR') {
                setCurrency(data.currency);
              }
              if (typeof data.monthlyIncomeTarget === 'number') {
                setMonthlyIncomeTarget(data.monthlyIncomeTarget);
              }
              if (typeof data.notificationsEnabled === 'boolean') {
                setNotificationsEnabled(data.notificationsEnabled);
              }
              if (typeof data.defaultRemindDaysBefore === 'number') {
                setDefaultRemindDaysBefore(data.defaultRemindDaysBefore);
              }
            } else {
              // Persist initial theme & reminder preferences to DB for cross-device sync
              setDoc(settingsRef, {
                ownerId: currentUser.uid,
                theme,
                currency: 'TRY',
                monthlyIncomeTarget: 0,
                notificationsEnabled: true,
                defaultRemindDaysBefore: 1,
                displayName: (currentUser.displayName || '').slice(0, 100),
                updatedAt: new Date().toISOString(),
              }).catch((err) => {
                setErrorBanner('Ayarlar kaydedilirken bir hata oluştu.');
                handleFirestoreError(err, OperationType.WRITE, `userSettings/${currentUser.uid}`);
              });
            }
            setSyncReady(true);
          },
          (err) => {
            setErrorBanner('Kullanıcı ayarları okunamadı.');
            handleFirestoreError(err, OperationType.GET, `userSettings/${currentUser.uid}`);
          }
        )
      );

      // 2. Banks
      unsubs.push(
        onSnapshot(
          query(collection(db, 'banks'), where('ownerId', '==', currentUser.uid)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Bank, 'id'>) }))
              .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
            setBanks(list);
          },
          (err) => {
            setErrorBanner('Banka verileri okunamadı.');
            handleFirestoreError(err, OperationType.LIST, 'banks');
          }
        )
      );

      // 3. Financial Products (Hesap, Kredi, Kredi Kartı, KMH)
      unsubs.push(
        onSnapshot(
          query(collection(db, 'financialProducts'), where('ownerId', '==', currentUser.uid)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialProduct, 'id'>) }))
              .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
            setProducts(list);
          },
          (err) => {
            setErrorBanner('Hesap ve ürün verileri okunamadı.');
            handleFirestoreError(err, OperationType.LIST, 'financialProducts');
          }
        )
      );

      // 4. Transactions
      unsubs.push(
        onSnapshot(
          query(collection(db, 'transactions'), where('ownerId', '==', currentUser.uid)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }))
              .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
            setTransactions(list);
          },
          (err) => {
            setErrorBanner('İşlem geçmişi okunamadı.');
            handleFirestoreError(err, OperationType.LIST, 'transactions');
          }
        )
      );

      // 5. Budget Limits
      unsubs.push(
        onSnapshot(
          query(collection(db, 'budgetLimits'), where('ownerId', '==', currentUser.uid)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<BudgetLimit, 'id'>) }))
              .sort((a, b) => a.category.localeCompare(b.category, 'tr'));
            setBudgetLimits(list);
          },
          (err) => {
            setErrorBanner('Bütçe limitleri okunamadı.');
            handleFirestoreError(err, OperationType.LIST, 'budgetLimits');
          }
        )
      );

      // 6. Recurring Fixed Payments (Kira, Aidat, Faturalar, Abonelikler)
      unsubs.push(
        onSnapshot(
          query(collection(db, 'recurringPayments'), where('ownerId', '==', currentUser.uid)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<RecurringPayment, 'id'>) }))
              .sort((a, b) => a.dueDay - b.dueDay || a.title.localeCompare(b.title, 'tr'));
            setRecurringPayments(list);
          },
          (err) => {
            setErrorBanner('Sabit ödeme hatırlatıcıları okunamadı.');
            handleFirestoreError(err, OperationType.LIST, 'recurringPayments');
          }
        )
      );
    });

    return () => {
      clearListeners();
      unsubAuth();
    };
  }, []);

  /* ======================== AUTH & THEME HANDLERS ======================== */
  const handleSignIn = async (): Promise<User | null> => {
    setErrorBanner(null);
    try {
      const signedIn = await signInWithGooglePopup();
      if (signedIn) setShowBrowserSignInFallback(false);
      return signedIn;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowBrowserSignInFallback(true);
        setErrorBanner(
          'Giriş penceresi açılamadı. Aşağıdaki bağlantıyla uygulamayı tarayıcı sekmesinde açıp giriş yapabilirsiniz.'
        );
      } else {
        setErrorBanner('Google ile giriş sırasında bir hata oluştu. Lütfen tekrar deneyin.');
      }
      return null;
    }
  };

  const requireUserForSave = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    try {
      const signedIn = await ensureSignedInUser();
      return signedIn;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowBrowserSignInFallback(true);
      }
      setErrorBanner('Değişiklikleri veritabanına kaydetmek için Google ile giriş yapmalısınız.');
      return null;
    }
  };

  const handleToggleTheme = async () => {
    const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    const activeUser = auth.currentUser;
    if (!activeUser) return;
    try {
      await setDoc(
        doc(db, 'userSettings', activeUser.uid),
        {
          ownerId: activeUser.uid,
          theme: nextTheme,
          currency,
          monthlyIncomeTarget,
          displayName: (activeUser.displayName || '').slice(0, 100),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err) {
      setErrorBanner('Tema tercihi veritabanına kaydedilemedi.');
      handleFirestoreError(err, OperationType.WRITE, `userSettings/${activeUser.uid}`);
    }
  };

  const handleNativeInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
    setInstallModalOpen(false);
  };

  /* ======================== CRUD HANDLERS ======================== */
  const handleSaveBank = async (values: BankFormValues) => {
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    setSaving(true);
    setErrorBanner(null);
    const nowIso = new Date().toISOString();
    try {
      const cleanData: Record<string, unknown> = {
        ownerId: activeUser.uid,
        name: values.name,
        shortCode: values.shortCode,
        brandColor: values.brandColor,
        updatedAt: nowIso,
      };
      if (values.notes) cleanData.notes = values.notes;

      if (editingBank) {
        await updateDoc(doc(db, 'banks', editingBank.id), cleanData);
      } else {
        await addDoc(collection(db, 'banks'), {
          ...cleanData,
          createdAt: nowIso,
        });
      }
      setBankModalOpen(false);
      setEditingBank(null);
    } catch (err) {
      setErrorBanner('Banka kaydedilirken hata oluştu.');
      handleFirestoreError(err, OperationType.WRITE, 'banks');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBank = async (bank: Bank) => {
    const linked = products.filter((p) => p.bankId === bank.id);
    const msg =
      linked.length > 0
        ? `"${bank.name}" bankasını ve ona bağlı ${linked.length} ürünü (hesap/kredi/kart/KMH) silmek istiyor musunuz?`
        : `"${bank.name}" bankasını silmek istiyor musunuz?`;
    if (!window.confirm(msg)) return;
    const activeUser = await requireUserForSave();
    if (!activeUser) return;

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'banks', bank.id));
      linked.forEach((p) => batch.delete(doc(db, 'financialProducts', p.id)));
      await batch.commit();
    } catch (err) {
      setErrorBanner('Banka silinirken hata oluştu.');
      handleFirestoreError(err, OperationType.DELETE, `banks/${bank.id}`);
    }
  };

  const handleSaveProduct = async (values: ProductFormValues) => {
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    setSaving(true);
    setErrorBanner(null);
    const nowIso = new Date().toISOString();

    const payload: Record<string, unknown> = {
      ownerId: activeUser.uid,
      bankId: values.bankId,
      type: values.type,
      name: values.name,
      currency: values.currency,
      balance: values.balance,
      updatedAt: nowIso,
    };

    if (values.limit !== undefined) payload.limit = values.limit;
    if (values.accountSubType) payload.accountSubType = values.accountSubType;
    if (values.iban) payload.iban = values.iban;
    if (values.statementDay !== undefined) payload.statementDay = values.statementDay;
    if (values.dueDay !== undefined) payload.dueDay = values.dueDay;
    if (values.lastFourDigits) payload.lastFourDigits = values.lastFourDigits;
    if (values.principalAmount !== undefined) payload.principalAmount = values.principalAmount;
    if (values.monthlyInstallment !== undefined) payload.monthlyInstallment = values.monthlyInstallment;
    if (values.totalInstallments !== undefined) payload.totalInstallments = values.totalInstallments;
    if (values.paidInstallments !== undefined) payload.paidInstallments = values.paidInstallments;
    if (values.interestRate !== undefined) payload.interestRate = values.interestRate;
    if (values.loanSubType) payload.loanSubType = values.loanSubType;
    if (values.notes) payload.notes = values.notes;

    try {
      if (editingProduct) {
        await updateDoc(doc(db, 'financialProducts', editingProduct.id), payload);
      } else {
        await addDoc(collection(db, 'financialProducts'), {
          ...payload,
          createdAt: nowIso,
        });
      }
      setProductModalOpen(false);
      setEditingProduct(null);
    } catch (err) {
      setErrorBanner('Ürün kaydedilirken hata oluştu.');
      handleFirestoreError(err, OperationType.WRITE, 'financialProducts');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (product: FinancialProduct) => {
    if (!window.confirm(`"${product.name}" kaydını silmek istiyor musunuz?`)) return;
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    try {
      await deleteDoc(doc(db, 'financialProducts', product.id));
    } catch (err) {
      setErrorBanner('Ürün silinirken hata oluştu.');
      handleFirestoreError(err, OperationType.DELETE, `financialProducts/${product.id}`);
    }
  };

  const handleSaveTransaction = async (values: TransactionFormValues) => {
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    setSaving(true);
    setErrorBanner(null);
    const nowIso = new Date().toISOString();

    const sourceProduct = products.find((p) => p.id === values.productId);
    const targetProduct = products.find((p) => p.id === values.targetProductId);
    const relatedBankId = sourceProduct?.bankId || targetProduct?.bankId;

    const txPayload: Record<string, unknown> = {
      ownerId: activeUser.uid,
      kind: values.kind,
      amount: values.amount,
      category: values.category,
      title: values.title,
      date: values.date,
      createdAt: nowIso,
    };
    if (values.productId) txPayload.productId = values.productId;
    if (values.targetProductId) txPayload.targetProductId = values.targetProductId;
    if (relatedBankId) txPayload.bankId = relatedBankId;
    if (values.notes) txPayload.notes = values.notes;

    try {
      const batch = writeBatch(db);
      const txRef = doc(collection(db, 'transactions'));
      batch.set(txRef, txPayload);

      // Atomically update linked bank accounts / cards / KMH / loans
      if (values.kind === 'income' && sourceProduct && sourceProduct.type === 'account') {
        batch.update(doc(db, 'financialProducts', sourceProduct.id), {
          balance: Math.max(0, Number((sourceProduct.balance + values.amount).toFixed(2))),
          updatedAt: nowIso,
        });
      } else if (values.kind === 'expense' && sourceProduct) {
        if (sourceProduct.type === 'account') {
          batch.update(doc(db, 'financialProducts', sourceProduct.id), {
            balance: Math.max(0, Number((sourceProduct.balance - values.amount).toFixed(2))),
            updatedAt: nowIso,
          });
        } else {
          // Credit card or KMH expense increases debt
          batch.update(doc(db, 'financialProducts', sourceProduct.id), {
            balance: Math.max(0, Number((sourceProduct.balance + values.amount).toFixed(2))),
            updatedAt: nowIso,
          });
        }
      } else if (values.kind === 'debt_payment') {
        if (sourceProduct && sourceProduct.type === 'account') {
          batch.update(doc(db, 'financialProducts', sourceProduct.id), {
            balance: Math.max(0, Number((sourceProduct.balance - values.amount).toFixed(2))),
            updatedAt: nowIso,
          });
        }
        if (targetProduct) {
          const updateData: Record<string, unknown> = {
            balance: Math.max(0, Number((targetProduct.balance - values.amount).toFixed(2))),
            updatedAt: nowIso,
          };
          if (targetProduct.type === 'loan' && targetProduct.totalInstallments) {
            updateData.paidInstallments = Math.min(
              targetProduct.totalInstallments,
              (targetProduct.paidInstallments || 0) + 1
            );
          }
          batch.update(doc(db, 'financialProducts', targetProduct.id), updateData);
        }
      } else if (values.kind === 'transfer' && sourceProduct && targetProduct) {
        batch.update(doc(db, 'financialProducts', sourceProduct.id), {
          balance: Math.max(0, Number((sourceProduct.balance - values.amount).toFixed(2))),
          updatedAt: nowIso,
        });
        batch.update(doc(db, 'financialProducts', targetProduct.id), {
          balance: Math.max(0, Number((targetProduct.balance + values.amount).toFixed(2))),
          updatedAt: nowIso,
        });
      }

      if (txModalDefaults.recurringId) {
        const recItem = recurringPayments.find((r) => r.id === txModalDefaults.recurringId);
        const targetMonth = recItem
          ? getUpcomingDueMonthISO(recItem.dueDay)
          : values.date.slice(0, 7);
        batch.update(doc(db, 'recurringPayments', txModalDefaults.recurringId), {
          lastPaidMonth: targetMonth,
          updatedAt: nowIso,
        });
      }

      await batch.commit();
      setTxModalOpen(false);
    } catch (err) {
      setErrorBanner('İşlem kaydedilirken hata oluştu.');
      handleFirestoreError(err, OperationType.WRITE, 'transactions');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTransaction = async (tx: Transaction) => {
    if (!window.confirm(`"${tx.title}" işlemini silip bakiye etkisini geri almak istiyor musunuz?`)) {
      return;
    }
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    const nowIso = new Date().toISOString();

    const sourceProduct = products.find((p) => p.id === tx.productId);
    const targetProduct = products.find((p) => p.id === tx.targetProductId);

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'transactions', tx.id));

      if (tx.kind === 'income' && sourceProduct && sourceProduct.type === 'account') {
        batch.update(doc(db, 'financialProducts', sourceProduct.id), {
          balance: Math.max(0, Number((sourceProduct.balance - tx.amount).toFixed(2))),
          updatedAt: nowIso,
        });
      } else if (tx.kind === 'expense' && sourceProduct) {
        if (sourceProduct.type === 'account') {
          batch.update(doc(db, 'financialProducts', sourceProduct.id), {
            balance: Math.max(0, Number((sourceProduct.balance + tx.amount).toFixed(2))),
            updatedAt: nowIso,
          });
        } else {
          batch.update(doc(db, 'financialProducts', sourceProduct.id), {
            balance: Math.max(0, Number((sourceProduct.balance - tx.amount).toFixed(2))),
            updatedAt: nowIso,
          });
        }
      } else if (tx.kind === 'debt_payment') {
        if (sourceProduct && sourceProduct.type === 'account') {
          batch.update(doc(db, 'financialProducts', sourceProduct.id), {
            balance: Math.max(0, Number((sourceProduct.balance + tx.amount).toFixed(2))),
            updatedAt: nowIso,
          });
        }
        if (targetProduct) {
          const updateData: Record<string, unknown> = {
            balance: Math.max(0, Number((targetProduct.balance + tx.amount).toFixed(2))),
            updatedAt: nowIso,
          };
          if (targetProduct.type === 'loan' && (targetProduct.paidInstallments || 0) > 0) {
            updateData.paidInstallments = Math.max(0, (targetProduct.paidInstallments || 0) - 1);
          }
          batch.update(doc(db, 'financialProducts', targetProduct.id), updateData);
        }
      } else if (tx.kind === 'transfer' && sourceProduct && targetProduct) {
        batch.update(doc(db, 'financialProducts', sourceProduct.id), {
          balance: Math.max(0, Number((sourceProduct.balance + tx.amount).toFixed(2))),
          updatedAt: nowIso,
        });
        batch.update(doc(db, 'financialProducts', targetProduct.id), {
          balance: Math.max(0, Number((targetProduct.balance - tx.amount).toFixed(2))),
          updatedAt: nowIso,
        });
      }

      await batch.commit();
    } catch (err) {
      setErrorBanner('İşlem silinirken hata oluştu.');
      handleFirestoreError(err, OperationType.DELETE, `transactions/${tx.id}`);
    }
  };

  const handleSaveBudgetLimit = async (category: string, monthlyLimit: number) => {
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    setSaving(true);
    setErrorBanner(null);
    const nowIso = new Date().toISOString();

    try {
      const existing =
        editingBudget ||
        budgetLimits.find((b) => b.month === selectedMonth && b.category === category);
      if (existing) {
        await updateDoc(doc(db, 'budgetLimits', existing.id), {
          monthlyLimit,
          updatedAt: nowIso,
        });
      } else {
        await addDoc(collection(db, 'budgetLimits'), {
          ownerId: activeUser.uid,
          category,
          monthlyLimit,
          month: selectedMonth,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      setBudgetModalOpen(false);
      setEditingBudget(null);
    } catch (err) {
      setErrorBanner('Bütçe limiti kaydedilirken hata oluştu.');
      handleFirestoreError(err, OperationType.WRITE, 'budgetLimits');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBudgetLimit = async (limit: BudgetLimit) => {
    if (!window.confirm(`"${limit.category}" bütçe limitini silmek istiyor musunuz?`)) return;
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    try {
      await deleteDoc(doc(db, 'budgetLimits', limit.id));
    } catch (err) {
      setErrorBanner('Bütçe limiti silinirken hata oluştu.');
      handleFirestoreError(err, OperationType.DELETE, `budgetLimits/${limit.id}`);
    }
  };

  const handleSeedStarterData = async () => {
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    setSeeding(true);
    setErrorBanner(null);
    try {
      await seedStarterPortfolio(activeUser.uid);
    } catch {
      setErrorBanner('Örnek veriler yüklenirken bir hata oluştu.');
    } finally {
      setSeeding(false);
    }
  };

  /* ======================== DERIVED FINANCIAL METRICS ======================== */
  const bankMap = useMemo(() => new Map(banks.map((b) => [b.id, b])), [banks]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const totals = useMemo(() => {
    let assets = 0;
    let loanDebt = 0;
    let cardDebt = 0;
    let kmhDebt = 0;
    let totalCardLimit = 0;
    let totalKmhLimit = 0;

    for (const p of products) {
      if (p.type === 'account') assets += p.balance;
      else if (p.type === 'loan') loanDebt += p.balance;
      else if (p.type === 'credit_card') {
        cardDebt += p.balance;
        totalCardLimit += p.limit || 0;
      } else if (p.type === 'kmh') {
        kmhDebt += p.balance;
        totalKmhLimit += p.limit || 0;
      }
    }

    const totalDebt = loanDebt + cardDebt + kmhDebt;
    const netWorth = assets - totalDebt;
    return {
      assets,
      loanDebt,
      cardDebt,
      kmhDebt,
      totalDebt,
      netWorth,
      totalCardLimit,
      totalKmhLimit,
    };
  }, [products]);

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    let debtPaid = 0;
    const expenseByCategory: Record<string, number> = {};

    for (const tx of monthTransactions) {
      if (tx.kind === 'income') {
        income += tx.amount;
      } else if (tx.kind === 'expense') {
        expense += tx.amount;
        expenseByCategory[tx.category] = (expenseByCategory[tx.category] || 0) + tx.amount;
      } else if (tx.kind === 'debt_payment') {
        debtPaid += tx.amount;
      }
    }

    const slices = Object.entries(expenseByCategory)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);

    const netFlow = income - expense - debtPaid;
    return { income, expense, debtPaid, netFlow, expenseByCategory, slices };
  }, [monthTransactions]);

  const handleUpdateNotificationSettings = async (enabled: boolean, remindDays: number) => {
    setNotificationsEnabled(enabled);
    setDefaultRemindDaysBefore(remindDays);
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    try {
      await setDoc(
        doc(db, 'userSettings', activeUser.uid),
        {
          ownerId: activeUser.uid,
          theme,
          currency,
          monthlyIncomeTarget,
          notificationsEnabled: enabled,
          defaultRemindDaysBefore: remindDays,
          displayName: (activeUser.displayName || '').slice(0, 100),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err) {
      setErrorBanner('Bildirim ayarları kaydedilirken hata oluştu.');
      handleFirestoreError(err, OperationType.WRITE, `userSettings/${activeUser.uid}`);
    }
  };

  const handleSaveRecurring = async (values: RecurringPaymentFormValues) => {
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    setSaving(true);
    setErrorBanner(null);
    const nowIso = new Date().toISOString();

    const payload: Record<string, unknown> = {
      ownerId: activeUser.uid,
      title: values.title,
      category: values.category,
      amount: values.amount,
      currency: values.currency,
      dueDay: values.dueDay,
      remindDaysBefore: values.remindDaysBefore,
      isActive: values.isActive,
      updatedAt: nowIso,
    };
    if (values.productId) payload.productId = values.productId;
    if (values.bankId) payload.bankId = values.bankId;
    if (values.notes) payload.notes = values.notes;

    try {
      if (editingRecurring) {
        await updateDoc(doc(db, 'recurringPayments', editingRecurring.id), payload);
      } else {
        await addDoc(collection(db, 'recurringPayments'), {
          ...payload,
          createdAt: nowIso,
        });
      }
      setRecurringModalOpen(false);
      setEditingRecurring(null);
    } catch (err) {
      setErrorBanner('Sabit ödeme hatırlatıcısı kaydedilirken hata oluştu.');
      handleFirestoreError(err, OperationType.WRITE, 'recurringPayments');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecurring = async (item: RecurringPayment) => {
    if (!window.confirm(`"${item.title}" hatırlatıcısını silmek istiyor musunuz?`)) return;
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    try {
      await deleteDoc(doc(db, 'recurringPayments', item.id));
    } catch (err) {
      setErrorBanner('Sabit ödeme silinirken hata oluştu.');
      handleFirestoreError(err, OperationType.DELETE, `recurringPayments/${item.id}`);
    }
  };

  const handleToggleRecurringActive = async (item: RecurringPayment) => {
    const activeUser = await requireUserForSave();
    if (!activeUser) return;
    try {
      await updateDoc(doc(db, 'recurringPayments', item.id), {
        isActive: !item.isActive,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorBanner('Hatırlatıcı durumu güncellenemedi.');
      handleFirestoreError(err, OperationType.UPDATE, `recurringPayments/${item.id}`);
    }
  };

  const unifiedReminders = useMemo(
    () =>
      buildUnifiedReminders(
        products,
        recurringPayments,
        banks,
        transactions,
        defaultRemindDaysBefore
      ),
    [products, recurringPayments, banks, transactions, defaultRemindDaysBefore]
  );

  const dueAlerts = useMemo(
    () => unifiedReminders.filter((r) => r.isDueAlert && !r.isPaidThisMonth),
    [unifiedReminders]
  );

  // Automatic 1-day-before device notification dispatch (on load, data change, tab return, and every 30 min)
  useEffect(() => {
    if (!user || !notificationsEnabled || dueAlerts.length === 0) return;

    const triggerCheck = () => {
      void dispatchDueNotifications(unifiedReminders, notificationsEnabled);
    };

    triggerCheck();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerCheck();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(triggerCheck, 30 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [user, notificationsEnabled, unifiedReminders, dueAlerts.length]);

  const handlePayReminder = (item: UnifiedPaymentReminder) => {
    if (item.product) {
      openQuickPay(item.product);
      return;
    }
    if (item.recurring) {
      const mappedCategory =
        item.recurring.category === 'Kira' || item.recurring.category === 'Aidat'
          ? 'Kira & Aidat'
          : item.recurring.category.includes('Fatura') ||
            item.recurring.category === 'İnternet & Telefon'
          ? 'Faturalar'
          : item.recurring.category === 'Eğitim / Okul'
          ? 'Eğitim'
          : item.recurring.category === 'Abonelik'
          ? 'Eğlence & Abonelik'
          : 'Diğer';
      setTxModalDefaults({
        kind: 'expense',
        amount: item.recurring.amount,
        title: item.recurring.title,
        category: mappedCategory,
        productId: item.recurring.productId,
        recurringId: item.recurring.id,
      });
      setTxModalOpen(true);
    }
  };

  const bankSummaryList = useMemo(() => {
    return banks.map((b) => {
      const bankProducts = products.filter((p) => p.bankId === b.id);
      const assets = bankProducts
        .filter((p) => p.type === 'account')
        .reduce((acc, p) => acc + p.balance, 0);
      const debts = bankProducts
        .filter((p) => p.type !== 'account')
        .reduce((acc, p) => acc + p.balance, 0);
      return {
        ...b,
        products: bankProducts,
        assets,
        debts,
      };
    });
  }, [banks, products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (productTypeFilter !== 'all' && p.type !== productTypeFilter) return false;
      if (bankFilter !== 'all' && p.bankId !== bankFilter) return false;
      return true;
    });
  }, [products, productTypeFilter, bankFilter]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return monthTransactions.filter((t) => {
      if (txKindFilter !== 'all' && t.kind !== txKindFilter) return false;
      if (bankFilter !== 'all' && t.bankId !== bankFilter) return false;
      if (q) {
        const hay = `${t.title} ${t.category} ${t.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthTransactions, txKindFilter, bankFilter, txSearch]);

  const monthBudgetLimits = useMemo(
    () => budgetLimits.filter((b) => b.month === selectedMonth),
    [budgetLimits, selectedMonth]
  );

  const openQuickPay = (p: FinancialProduct) => {
    const suggested =
      p.type === 'loan' && p.monthlyInstallment
        ? Math.min(p.monthlyInstallment, p.balance)
        : p.balance;
    setTxModalDefaults({
      kind: 'debt_payment',
      targetProductId: p.id,
      amount: suggested,
      title: `${p.name} Ödemesi`,
    });
    setTxModalOpen(true);
  };

  const openAddProduct = (bankId?: string, type: ProductType = 'account') => {
    if (banks.length === 0) {
      setEditingBank(null);
      setBankModalOpen(true);
      return;
    }
    setEditingProduct(null);
    setProductModalBankId(bankId || banks[0]?.id);
    setProductModalType(type);
    setProductModalOpen(true);
  };

  const copyIban = async (id: string, iban: string) => {
    try {
      await navigator.clipboard.writeText(iban);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const [refreshing, setRefreshing] = useState(false);

  const handleRefreshApp = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch {
      // Ignore cache/SW errors in restricted contexts
    } finally {
      window.location.reload();
    }
  };

  const currentTabTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Kişisel Bütçe';

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Ana Menü">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Wallet size={20} />
          </div>
          <div>
            <div className="brand-title">Kişisel Bütçe</div>
            <div className="brand-sub">Banka, Kredi, Kart & KMH</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const count =
              item.id === 'banks'
                ? banks.length
                : item.id === 'products'
                ? products.length
                : item.id === 'transactions'
                ? monthTransactions.length
                : item.id === 'budgets'
                ? monthBudgetLimits.length
                : item.id === 'reminders'
                ? dueAlerts.length
                : null;
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                type="button"
                className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
                {count !== null && count > 0 && <span className="nav-count">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sync-card">
            <span className={`sync-dot ${user && syncReady ? 'synced' : ''}`} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {user ? (syncReady ? 'Canlı Senkronize' : 'Eşitleniyor...') : 'Çevrimdışı Önizleme'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {user ? 'Masaüstü & Mobil aynı veritabanı' : 'Eşitlemek için giriş yapın'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn"
            style={{ width: '100%' }}
            onClick={() => setInstallModalOpen(true)}
          >
            <Download size={15} />
            Telefona / PC’ye Kur
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <div className="mobile-brand-mark">
              <Wallet size={17} />
            </div>
            <h1 className="page-title">{currentTabTitle}</h1>
          </div>

          <div className="topbar-actions">
            <button
              id="quick-add-tx-btn"
              type="button"
              className="btn btn-primary hide-mobile"
              onClick={() => {
                setTxModalDefaults({ kind: 'expense' });
                setTxModalOpen(true);
              }}
            >
              <Plus size={16} />
              İşlem Ekle
            </button>

            <button
              id="notifications-bell-btn"
              type="button"
              className="icon-btn bell-btn"
              title="Ödeme Hatırlatıcıları ve Bildirimler"
              aria-label="Ödeme Hatırlatıcıları ve Bildirimler"
              onClick={() => setActiveTab('reminders')}
            >
              {dueAlerts.length > 0 ? <BellRing size={17} className="text-warning" /> : <Bell size={17} />}
              {dueAlerts.length > 0 && <span className="bell-badge">{dueAlerts.length}</span>}
            </button>

            <button
              id="refresh-app-btn"
              type="button"
              className="icon-btn"
              title="Sayfayı ve Verileri Yenile"
              aria-label="Sayfayı ve Verileri Yenile"
              disabled={refreshing}
              onClick={handleRefreshApp}
            >
              <RefreshCw size={16} className={refreshing ? 'spinning' : ''} />
            </button>

            <button
              id="install-app-btn"
              type="button"
              className="icon-btn"
              title="Telefona / Bilgisayara Yükle"
              aria-label="Telefona veya Bilgisayara Yükle"
              onClick={() => setInstallModalOpen(true)}
            >
              <Download size={17} />
            </button>

            <button
              id="theme-toggle-btn"
              type="button"
              className="icon-btn"
              title={theme === 'dark' ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
              aria-label={theme === 'dark' ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
              onClick={handleToggleTheme}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {authReady &&
              (user ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div className="user-chip hide-mobile" title={user.email || ''}>
                    {user.photoURL ? (
                      <img src={user.photoURL} alt="" className="user-avatar" />
                    ) : (
                      <span className="user-avatar">
                        {(user.displayName || user.email || 'K')[0].toUpperCase()}
                      </span>
                    )}
                    <span>{user.displayName?.split(' ')[0] || 'Hesabım'}</span>
                  </div>
                  <button
                    id="signout-btn"
                    type="button"
                    className="icon-btn"
                    title="Çıkış Yap"
                    aria-label="Çıkış Yap"
                    onClick={() => signOutUser()}
                  >
                    <LogOut size={16} />
                  </button>
                </div>
              ) : (
                <button id="signin-btn" type="button" className="btn" onClick={handleSignIn}>
                  <LogIn size={15} />
                  <span>Giriş Yap</span>
                </button>
              ))}
          </div>
        </header>

        <main className="content-container">
          {/* Error Banner */}
          {errorBanner && (
            <div className="banner banner-error" role="alert">
              <div className="banner-info">
                <ShieldAlert size={18} />
                <div>
                  <div className="banner-title">{errorBanner}</div>
                  {showBrowserSignInFallback && (
                    <div style={{ marginTop: 4 }}>
                      <a
                        href={getStandaloneSignInUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'inherit', textDecoration: 'underline', fontWeight: 700 }}
                      >
                        Tarayıcıda Aç ve Giriş Yap
                      </a>
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setErrorBanner(null)}
              >
                Kapat
              </button>
            </div>
          )}

          {/* Urgent 1-Day-Before / Today Payment Alert Banner */}
          {dueAlerts.length > 0 && activeTab !== 'reminders' && (
            <div className="banner banner-reminder no-print" role="status">
              <div className="banner-info">
                <div className="banner-icon">
                  <BellRing size={18} />
                </div>
                <div>
                  <h2 className="banner-title">
                    {dueAlerts.length === 1
                      ? `${dueAlerts[0].daysLeft === 0 ? 'Bugün Ödeme Günü' : dueAlerts[0].daysLeft === 1 ? 'Yarın Ödeme Günü' : `${dueAlerts[0].daysLeft} Gün Kaldı`}: ${dueAlerts[0].title}`
                      : `${dueAlerts.length} Yaklaşan Ödemeniz Var`}
                  </h2>
                  <p className="banner-desc">
                    {dueAlerts
                      .slice(0, 3)
                      .map(
                        (a) =>
                          `${a.title} (${formatMoney(a.amount, a.currency)} — ${
                            a.daysLeft === 0 ? 'Bugün' : a.daysLeft === 1 ? 'Yarın' : `${a.daysLeft} gün`
                          })`
                      )
                      .join(' • ')}
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {dueAlerts.length === 1 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handlePayReminder(dueAlerts[0])}
                  >
                    Hemen Öde
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setActiveTab('reminders')}
                >
                  Tüm Hatırlatıcılar →
                </button>
              </div>
            </div>
          )}

          {/* Unauthenticated Welcome & Cross-Device Sync Banner (No Login Wall) */}
          {authReady && !user && (
            <div className="banner">
              <div className="banner-info">
                <div className="banner-icon">
                  <RefreshCw size={18} />
                </div>
                <div>
                  <h2 className="banner-title">
                    Bilgisayar ve Telefonunuzda Canlı Senkronizasyon
                  </h2>
                  <p className="banner-desc">
                    Bankalarınızı, hesaplarınızı, kredilerinizi, kredi kartlarınızı, KMH
                    limitlerinizi ve koyu/açık tema tercihinizi tüm cihazlarınızda eşitlemek için
                    Google ile giriş yapın. İlk kayıtta da giriş yapabilirsiniz.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={handleSignIn}>
                  <LogIn size={15} />
                  Google ile Giriş Yap
                </button>
                {showBrowserSignInFallback && (
                  <a
                    className="btn"
                    href={getStandaloneSignInUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Tarayıcıda Aç ve Giriş Yap
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Empty Signed-In Onboarding Strip */}
          {authReady && user && banks.length === 0 && (
            <div className="banner">
              <div className="banner-info">
                <div className="banner-icon">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h2 className="banner-title">Bütçe Panonuz Hazır</h2>
                  <p className="banner-desc">
                    İlk bankanızı manuel ekleyebilir veya tüm özellikleri görmek için tek tıkla
                    örnek banka, hesap, kredi, kredi kartı ve KMH verileri oluşturabilirsiniz.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  disabled={seeding}
                  onClick={handleSeedStarterData}
                >
                  <Sparkles size={15} />
                  {seeding ? 'Yükleniyor...' : 'Örnek Verilerle Başla'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingBank(null);
                    setBankModalOpen(true);
                  }}
                >
                  <Plus size={15} />
                  İlk Bankayı Ekle
                </button>
              </div>
            </div>
          )}

          {/* ==================== TAB 1: OVERVIEW ==================== */}
          {activeTab === 'overview' && (
            <>
              <div className="toolbar">
                <div className="month-switcher">
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    style={{ border: 'none' }}
                    aria-label="Önceki Ay"
                    onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="month-label">{formatMonthLabel(selectedMonth)}</span>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    style={{ border: 'none' }}
                    aria-label="Sonraki Ay"
                    onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                <div className="filter-controls">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setEditingBank(null);
                      setBankModalOpen(true);
                    }}
                  >
                    <Building2 size={14} />
                    Banka Ekle
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => openAddProduct(undefined, 'account')}
                  >
                    <CreditCard size={14} />
                    Hesap / Ürün Ekle
                  </button>
                </div>
              </div>

              {/* 4 KPI Summary Cards */}
              <section className="kpi-grid" aria-label="Finansal Özet">
                <article className="kpi-card">
                  <div className="kpi-header">
                    <span className="kpi-label">Net Varlık Durumu</span>
                    <span className="kpi-icon cobalt">
                      <Landmark size={16} />
                    </span>
                  </div>
                  <div
                    className={`kpi-value mono ${
                      totals.netWorth >= 0 ? 'text-positive' : 'text-danger'
                    }`}
                  >
                    {formatMoney(totals.netWorth, currency)}
                  </div>
                  <div className="kpi-sub">
                    <span>{banks.length} banka</span>
                    <span>•</span>
                    <span>{products.length} ürün</span>
                  </div>
                </article>

                <article className="kpi-card">
                  <div className="kpi-header">
                    <span className="kpi-label">Toplam Hesap Varlığı</span>
                    <span className="kpi-icon emerald">
                      <TrendingUp size={16} />
                    </span>
                  </div>
                  <div className="kpi-value mono text-positive">
                    {formatMoney(totals.assets, currency)}
                  </div>
                  <div className="kpi-sub">
                    <span>
                      {products.filter((p) => p.type === 'account').length} vadesiz/vadeli hesap
                    </span>
                    {totals.totalKmhLimit > 0 && (
                      <>
                        <span>•</span>
                        <span>
                          KMH dahil:{' '}
                          <strong className="mono" style={{ color: 'var(--text-primary)' }}>
                            {formatMoney(
                              totals.assets + Math.max(0, totals.totalKmhLimit - totals.kmhDebt),
                              currency
                            )}
                          </strong>
                        </span>
                      </>
                    )}
                  </div>
                </article>

                <article className="kpi-card">
                  <div className="kpi-header">
                    <span className="kpi-label">Toplam Borç</span>
                    <span className="kpi-icon crimson">
                      <TrendingDown size={16} />
                    </span>
                  </div>
                  <div className="kpi-value mono text-danger">
                    {formatMoney(totals.totalDebt, currency)}
                  </div>
                  <div className="kpi-sub">
                    <span>Kredi: {formatMoney(totals.loanDebt, currency)}</span>
                    <span>•</span>
                    <span>Kart: {formatMoney(totals.cardDebt, currency)}</span>
                    <span>•</span>
                    <span>KMH: {formatMoney(totals.kmhDebt, currency)}</span>
                  </div>
                </article>

                <article className="kpi-card">
                  <div className="kpi-header">
                    <span className="kpi-label">Aylık Nakit Akışı</span>
                    <span className="kpi-icon amber">
                      <ArrowLeftRight size={16} />
                    </span>
                  </div>
                  <div
                    className={`kpi-value mono ${
                      monthStats.netFlow >= 0 ? 'text-positive' : 'text-danger'
                    }`}
                  >
                    {monthStats.netFlow >= 0 ? '+' : ''}
                    {formatMoney(monthStats.netFlow, currency)}
                  </div>
                  <div className="kpi-sub">
                    <span className="text-positive">
                      Gelir: {formatMoney(monthStats.income, currency)}
                    </span>
                    <span>•</span>
                    <span className="text-danger">
                      Gider: {formatMoney(monthStats.expense + monthStats.debtPaid, currency)}
                    </span>
                  </div>
                </article>
              </section>

              {/* Charts + Upcoming Payments */}
              <div className="grid-main-side">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Aylık Gider Dağılımı</h2>
                      <p className="panel-subtitle">{formatMonthLabel(selectedMonth)}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setActiveTab('budgets')}
                    >
                      Bütçe Planı →
                    </button>
                  </div>
                  <div className="panel-body">
                    <CategoryDonutChart
                      slices={monthStats.slices}
                      total={monthStats.expense}
                      currency={currency}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Yaklaşan Ödemeler</h2>
                      <p className="panel-subtitle">Kredi, kart, KMH, kira, aidat ve faturalar</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setActiveTab('reminders')}
                    >
                      Hatırlatıcılar →
                    </button>
                  </div>
                  <div className="panel-body">
                    {unifiedReminders.filter((r) => !r.isPaidThisMonth).length === 0 ? (
                      <div className="empty-state" style={{ padding: '18px 8px' }}>
                        <p className="empty-desc">
                          Yaklaşan kredi, kredi kartı, KMH, kira veya aidat ödemeniz bulunmuyor.
                        </p>
                      </div>
                    ) : (
                      unifiedReminders
                        .filter((r) => !r.isPaidThisMonth)
                        .slice(0, 5)
                        .map((item) => (
                          <div
                            key={item.id}
                            className={`due-row ${item.isDueAlert ? 'due-row-alert' : ''}`}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{item.title}</div>
                              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                                {item.sourceLabel} • {item.subtitle}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                              <div style={{ textAlign: 'right' }}>
                                <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
                                  {formatMoney(item.amount, item.currency)}
                                </div>
                                <span
                                  className={`due-pill ${
                                    item.daysLeft <= 1
                                      ? 'urgent'
                                      : item.daysLeft <= 5
                                      ? 'soon'
                                      : 'normal'
                                  }`}
                                >
                                  {item.daysLeft === 0
                                    ? 'Bugün'
                                    : item.daysLeft === 1
                                    ? 'Yarın'
                                    : `${item.daysLeft} gün`}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => handlePayReminder(item)}
                              >
                                Öde
                              </button>
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </section>
              </div>

              {/* Bank Breakdown + Recent Transactions */}
              <div className="grid-2">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Banka Bazlı Varlık & Borç</h2>
                      <p className="panel-subtitle">Tüm bankalarınızdaki net pozisyon</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setActiveTab('banks')}
                    >
                      Tüm Bankalar →
                    </button>
                  </div>
                  <div className="panel-body">
                    <BankComparisonBars items={bankSummaryList} currency={currency} />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Son İşlemler</h2>
                      <p className="panel-subtitle">{formatMonthLabel(selectedMonth)}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setActiveTab('transactions')}
                    >
                      Tümü →
                    </button>
                  </div>
                  {monthTransactions.length === 0 ? (
                    <div className="empty-state">
                      <p className="empty-desc">Bu ay henüz işlem eklenmedi.</p>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setTxModalDefaults({ kind: 'expense' });
                          setTxModalOpen(true);
                        }}
                      >
                        <Plus size={14} />
                        İlk İşlemi Ekle
                      </button>
                    </div>
                  ) : (
                    <div className="tx-list">
                      {monthTransactions.slice(0, 6).map((tx) => {
                        const prod = tx.productId ? productMap.get(tx.productId) : null;
                        return (
                          <div key={tx.id} className="tx-row">
                            <div className="tx-left">
                              <span className={`tx-icon ${tx.kind}`}>
                                {tx.kind === 'income' ? (
                                  <ArrowDownLeft size={16} />
                                ) : tx.kind === 'transfer' ? (
                                  <ArrowLeftRight size={16} />
                                ) : (
                                  <ArrowUpRight size={16} />
                                )}
                              </span>
                              <div className="tx-main">
                                <div className="tx-title">{tx.title}</div>
                                <div className="tx-meta">
                                  <span>{tx.category}</span>
                                  <span>•</span>
                                  <span>{formatDateTR(tx.date)}</span>
                                  {prod && (
                                    <>
                                      <span>•</span>
                                      <span>{prod.name}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div
                              className={`tx-amount mono ${
                                tx.kind === 'income'
                                  ? 'text-positive'
                                  : tx.kind === 'transfer'
                                  ? 'text-info'
                                  : 'text-danger'
                              }`}
                            >
                              {tx.kind === 'income' ? '+' : tx.kind === 'transfer' ? '' : '-'}
                              {formatMoney(tx.amount, currency)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* ==================== TAB 2: BANKS ==================== */}
          {activeTab === 'banks' && (
            <>
              <div className="toolbar">
                <div>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    Kayıtlı Bankalar ({banks.length})
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                    Her bankanın altına vadesiz/vadeli hesap, kredi, kredi kartı ve KMH hesabı
                    ekleyebilirsiniz.
                  </p>
                </div>
                <button
                  id="add-bank-btn"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingBank(null);
                    setBankModalOpen(true);
                  }}
                >
                  <Plus size={16} />
                  Banka Ekle
                </button>
              </div>

              {bankSummaryList.length === 0 ? (
                <div className="panel">
                  <div className="empty-state">
                    <div className="empty-icon">
                      <Building2 size={24} />
                    </div>
                    <h3 className="empty-title">Henüz banka eklemediniz</h3>
                    <p className="empty-desc">
                      Ziraat, Garanti BBVA, İş Bankası, Yapı Kredi, Akbank veya kendi özel
                      bankalarınızı ekleyip hesap, kredi, kart ve KMH ürünlerinizi tek yerden takip
                      edin.
                    </p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setEditingBank(null);
                          setBankModalOpen(true);
                        }}
                      >
                        <Plus size={15} />
                        Banka Ekle
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={seeding}
                        onClick={handleSeedStarterData}
                      >
                        <Sparkles size={15} />
                        Örnek Verilerle Başla
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bank-grid">
                  {bankSummaryList.map((bank) => (
                    <article key={bank.id} className="bank-card">
                      <div className="bank-card-header">
                        <div className="bank-identity">
                          <span
                            className="bank-avatar"
                            style={{ backgroundColor: bank.brandColor }}
                          >
                            {bank.shortCode}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <h3 className="bank-name">{bank.name}</h3>
                            <p className="bank-meta">
                              {bank.products.length} ürün
                              {bank.notes ? ` • ${bank.notes}` : ''}
                            </p>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            aria-label={`${bank.name} düzenle`}
                            onClick={() => {
                              setEditingBank(bank);
                              setBankModalOpen(true);
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            aria-label={`${bank.name} sil`}
                            onClick={() => handleDeleteBank(bank)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="bank-summary-strip">
                        <div className="bank-summary-cell">
                          <span className="bank-summary-label">Toplam Hesap</span>
                          <span className="bank-summary-val mono text-positive">
                            {formatMoney(bank.assets, currency)}
                          </span>
                        </div>
                        <div className="bank-summary-cell">
                          <span className="bank-summary-label">Toplam Borç</span>
                          <span className="bank-summary-val mono text-danger">
                            {formatMoney(bank.debts, currency)}
                          </span>
                        </div>
                      </div>

                      <div className="bank-products-list">
                        {bank.products.length === 0 ? (
                          <div
                            style={{
                              fontSize: 12.5,
                              color: 'var(--text-muted)',
                              padding: '10px 4px',
                            }}
                          >
                            Bu bankaya henüz hesap, kredi, kart veya KMH eklenmedi.
                          </div>
                        ) : (
                          bank.products.map((prod) => {
                            const isVadesiz =
                              prod.type === 'account' &&
                              (!prod.accountSubType || prod.accountSubType === 'vadesiz');
                            const bankKmhs = isVadesiz
                              ? bank.products.filter(
                                  (k) => k.type === 'kmh' && k.currency === prod.currency
                                )
                              : [];
                            const kmhAvail = bankKmhs.reduce(
                              (sum, k) => sum + Math.max(0, (k.limit || 0) - k.balance),
                              0
                            );
                            const kmhUsed = bankKmhs.reduce((sum, k) => sum + k.balance, 0);

                            return (
                              <div key={prod.id} className="bank-product-row">
                                <div style={{ minWidth: 0 }}>
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 6,
                                      flexWrap: 'wrap',
                                    }}
                                  >
                                    <span className={`badge badge-${prod.type}`}>
                                      {PRODUCT_TYPE_LABELS[prod.type]}
                                    </span>
                                    <span style={{ fontSize: 13, fontWeight: 600 }}>
                                      {prod.name}
                                    </span>
                                  </div>
                                  {bankKmhs.length > 0 && (
                                    <div
                                      style={{
                                        fontSize: 11.5,
                                        color: 'var(--text-muted)',
                                        marginTop: 3,
                                      }}
                                    >
                                      KMH dahil:{' '}
                                      <strong className="mono" style={{ color: 'var(--text-secondary)' }}>
                                        {formatMoney(prod.balance + kmhAvail, prod.currency)}
                                      </strong>
                                      {kmhUsed > 0 && (
                                        <>
                                          {' '}
                                          • KMH borcu:{' '}
                                          <span className="mono text-warning">
                                            {formatMoney(kmhUsed, prod.currency)}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div
                                  className={`mono ${
                                    prod.type === 'account' ? 'text-positive' : 'text-danger'
                                  }`}
                                  style={{ fontSize: 13, fontWeight: 700, flexShrink: 0 }}
                                >
                                  {formatMoney(prod.balance, prod.currency)}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="bank-card-footer">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openAddProduct(bank.id, 'account')}
                        >
                          <Plus size={13} />
                          Hesap / Kredi / Kart / KMH Ekle
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            setBankFilter(bank.id);
                            setProductTypeFilter('all');
                            setActiveTab('products');
                          }}
                        >
                          Detaylar →
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ==================== TAB 3: PRODUCTS (HESAP / KREDİ / KART / KMH) ==================== */}
          {activeTab === 'products' && (
            <>
              <div className="toolbar">
                <div className="tab-group" role="tablist" aria-label="Ürün türü filtresi">
                  {(
                    [
                      ['all', 'Tümü'],
                      ['account', 'Hesaplar'],
                      ['loan', 'Krediler'],
                      ['credit_card', 'Kredi Kartları'],
                      ['kmh', 'KMH Hesapları'],
                    ] as ['all' | ProductType, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      role="tab"
                      aria-selected={productTypeFilter === val}
                      className={`tab-btn ${productTypeFilter === val ? 'active' : ''}`}
                      onClick={() => setProductTypeFilter(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="filter-controls">
                  <select
                    className="select"
                    aria-label="Bankaya göre filtrele"
                    value={bankFilter}
                    onChange={(e) => setBankFilter(e.target.value)}
                  >
                    <option value="all">Tüm Bankalar</option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>

                  <button
                    id="add-product-btn"
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      openAddProduct(
                        bankFilter !== 'all' ? bankFilter : undefined,
                        productTypeFilter !== 'all' ? productTypeFilter : 'account'
                      )
                    }
                  >
                    <Plus size={16} />
                    Ürün Ekle
                  </button>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="panel">
                  <div className="empty-state">
                    <div className="empty-icon">
                      <CreditCard size={24} />
                    </div>
                    <h3 className="empty-title">Gösterilecek ürün bulunamadı</h3>
                    <p className="empty-desc">
                      {banks.length === 0
                        ? 'Önce bir banka ekleyin, ardından vadesiz/vadeli hesap, kredi, kredi kartı ve KMH hesabı tanımlayın.'
                        : 'Seçili filtreye uygun kayıt yok. Yeni bir hesap, kredi, kredi kartı veya KMH ekleyebilirsiniz.'}
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        openAddProduct(
                          bankFilter !== 'all' ? bankFilter : undefined,
                          productTypeFilter !== 'all' ? productTypeFilter : 'account'
                        )
                      }
                    >
                      <Plus size={15} />
                      {banks.length === 0 ? 'Önce Banka Ekle' : 'Yeni Ürün Ekle'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="product-grid">
                  {filteredProducts.map((p) => {
                    const bank = bankMap.get(p.bankId);
                    const isVadesizAccount =
                      p.type === 'account' &&
                      (!p.accountSubType || p.accountSubType === 'vadesiz');
                    const linkedKmhs = isVadesizAccount
                      ? products.filter(
                          (k) =>
                            k.type === 'kmh' &&
                            k.bankId === p.bankId &&
                            k.currency === p.currency
                        )
                      : [];
                    const linkedKmhLimit = linkedKmhs.reduce((s, k) => s + (k.limit || 0), 0);
                    const linkedKmhUsed = linkedKmhs.reduce((s, k) => s + k.balance, 0);
                    const linkedKmhAvail = linkedKmhs.reduce(
                      (s, k) => s + Math.max(0, (k.limit || 0) - k.balance),
                      0
                    );
                    const limitUsagePct =
                      p.limit && p.limit > 0
                        ? Math.min(100, Math.round((p.balance / p.limit) * 100))
                        : 0;
                    const loanProgressPct =
                      p.totalInstallments && p.totalInstallments > 0
                        ? Math.min(
                            100,
                            Math.round(((p.paidInstallments || 0) / p.totalInstallments) * 100)
                          )
                        : 0;
                    const kmhMonthlyInterest =
                      p.type === 'kmh' && p.interestRate
                        ? estimateKmhMonthlyCost(p.balance, p.interestRate)
                        : 0;

                    return (
                      <article key={p.id} className="product-card">
                        <div className="product-top">
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span className={`badge badge-${p.type}`}>
                                {PRODUCT_TYPE_LABELS[p.type]}
                              </span>
                              {p.type === 'account' && p.accountSubType && (
                                <span className="badge badge-neutral">
                                  {ACCOUNT_SUBTYPE_LABELS[p.accountSubType]}
                                </span>
                              )}
                              {p.type === 'loan' && p.loanSubType && (
                                <span className="badge badge-neutral">
                                  {LOAN_SUBTYPE_LABELS[p.loanSubType]}
                                </span>
                              )}
                              {p.lastFourDigits && (
                                <span className="badge badge-neutral mono">
                                  •••• {p.lastFourDigits}
                                </span>
                              )}
                            </div>
                            <h3 className="product-title" style={{ marginTop: 8 }}>
                              {p.name}
                            </h3>
                            <div className="product-bank-line">
                              {bank && (
                                <span
                                  className="preset-dot"
                                  style={{ backgroundColor: bank.brandColor }}
                                />
                              )}
                              <span>{bank?.name || 'Banka'}</span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              className="icon-btn icon-btn-sm"
                              aria-label={`${p.name} düzenle`}
                              onClick={() => {
                                setEditingProduct(p);
                                setProductModalOpen(true);
                              }}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn icon-btn-sm"
                              aria-label={`${p.name} sil`}
                              onClick={() => handleDeleteProduct(p)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>
                            {p.type === 'account'
                              ? 'Güncel Bakiye'
                              : p.type === 'credit_card'
                              ? 'Güncel Kart Borcu'
                              : p.type === 'loan'
                              ? 'Kalan Kredi Borcu'
                              : 'Kullanılan KMH Borcu'}
                          </div>
                          <div
                            className={`product-amount mono ${
                              p.type === 'account' ? 'text-positive' : 'text-danger'
                            }`}
                          >
                            {formatMoney(p.balance, p.currency)}
                          </div>
                        </div>

                        {/* Linked KMH Breakdown on Vadesiz Accounts */}
                        {linkedKmhs.length > 0 && (
                          <div className="kmh-linked-box">
                            <div className="kmh-linked-header">
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                                KMH Dahil Kullanılabilir
                              </span>
                              <span className="mono text-positive" style={{ fontSize: 14.5, fontWeight: 800 }}>
                                {formatMoney(p.balance + linkedKmhAvail, p.currency)}
                              </span>
                            </div>
                            <div className="kmh-linked-grid">
                              <div className="stat-item">
                                <span className="stat-label">Kalan KMH Limiti</span>
                                <span className="stat-val mono">
                                  {formatMoney(linkedKmhAvail, p.currency)}
                                </span>
                              </div>
                              <div className="stat-item">
                                <span className="stat-label">Kullanılan KMH (Borç)</span>
                                <span
                                  className={`stat-val mono ${
                                    linkedKmhUsed > 0 ? 'text-warning' : ''
                                  }`}
                                >
                                  {formatMoney(linkedKmhUsed, p.currency)}
                                </span>
                              </div>
                              <div className="stat-item">
                                <span className="stat-label">Toplam KMH Limiti</span>
                                <span className="stat-val mono">
                                  {formatMoney(linkedKmhLimit, p.currency)}
                                </span>
                              </div>
                              <div className="stat-item">
                                <span className="stat-label">Net Bakiye (KMH Düşülmüş)</span>
                                <span
                                  className={`stat-val mono ${
                                    p.balance - linkedKmhUsed >= 0 ? 'text-positive' : 'text-danger'
                                  }`}
                                >
                                  {formatMoney(p.balance - linkedKmhUsed, p.currency)}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Credit Card & KMH Limit Usage Bar */}
                        {(p.type === 'credit_card' || p.type === 'kmh') && (p.limit || 0) > 0 && (
                          <div className="progress-wrap">
                            <div className="progress-labels">
                              <span>Limit Kullanımı (%{limitUsagePct})</span>
                              <span className="mono">
                                Kalan: {formatMoney(Math.max(0, (p.limit || 0) - p.balance), p.currency)}
                              </span>
                            </div>
                            <div className="progress-track">
                              <div
                                className={`progress-fill ${
                                  limitUsagePct >= 85
                                    ? 'crimson'
                                    : limitUsagePct >= 60
                                    ? 'amber'
                                    : p.type === 'kmh'
                                    ? 'amber'
                                    : 'cobalt'
                                }`}
                                style={{ width: `${limitUsagePct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Loan Installment Progress Bar */}
                        {p.type === 'loan' && (p.totalInstallments || 0) > 0 && (
                          <div className="progress-wrap">
                            <div className="progress-labels">
                              <span>
                                Taksit: {p.paidInstallments || 0} / {p.totalInstallments}
                              </span>
                              <span>%{loanProgressPct} ödendi</span>
                            </div>
                            <div className="progress-track">
                              <div
                                className="progress-fill emerald"
                                style={{ width: `${loanProgressPct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Type-Specific Details Grid */}
                        <div className="product-stats">
                          {p.type === 'account' && p.iban && (
                            <div className="stat-item" style={{ gridColumn: '1 / -1' }}>
                              <span className="stat-label">IBAN</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span className="stat-val mono" style={{ fontSize: 12 }}>
                                  {p.iban}
                                </span>
                                <button
                                  type="button"
                                  className="icon-btn icon-btn-sm"
                                  style={{ width: 24, height: 24 }}
                                  aria-label="IBAN Kopyala"
                                  onClick={() => copyIban(p.id, p.iban!)}
                                >
                                  {copiedId === p.id ? <Check size={12} /> : <Copy size={12} />}
                                </button>
                              </div>
                            </div>
                          )}

                          {p.type === 'credit_card' && (
                            <>
                              <div className="stat-item">
                                <span className="stat-label">Toplam Limit</span>
                                <span className="stat-val mono">
                                  {formatMoney(p.limit || 0, p.currency)}
                                </span>
                              </div>
                              <div className="stat-item">
                                <span className="stat-label">Kesim / Son Ödeme</span>
                                <span className="stat-val">
                                  Ayın {p.statementDay || '-'} / {p.dueDay || '-'}. günü
                                </span>
                              </div>
                            </>
                          )}

                          {p.type === 'loan' && (
                            <>
                              <div className="stat-item">
                                <span className="stat-label">Aylık Taksit</span>
                                <span className="stat-val mono">
                                  {formatMoney(p.monthlyInstallment || 0, p.currency)}
                                </span>
                              </div>
                              <div className="stat-item">
                                <span className="stat-label">Ödeme Günü / Faiz</span>
                                <span className="stat-val">
                                  Ayın {p.dueDay || '-'}. günü
                                  {p.interestRate ? ` • %${p.interestRate}` : ''}
                                </span>
                              </div>
                            </>
                          )}

                          {p.type === 'kmh' && (
                            <>
                              <div className="stat-item">
                                <span className="stat-label">KMH Limiti</span>
                                <span className="stat-val mono">
                                  {formatMoney(p.limit || 0, p.currency)}
                                </span>
                              </div>
                              <div className="stat-item">
                                <span className="stat-label">Tahmini Aylık Faiz (Vergi Dahil)</span>
                                <span className="stat-val mono text-warning">
                                  {p.interestRate
                                    ? `~${formatMoney(kmhMonthlyInterest, p.currency)} (%${p.interestRate})`
                                    : '-'}
                                </span>
                              </div>
                            </>
                          )}
                        </div>

                        <div className="product-actions">
                          {p.type === 'account' ? (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setTxModalDefaults({ kind: 'income' });
                                setTxModalOpen(true);
                              }}
                            >
                              <Plus size={13} />
                              Gelir / Gider Ekle
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={p.balance <= 0}
                              onClick={() => openQuickPay(p)}
                            >
                              {p.type === 'loan'
                                ? 'Taksit Öde'
                                : p.type === 'credit_card'
                                ? 'Kart Öde'
                                : 'KMH Öde'}
                            </button>
                          )}
                          {p.notes && (
                            <span
                              style={{
                                fontSize: 11.5,
                                color: 'var(--text-muted)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={p.notes}
                            >
                              {p.notes}
                            </span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ==================== TAB 4: TRANSACTIONS ==================== */}
          {activeTab === 'transactions' && (
            <>
              <div className="toolbar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div className="month-switcher">
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      style={{ border: 'none' }}
                      aria-label="Önceki Ay"
                      onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="month-label">{formatMonthLabel(selectedMonth)}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      style={{ border: 'none' }}
                      aria-label="Sonraki Ay"
                      onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <div className="tab-group">
                    {(
                      [
                        ['all', 'Tümü'],
                        ['expense', 'Gider'],
                        ['income', 'Gelir'],
                        ['debt_payment', 'Borç Ödemesi'],
                        ['transfer', 'Transfer'],
                      ] as ['all' | TransactionKind, string][]
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        className={`tab-btn ${txKindFilter === k ? 'active' : ''}`}
                        onClick={() => setTxKindFilter(k)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="filter-controls">
                  <input
                    className="input"
                    type="search"
                    placeholder="İşlem veya kategori ara..."
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    style={{ width: 200 }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setTxModalDefaults({ kind: 'expense' });
                      setTxModalOpen(true);
                    }}
                  >
                    <Plus size={16} />
                    Yeni İşlem
                  </button>
                </div>
              </div>

              <section className="panel">
                {filteredTransactions.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">
                      <Receipt size={24} />
                    </div>
                    <h3 className="empty-title">Bu dönemde işlem kaydı yok</h3>
                    <p className="empty-desc">
                      Gelir, gider, kredi/kart/KMH ödemesi veya hesap transferi eklediğinizde
                      ilgili banka bakiyeleriniz otomatik güncellenir.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setTxModalDefaults({ kind: 'expense' });
                        setTxModalOpen(true);
                      }}
                    >
                      <Plus size={15} />
                      İşlem Ekle
                    </button>
                  </div>
                ) : (
                  <div className="tx-list">
                    {filteredTransactions.map((tx) => {
                      const sourceProd = tx.productId ? productMap.get(tx.productId) : null;
                      const targetProd = tx.targetProductId
                        ? productMap.get(tx.targetProductId)
                        : null;
                      const bank = tx.bankId ? bankMap.get(tx.bankId) : null;

                      return (
                        <div key={tx.id} className="tx-row">
                          <div className="tx-left">
                            <span className={`tx-icon ${tx.kind}`}>
                              {tx.kind === 'income' ? (
                                <ArrowDownLeft size={16} />
                              ) : tx.kind === 'transfer' ? (
                                <ArrowLeftRight size={16} />
                              ) : (
                                <ArrowUpRight size={16} />
                              )}
                            </span>
                            <div className="tx-main">
                              <div className="tx-title">{tx.title}</div>
                              <div className="tx-meta">
                                <span>{tx.category}</span>
                                <span>•</span>
                                <span>{formatDateTR(tx.date)}</span>
                                {bank && (
                                  <>
                                    <span>•</span>
                                    <span>{bank.name}</span>
                                  </>
                                )}
                                {sourceProd && (
                                  <>
                                    <span>•</span>
                                    <span>{sourceProd.name}</span>
                                  </>
                                )}
                                {targetProd && (
                                  <>
                                    <span>→</span>
                                    <span>{targetProd.name}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="tx-right">
                            <div
                              className={`tx-amount mono ${
                                tx.kind === 'income'
                                  ? 'text-positive'
                                  : tx.kind === 'transfer'
                                  ? 'text-info'
                                  : 'text-danger'
                              }`}
                            >
                              {tx.kind === 'income' ? '+' : tx.kind === 'transfer' ? '' : '-'}
                              {formatMoney(tx.amount, currency)}
                            </div>
                            <button
                              type="button"
                              className="icon-btn icon-btn-sm"
                              aria-label="İşlemi sil"
                              onClick={() => handleDeleteTransaction(tx)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {/* ==================== TAB 5: BUDGETS ==================== */}
          {activeTab === 'budgets' && (
            <>
              <div className="toolbar">
                <div className="month-switcher">
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    style={{ border: 'none' }}
                    aria-label="Önceki Ay"
                    onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="month-label">{formatMonthLabel(selectedMonth)}</span>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    style={{ border: 'none' }}
                    aria-label="Sonraki Ay"
                    onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                <button
                  id="add-budget-limit-btn"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingBudget(null);
                    setBudgetModalOpen(true);
                  }}
                >
                  <Plus size={16} />
                  Kategori Limiti Ekle
                </button>
              </div>

              <div className="grid-2">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Aylık Kategori Limitleri</h2>
                      <p className="panel-subtitle">
                        Planlanan limitler ile gerçekleşen harcamalarınızın karşılaştırması
                      </p>
                    </div>
                  </div>
                  <div className="panel-body">
                    {monthBudgetLimits.length === 0 ? (
                      <div className="empty-state" style={{ padding: '20px 8px' }}>
                        <p className="empty-desc">
                          {formatMonthLabel(selectedMonth)} için henüz kategori bütçe limiti
                          belirlenmedi.
                        </p>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setEditingBudget(null);
                            setBudgetModalOpen(true);
                          }}
                        >
                          <Plus size={14} />
                          Limit Belirle
                        </button>
                      </div>
                    ) : (
                      monthBudgetLimits.map((lim) => {
                        const spent = monthStats.expenseByCategory[lim.category] || 0;
                        const pct = Math.min(100, Math.round((spent / lim.monthlyLimit) * 100));
                        const remaining = lim.monthlyLimit - spent;
                        return (
                          <div key={lim.id} className="due-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <strong style={{ fontSize: 14 }}>{lim.category}</strong>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
                                  {formatMoney(spent, currency)} /{' '}
                                  {formatMoney(lim.monthlyLimit, currency)}
                                </span>
                                <button
                                  type="button"
                                  className="icon-btn icon-btn-sm"
                                  aria-label={`${lim.category} düzenle`}
                                  onClick={() => {
                                    setEditingBudget(lim);
                                    setBudgetModalOpen(true);
                                  }}
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn icon-btn-sm"
                                  aria-label={`${lim.category} sil`}
                                  onClick={() => handleDeleteBudgetLimit(lim)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>

                            <div className="progress-track">
                              <div
                                className={`progress-fill ${
                                  pct >= 100 ? 'crimson' : pct >= 75 ? 'amber' : 'emerald'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: 12,
                                color: 'var(--text-muted)',
                              }}
                            >
                              <span>%{pct} kullanıldı</span>
                              <span className={remaining < 0 ? 'text-danger' : 'text-positive'}>
                                {remaining >= 0
                                  ? `Kalan: ${formatMoney(remaining, currency)}`
                                  : `Aşım: ${formatMoney(Math.abs(remaining), currency)}`}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Harcama Dağılımı</h2>
                      <p className="panel-subtitle">{formatMonthLabel(selectedMonth)}</p>
                    </div>
                  </div>
                  <div className="panel-body">
                    <CategoryDonutChart
                      slices={monthStats.slices}
                      total={monthStats.expense}
                      currency={currency}
                    />
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ==================== TAB 6: REPORTS ==================== */}
          {activeTab === 'reports' && (
            <ReportsView
              banks={banks}
              products={products}
              transactions={transactions}
              budgetLimits={budgetLimits}
              selectedMonth={selectedMonth}
              currency={currency}
            />
          )}

          {/* ==================== TAB 7: REMINDERS ==================== */}
          {activeTab === 'reminders' && (
            <RemindersView
              reminders={unifiedReminders}
              recurringPayments={recurringPayments}
              currency={currency}
              notificationsEnabled={notificationsEnabled}
              defaultRemindDaysBefore={defaultRemindDaysBefore}
              onUpdateNotificationSettings={handleUpdateNotificationSettings}
              onAddRecurring={(presetCategory, presetTitle) => {
                setEditingRecurring(null);
                setRecurringDefaults({ category: presetCategory, title: presetTitle });
                setRecurringModalOpen(true);
              }}
              onEditRecurring={(item) => {
                setEditingRecurring(item);
                setRecurringDefaults({});
                setRecurringModalOpen(true);
              }}
              onDeleteRecurring={handleDeleteRecurring}
              onToggleRecurringActive={handleToggleRecurringActive}
              onPayReminder={handlePayReminder}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Mobil Menü">
        {NAV_ITEMS.filter((item) => item.showInMobileBar).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      {/* Mobile Floating Add Transaction Button */}
      <button
        type="button"
        className="mobile-fab"
        aria-label="Hızlı İşlem Ekle"
        onClick={() => {
          setTxModalDefaults({ kind: 'expense' });
          setTxModalOpen(true);
        }}
      >
        <Plus size={24} />
      </button>

      {/* Modals */}
      <BankModal
        open={bankModalOpen}
        initial={editingBank}
        saving={saving}
        onClose={() => {
          setBankModalOpen(false);
          setEditingBank(null);
        }}
        onSubmit={handleSaveBank}
      />

      <ProductModal
        open={productModalOpen}
        banks={banks}
        defaultBankId={productModalBankId}
        defaultType={productModalType}
        initial={editingProduct}
        saving={saving}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSubmit={handleSaveProduct}
      />

      <TransactionModal
        open={txModalOpen}
        banks={banks}
        products={products}
        defaultKind={txModalDefaults.kind}
        defaultTargetProductId={txModalDefaults.targetProductId}
        defaultProductId={txModalDefaults.productId}
        defaultCategory={txModalDefaults.category}
        defaultAmount={txModalDefaults.amount}
        defaultTitle={txModalDefaults.title}
        saving={saving}
        onClose={() => setTxModalOpen(false)}
        onSubmit={handleSaveTransaction}
      />

      <BudgetLimitModal
        open={budgetModalOpen}
        month={selectedMonth}
        initial={editingBudget}
        saving={saving}
        onClose={() => {
          setBudgetModalOpen(false);
          setEditingBudget(null);
        }}
        onSubmit={handleSaveBudgetLimit}
      />

      <RecurringPaymentModal
        open={recurringModalOpen}
        banks={banks}
        products={products}
        initial={editingRecurring}
        defaultCategory={recurringDefaults.category}
        defaultTitle={recurringDefaults.title}
        defaultRemindDaysBefore={defaultRemindDaysBefore}
        saving={saving}
        onClose={() => {
          setRecurringModalOpen(false);
          setEditingRecurring(null);
        }}
        onSubmit={handleSaveRecurring}
      />

      <InstallGuideModal
        open={installModalOpen}
        canNativeInstall={Boolean(installPrompt)}
        onNativeInstall={handleNativeInstall}
        onClose={() => setInstallModalOpen(false)}
      />
    </div>
  );
}
