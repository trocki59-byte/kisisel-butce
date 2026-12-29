import { doc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getCurrentMonthISO } from '../utils/format';

export async function seedStarterPortfolio(ownerId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  const month = getCurrentMonthISO();
  const batch = writeBatch(db);

  const bankGarantiRef = doc(db, 'banks', `${ownerId.slice(0, 8)}_garanti_${Date.now()}`);
  const bankZiraatRef = doc(db, 'banks', `${ownerId.slice(0, 8)}_ziraat_${Date.now() + 1}`);
  const bankIsbankRef = doc(db, 'banks', `${ownerId.slice(0, 8)}_isbank_${Date.now() + 2}`);

  batch.set(bankGarantiRef, {
    ownerId,
    name: 'Garanti BBVA',
    shortCode: 'GRN',
    brandColor: '#00854A',
    notes: 'Maaş ve günlük harcama bankası',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  batch.set(bankZiraatRef, {
    ownerId,
    name: 'Ziraat Bankası',
    shortCode: 'ZRT',
    brandColor: '#D91A21',
    notes: 'Konut/ihtiyaç kredisi ve KMH',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  batch.set(bankIsbankRef, {
    ownerId,
    name: 'Türkiye İş Bankası',
    shortCode: 'ISB',
    brandColor: '#0A3D8F',
    notes: 'Birikim ve Maximum kart',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const prodMaasRef = doc(db, 'financialProducts', `${ownerId.slice(0, 8)}_p1_${Date.now()}`);
  const prodBonusRef = doc(db, 'financialProducts', `${ownerId.slice(0, 8)}_p2_${Date.now() + 1}`);
  const prodKrediRef = doc(db, 'financialProducts', `${ownerId.slice(0, 8)}_p3_${Date.now() + 2}`);
  const prodKmhRef = doc(db, 'financialProducts', `${ownerId.slice(0, 8)}_p4_${Date.now() + 3}`);
  const prodVadeliRef = doc(db, 'financialProducts', `${ownerId.slice(0, 8)}_p5_${Date.now() + 4}`);

  batch.set(prodMaasRef, {
    ownerId,
    bankId: bankGarantiRef.id,
    type: 'account',
    accountSubType: 'vadesiz',
    name: 'Maaş Vadesiz Hesap',
    currency: 'TRY',
    balance: 48500,
    iban: 'TR32 0006 2000 0000 1234 5678 90',
    notes: 'Ana günlük hesap',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  batch.set(prodBonusRef, {
    ownerId,
    bankId: bankGarantiRef.id,
    type: 'credit_card',
    name: 'Bonus Platinum Kart',
    currency: 'TRY',
    balance: 18450,
    limit: 120000,
    statementDay: 22,
    dueDay: 2,
    lastFourDigits: '4821',
    notes: 'Market ve fatura otomatik ödemeleri',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  batch.set(prodKrediRef, {
    ownerId,
    bankId: bankZiraatRef.id,
    type: 'loan',
    loanSubType: 'ihtiyac',
    name: 'İhtiyaç Kredisi (24 Ay)',
    currency: 'TRY',
    balance: 112000,
    principalAmount: 180000,
    monthlyInstallment: 11200,
    totalInstallments: 24,
    paidInstallments: 14,
    interestRate: 3.49,
    dueDay: 15,
    notes: 'Her ayın 15. günü taksit',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  batch.set(prodKmhRef, {
    ownerId,
    bankId: bankZiraatRef.id,
    type: 'kmh',
    name: 'Ziraat Ek Hesap (KMH)',
    currency: 'TRY',
    balance: 6500,
    limit: 35000,
    interestRate: 5.0,
    dueDay: 30,
    notes: 'Acil nakit yedeği',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  batch.set(prodVadeliRef, {
    ownerId,
    bankId: bankIsbankRef.id,
    type: 'account',
    accountSubType: 'vadeli',
    name: 'Birikim Vadeli Hesap',
    currency: 'TRY',
    balance: 145000,
    iban: 'TR64 0006 4000 0011 2233 4455 66',
    notes: 'Acil durum fonu',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const sampleTxs = [
    {
      kind: 'income',
      amount: 72000,
      category: 'Maaş',
      title: 'Aylık Maaş Ödemesi',
      date: `${month}-01`,
      productId: prodMaasRef.id,
      bankId: bankGarantiRef.id,
    },
    {
      kind: 'expense',
      amount: 21000,
      category: 'Kira & Aidat',
      title: 'Ev Kirası ve Site Aidatı',
      date: `${month}-03`,
      productId: prodMaasRef.id,
      bankId: bankGarantiRef.id,
    },
    {
      kind: 'expense',
      amount: 6450,
      category: 'Market',
      title: 'Haftalık Market Alışverişi',
      date: `${month}-08`,
      productId: prodBonusRef.id,
      bankId: bankGarantiRef.id,
    },
    {
      kind: 'expense',
      amount: 3250,
      category: 'Faturalar',
      title: 'Elektrik, Su, Doğalgaz & İnternet',
      date: `${month}-12`,
      productId: prodBonusRef.id,
      bankId: bankGarantiRef.id,
    },
    {
      kind: 'debt_payment',
      amount: 11200,
      category: 'Kredi Taksit Ödemesi',
      title: 'Ziraat İhtiyaç Kredisi Taksiti',
      date: `${month}-15`,
      productId: prodMaasRef.id,
      targetProductId: prodKrediRef.id,
      bankId: bankZiraatRef.id,
    },
  ];

  const sampleLimits = [
    { category: 'Market', monthlyLimit: 12000 },
    { category: 'Kira & Aidat', monthlyLimit: 22000 },
    { category: 'Faturalar', monthlyLimit: 4500 },
    { category: 'Yeme & İçme', monthlyLimit: 6000 },
    { category: 'Ulaşım & Akaryakıt', monthlyLimit: 5000 },
  ];

  sampleLimits.forEach((lim, idx) => {
    const limRef = doc(db, 'budgetLimits', `${ownerId.slice(0, 8)}_lim_${Date.now()}_${idx}`);
    batch.set(limRef, {
      ownerId,
      category: lim.category,
      monthlyLimit: lim.monthlyLimit,
      month,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch/seedStarterPortfolio-part1');
  }

  const batch2 = writeBatch(db);

  sampleTxs.forEach((tx, idx) => {
    const txRef = doc(db, 'transactions', `${ownerId.slice(0, 8)}_tx_${Date.now()}_${idx}`);
    batch2.set(txRef, {
      ownerId,
      ...tx,
      createdAt: nowIso,
    });
  });

  const tomorrowDay = new Date(Date.now() + 86_400_000).getDate();
  const sampleRecurring = [
    {
      title: 'Ev Kirası',
      category: 'Kira',
      amount: 19500,
      currency: 'TRY',
      dueDay: tomorrowDay,
      remindDaysBefore: 1,
      productId: prodMaasRef.id,
      bankId: bankGarantiRef.id,
      isActive: true,
      notes: 'Her ay 1 gün önce hatırlat',
    },
    {
      title: 'Site Aidatı',
      category: 'Aidat',
      amount: 1850,
      currency: 'TRY',
      dueDay: 10,
      remindDaysBefore: 1,
      productId: prodMaasRef.id,
      bankId: bankGarantiRef.id,
      isActive: true,
      notes: 'Apartman yönetimi aylık aidatı',
    },
  ];

  sampleRecurring.forEach((rec, idx) => {
    const recRef = doc(db, 'recurringPayments', `${ownerId.slice(0, 8)}_rec_${Date.now()}_${idx}`);
    batch2.set(recRef, {
      ownerId,
      ...rec,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  });

  try {
    await batch2.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch/seedStarterPortfolio-part2');
  }
}
