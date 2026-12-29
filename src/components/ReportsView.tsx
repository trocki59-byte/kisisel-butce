import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CreditCard,
  Download,
  Landmark,
  Percent,
  Printer,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  CATEGORY_COLORS,
  PRODUCT_TYPE_LABELS,
  type Bank,
  type BudgetLimit,
  type CurrencyCode,
  type FinancialProduct,
  type Transaction,
} from '../types';
import {
  estimateKmhMonthlyCost,
  formatDateTR,
  formatMoney,
  formatMonthLabel,
  getCurrentMonthISO,
  shiftMonth,
} from '../utils/format';

type ReportPeriod = '1m' | '3m' | '6m' | '12m' | 'all';

interface ReportsViewProps {
  banks: Bank[];
  products: FinancialProduct[];
  transactions: Transaction[];
  budgetLimits: BudgetLimit[];
  selectedMonth: string;
  currency: CurrencyCode;
}

const PERIOD_OPTIONS: { id: ReportPeriod; label: string; months: number | null }[] = [
  { id: '1m', label: 'Seçili Ay', months: 1 },
  { id: '3m', label: 'Son 3 Ay', months: 3 },
  { id: '6m', label: 'Son 6 Ay', months: 6 },
  { id: '12m', label: 'Son 12 Ay', months: 12 },
  { id: 'all', label: 'Tüm Zamanlar', months: null },
];

function shortMonthName(monthIso: string): string {
  const [yStr, mStr] = monthIso.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  if (Number.isNaN(d.getTime())) return monthIso;
  return new Intl.DateTimeFormat('tr-TR', { month: 'short' }).format(d);
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  banks,
  products,
  transactions,
  budgetLimits,
  selectedMonth,
  currency,
}) => {
  const [period, setPeriod] = useState<ReportPeriod>('6m');
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const bankMap = useMemo(() => new Map(banks.map((b) => [b.id, b])), [banks]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Compute the list of months included in the selected period ending at selectedMonth (or currentMonth)
  const anchorMonth = selectedMonth || getCurrentMonthISO();

  const periodMonthSet = useMemo(() => {
    const opt = PERIOD_OPTIONS.find((p) => p.id === period);
    if (!opt || opt.months === null) return null;
    const months: string[] = [];
    for (let i = opt.months - 1; i >= 0; i--) {
      months.push(shiftMonth(anchorMonth, -i));
    }
    return new Set(months);
  }, [period, anchorMonth]);

  const filteredProducts = useMemo(() => {
    if (bankFilter === 'all') return products;
    return products.filter((p) => p.bankId === bankFilter);
  }, [products, bankFilter]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (bankFilter !== 'all' && tx.bankId !== bankFilter) return false;
      if (periodMonthSet) {
        const txMonth = tx.date.slice(0, 7);
        if (!periodMonthSet.has(txMonth)) return false;
      }
      return true;
    });
  }, [transactions, bankFilter, periodMonthSet]);

  // 1. Period Cashflow & Savings KPIs
  const cashflow = useMemo(() => {
    let income = 0;
    let expense = 0;
    let debtPayment = 0;
    let transfer = 0;

    for (const tx of filteredTransactions) {
      if (tx.kind === 'income') income += tx.amount;
      else if (tx.kind === 'expense') expense += tx.amount;
      else if (tx.kind === 'debt_payment') debtPayment += tx.amount;
      else if (tx.kind === 'transfer') transfer += tx.amount;
    }

    const totalOutflow = expense + debtPayment;
    const netSavings = income - totalOutflow;
    const savingsRate = income > 0 ? Math.round((netSavings / income) * 100) : 0;

    const distinctMonths =
      periodMonthSet?.size ||
      Math.max(1, new Set(filteredTransactions.map((t) => t.date.slice(0, 7))).size);

    return {
      income,
      expense,
      debtPayment,
      transfer,
      totalOutflow,
      netSavings,
      savingsRate,
      avgMonthlyIncome: income / distinctMonths,
      avgMonthlyOutflow: totalOutflow / distinctMonths,
      distinctMonths,
    };
  }, [filteredTransactions, periodMonthSet]);

  // 2. Monthly Trend Series (always 6 or 12 months for visual clarity)
  const trendMonths = useMemo(() => {
    const count = period === '12m' ? 12 : period === '3m' ? 3 : 6;
    const list: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
      list.push(shiftMonth(anchorMonth, -i));
    }
    return list;
  }, [period, anchorMonth]);

  const monthlySeries = useMemo(() => {
    return trendMonths.map((month) => {
      let income = 0;
      let expense = 0;
      let debtPayment = 0;
      for (const tx of transactions) {
        if (bankFilter !== 'all' && tx.bankId !== bankFilter) continue;
        if (!tx.date.startsWith(month)) continue;
        if (tx.kind === 'income') income += tx.amount;
        else if (tx.kind === 'expense') expense += tx.amount;
        else if (tx.kind === 'debt_payment') debtPayment += tx.amount;
      }
      return {
        month,
        shortLabel: shortMonthName(month),
        fullLabel: formatMonthLabel(month),
        income,
        expense,
        debtPayment,
        net: income - expense - debtPayment,
      };
    });
  }, [trendMonths, transactions, bankFilter]);

  const maxTrendValue = useMemo(() => {
    return Math.max(
      1,
      ...monthlySeries.map((m) => Math.max(m.income, m.expense, m.debtPayment))
    );
  }, [monthlySeries]);

  // 3. Portfolio & Debt Health Summary
  const portfolio = useMemo(() => {
    let totalAssets = 0;
    let loanDebt = 0;
    let monthlyLoanLoad = 0;
    let cardDebt = 0;
    let cardLimit = 0;
    let kmhDebt = 0;
    let kmhLimit = 0;
    let kmhMonthlyInterest = 0;

    for (const p of filteredProducts) {
      if (p.type === 'account') {
        totalAssets += p.balance;
      } else if (p.type === 'loan') {
        loanDebt += p.balance;
        if (p.balance > 0 && p.monthlyInstallment) {
          monthlyLoanLoad += Math.min(p.monthlyInstallment, p.balance);
        }
      } else if (p.type === 'credit_card') {
        cardDebt += p.balance;
        cardLimit += p.limit || 0;
      } else if (p.type === 'kmh') {
        kmhDebt += p.balance;
        kmhLimit += p.limit || 0;
        if (p.balance > 0 && p.interestRate) {
          kmhMonthlyInterest += estimateKmhMonthlyCost(p.balance, p.interestRate);
        }
      }
    }

    const totalDebt = loanDebt + cardDebt + kmhDebt;
    const netWorth = totalAssets - totalDebt;
    const debtToAssetRatio = totalAssets > 0 ? Math.round((totalDebt / totalAssets) * 100) : totalDebt > 0 ? 100 : 0;
    const cardUtilization = cardLimit > 0 ? Math.round((cardDebt / cardLimit) * 100) : 0;
    const kmhUtilization = kmhLimit > 0 ? Math.round((kmhDebt / kmhLimit) * 100) : 0;

    return {
      totalAssets,
      loanDebt,
      monthlyLoanLoad,
      cardDebt,
      cardLimit,
      cardUtilization,
      kmhDebt,
      kmhLimit,
      kmhUtilization,
      kmhMonthlyInterest,
      kmhYearlyInterest: kmhMonthlyInterest * 12,
      totalDebt,
      netWorth,
      debtToAssetRatio,
    };
  }, [filteredProducts]);

  // 4. Bank Balance Sheet Rows
  const bankBalanceSheet = useMemo(() => {
    const targetBanks =
      bankFilter === 'all' ? banks : banks.filter((b) => b.id === bankFilter);
    return targetBanks
      .map((bank) => {
        const bp = products.filter((p) => p.bankId === bank.id);
        const accounts = bp
          .filter((p) => p.type === 'account')
          .reduce((s, p) => s + p.balance, 0);
        const loans = bp
          .filter((p) => p.type === 'loan')
          .reduce((s, p) => s + p.balance, 0);
        const cards = bp
          .filter((p) => p.type === 'credit_card')
          .reduce((s, p) => s + p.balance, 0);
        const kmh = bp
          .filter((p) => p.type === 'kmh')
          .reduce((s, p) => s + p.balance, 0);
        const totalDebt = loans + cards + kmh;
        return {
          bank,
          productCount: bp.length,
          accounts,
          loans,
          cards,
          kmh,
          totalDebt,
          net: accounts - totalDebt,
        };
      })
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  }, [banks, products, bankFilter]);

  // 5. Category Expense & Budget Variance Report
  const categoryReport = useMemo(() => {
    const map = new Map<string, { spent: number; count: number }>();
    for (const tx of filteredTransactions) {
      if (tx.kind !== 'expense') continue;
      const cur = map.get(tx.category) || { spent: 0, count: 0 };
      cur.spent += tx.amount;
      cur.count += 1;
      map.set(tx.category, cur);
    }

    // Match monthly limits for the anchor month (or scaled for period when period === '1m')
    const anchorLimits = new Map(
      budgetLimits
        .filter((b) => b.month === anchorMonth)
        .map((b) => [b.category, b.monthlyLimit])
    );

    const rows = Array.from(map.entries())
      .map(([category, info]) => {
        const share = cashflow.expense > 0 ? Math.round((info.spent / cashflow.expense) * 100) : 0;
        const limit = period === '1m' ? anchorLimits.get(category) : undefined;
        const variance = limit !== undefined ? limit - info.spent : undefined;
        return {
          category,
          spent: info.spent,
          count: info.count,
          avg: info.spent / Math.max(1, info.count),
          share,
          limit,
          variance,
          color: CATEGORY_COLORS[category] || '#0D9488',
        };
      })
      .sort((a, b) => b.spent - a.spent);

    return rows;
  }, [filteredTransactions, cashflow.expense, budgetLimits, anchorMonth, period]);

  // 6. Payment Instrument Breakdown (How expenses were paid)
  const paymentBreakdown = useMemo(() => {
    const buckets: Record<string, { label: string; amount: number; count: number; color: string }> = {
      account: { label: 'Banka Hesabı (Vadesiz/Vadeli)', amount: 0, count: 0, color: '#059669' },
      credit_card: { label: 'Kredi Kartı', amount: 0, count: 0, color: '#2563EB' },
      kmh: { label: 'KMH (Ek Hesap)', amount: 0, count: 0, color: '#D97706' },
      cash: { label: 'Nakit / Hesapsız', amount: 0, count: 0, color: '#64748B' },
    };

    let total = 0;
    for (const tx of filteredTransactions) {
      if (tx.kind !== 'expense') continue;
      const prod = tx.productId ? productMap.get(tx.productId) : null;
      const key =
        prod?.type === 'credit_card'
          ? 'credit_card'
          : prod?.type === 'kmh'
          ? 'kmh'
          : prod?.type === 'account'
          ? 'account'
          : 'cash';
      buckets[key].amount += tx.amount;
      buckets[key].count += 1;
      total += tx.amount;
    }

    return Object.entries(buckets)
      .map(([key, val]) => ({
        key,
        ...val,
        pct: total > 0 ? Math.round((val.amount / total) * 100) : 0,
      }))
      .filter((b) => b.count > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [filteredTransactions, productMap]);

  // Detailed product subsets
  const creditCards = useMemo(
    () => filteredProducts.filter((p) => p.type === 'credit_card'),
    [filteredProducts]
  );
  const loans = useMemo(
    () => filteredProducts.filter((p) => p.type === 'loan'),
    [filteredProducts]
  );
  const kmhAccounts = useMemo(
    () => filteredProducts.filter((p) => p.type === 'kmh'),
    [filteredProducts]
  );

  // Export CSV (UTF-8 BOM + semicolon for Turkish Excel compatibility)
  const handleExportCsv = () => {
    const lines: string[] = [];
    lines.push('--- KISISEL BUTCE DETAYLI RAPOR ---');
    lines.push(`Donem;${PERIOD_OPTIONS.find((p) => p.id === period)?.label || period};Bitis Ayi;${anchorMonth}`);
    lines.push(`Toplam Varlik;${portfolio.totalAssets.toFixed(2)};Toplam Borc;${portfolio.totalDebt.toFixed(2)};Net Deger;${portfolio.netWorth.toFixed(2)}`);
    lines.push(`Donem Geliri;${cashflow.income.toFixed(2)};Donem Gideri;${cashflow.expense.toFixed(2)};Borc Odemesi;${cashflow.debtPayment.toFixed(2)};Net Tasarruf;${cashflow.netSavings.toFixed(2)}`);
    lines.push('');

    lines.push('--- BANKA BILANCOSU ---');
    lines.push('Banka;Hesaplar;Krediler;Kredi Kartlari;KMH;Toplam Borc;Net Durum');
    bankBalanceSheet.forEach((row) => {
      lines.push(
        [
          escapeCsvCell(row.bank.name),
          row.accounts.toFixed(2),
          row.loans.toFixed(2),
          row.cards.toFixed(2),
          row.kmh.toFixed(2),
          row.totalDebt.toFixed(2),
          row.net.toFixed(2),
        ].join(';')
      );
    });
    lines.push('');

    lines.push('--- DONEM ISLEMLERI ---');
    lines.push('Tarih;Tur;Kategori;Aciklama;Banka;Urun;Tutar');
    filteredTransactions.forEach((tx) => {
      const bName = tx.bankId ? bankMap.get(tx.bankId)?.name || '' : '';
      const pName = tx.productId ? productMap.get(tx.productId)?.name || '' : 'Nakit';
      lines.push(
        [
          escapeCsvCell(tx.date),
          escapeCsvCell(tx.kind),
          escapeCsvCell(tx.category),
          escapeCsvCell(tx.title),
          escapeCsvCell(bName),
          escapeCsvCell(pName),
          tx.amount.toFixed(2),
        ].join(';')
      );
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kisisel-butce-rapor-${anchorMonth}-${period}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const activeHoverItem = monthlySeries.find((m) => m.month === hoveredMonth) || null;

  return (
    <div className="reports-root">
      {/* Report Filter & Action Bar */}
      <div className="toolbar no-print">
        <div className="tab-group" role="tablist" aria-label="Rapor dönemi">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={period === opt.id}
              className={`tab-btn ${period === opt.id ? 'active' : ''}`}
              onClick={() => setPeriod(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="filter-controls">
          <select
            className="select"
            aria-label="Rapor banka filtresi"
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
            id="export-csv-btn"
            type="button"
            className="btn"
            onClick={handleExportCsv}
          >
            <Download size={15} />
            Excel (CSV)
          </button>

          <button
            id="print-report-btn"
            type="button"
            className="btn btn-primary"
            onClick={() => window.print()}
          >
            <Printer size={15} />
            Yazdır / PDF
          </button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="print-only-header">
        <h2>Kişisel Bütçe — Detaylı Finansal Rapor</h2>
        <p>
          Dönem: {PERIOD_OPTIONS.find((p) => p.id === period)?.label} ({formatMonthLabel(anchorMonth)}) •
          Oluşturma: {formatDateTR(new Date().toISOString().slice(0, 10))}
        </p>
      </div>

      {/* 4 Executive Report KPIs */}
      <section className="kpi-grid" aria-label="Rapor Özet Göstergeleri">
        <article className="kpi-card">
          <div className="kpi-header">
            <span className="kpi-label">Dönem Toplam Gelir</span>
            <span className="kpi-icon emerald">
              <TrendingUp size={16} />
            </span>
          </div>
          <div className="kpi-value mono text-positive">
            {formatMoney(cashflow.income, currency)}
          </div>
          <div className="kpi-sub">
            <span>Aylık ort: {formatMoney(cashflow.avgMonthlyIncome, currency)}</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-header">
            <span className="kpi-label">Dönem Toplam Çıkış</span>
            <span className="kpi-icon crimson">
              <TrendingDown size={16} />
            </span>
          </div>
          <div className="kpi-value mono text-danger">
            {formatMoney(cashflow.totalOutflow, currency)}
          </div>
          <div className="kpi-sub">
            <span>Harcama: {formatMoney(cashflow.expense, currency)}</span>
            <span>•</span>
            <span>Borç: {formatMoney(cashflow.debtPayment, currency)}</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-header">
            <span className="kpi-label">Net Tasarruf & Oran</span>
            <span className="kpi-icon cobalt">
              <Percent size={16} />
            </span>
          </div>
          <div
            className={`kpi-value mono ${
              cashflow.netSavings >= 0 ? 'text-positive' : 'text-danger'
            }`}
          >
            {cashflow.netSavings >= 0 ? '+' : ''}
            {formatMoney(cashflow.netSavings, currency)}
          </div>
          <div className="kpi-sub">
            <span>
              Tasarruf oranı:{' '}
              <strong className={cashflow.savingsRate >= 20 ? 'text-positive' : cashflow.savingsRate >= 0 ? 'text-warning' : 'text-danger'}>
                %{cashflow.savingsRate}
              </strong>
            </span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-header">
            <span className="kpi-label">Aylık Sabit Borç & KMH Yükü</span>
            <span className="kpi-icon amber">
              <AlertTriangle size={16} />
            </span>
          </div>
          <div className="kpi-value mono text-warning">
            {formatMoney(portfolio.monthlyLoanLoad + portfolio.kmhMonthlyInterest, currency)}
          </div>
          <div className="kpi-sub">
            <span>Kredi taksiti: {formatMoney(portfolio.monthlyLoanLoad, currency)}</span>
            <span>•</span>
            <span>KMH faizi: ~{formatMoney(portfolio.kmhMonthlyInterest, currency)}</span>
          </div>
        </article>
      </section>

      {/* Monthly Cashflow Trend Grouped Bar Chart */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Aylık Gelir, Gider ve Borç Ödemesi Trendi</h2>
            <p className="panel-subtitle">
              {activeHoverItem
                ? `${activeHoverItem.fullLabel} — Gelir: ${formatMoney(activeHoverItem.income, currency)} • Gider: ${formatMoney(activeHoverItem.expense, currency)} • Borç Ödemesi: ${formatMoney(activeHoverItem.debtPayment, currency)} • Net: ${formatMoney(activeHoverItem.net, currency)}`
                : `Son ${monthlySeries.length} ayın karşılaştırmalı nakit akışı`}
            </p>
          </div>
          <div className="chart-legend-inline">
            <span className="chart-legend-pill">
              <span className="legend-dot" style={{ backgroundColor: 'var(--positive)' }} />
              Gelir
            </span>
            <span className="chart-legend-pill">
              <span className="legend-dot" style={{ backgroundColor: 'var(--danger)' }} />
              Gider
            </span>
            <span className="chart-legend-pill">
              <span className="legend-dot" style={{ backgroundColor: 'var(--warning)' }} />
              Borç Ödemesi
            </span>
          </div>
        </div>

        <div className="panel-body">
          <div className="trend-chart-wrap" role="img" aria-label="Aylık gelir, gider ve borç ödemesi trend grafiği">
            <div className="trend-bars-grid" style={{ gridTemplateColumns: `repeat(${monthlySeries.length}, minmax(0, 1fr))` }}>
              {monthlySeries.map((item) => {
                const incH = Math.round((item.income / maxTrendValue) * 100);
                const expH = Math.round((item.expense / maxTrendValue) * 100);
                const debtH = Math.round((item.debtPayment / maxTrendValue) * 100);
                const isHovered = hoveredMonth === item.month;
                return (
                  <div
                    key={item.month}
                    className={`trend-col ${isHovered ? 'hovered' : ''}`}
                    onMouseEnter={() => setHoveredMonth(item.month)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    onClick={() =>
                      setHoveredMonth((cur) => (cur === item.month ? null : item.month))
                    }
                  >
                    <div className="trend-bars">
                      <div
                        className="trend-bar income"
                        style={{ height: `${Math.max(item.income > 0 ? 4 : 0, incH)}%` }}
                        title={`Gelir: ${formatMoney(item.income, currency)}`}
                      />
                      <div
                        className="trend-bar expense"
                        style={{ height: `${Math.max(item.expense > 0 ? 4 : 0, expH)}%` }}
                        title={`Gider: ${formatMoney(item.expense, currency)}`}
                      />
                      <div
                        className="trend-bar debt"
                        style={{ height: `${Math.max(item.debtPayment > 0 ? 4 : 0, debtH)}%` }}
                        title={`Borç Ödemesi: ${formatMoney(item.debtPayment, currency)}`}
                      />
                    </div>
                    <div className="trend-month">{item.shortLabel}</div>
                    <div
                      className={`trend-net mono ${
                        item.net >= 0 ? 'text-positive' : 'text-danger'
                      }`}
                    >
                      {item.net >= 0 ? '+' : ''}
                      {new Intl.NumberFormat('tr-TR', {
                        notation: 'compact',
                        maximumFractionDigits: 1,
                      }).format(item.net)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Bank Balance Sheet Table */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Banka Bazlı Detaylı Bilanço</h2>
            <p className="panel-subtitle">
              Her bankadaki hesap varlıkları ile kredi, kredi kartı ve KMH borç kırılımı
            </p>
          </div>
          <Building2 size={18} style={{ color: 'var(--text-muted)' }} />
        </div>

        {bankBalanceSheet.length === 0 ? (
          <div className="empty-state">
            <p className="empty-desc">Bilanço raporu için henüz kayıtlı banka bulunmuyor.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Banka</th>
                  <th className="num-col">Hesaplar</th>
                  <th className="num-col">Krediler</th>
                  <th className="num-col">Kredi Kartları</th>
                  <th className="num-col">KMH Borcu</th>
                  <th className="num-col">Toplam Borç</th>
                  <th className="num-col">Net Durum</th>
                </tr>
              </thead>
              <tbody>
                {bankBalanceSheet.map((row) => (
                  <tr key={row.bank.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 700 }}>
                        <span
                          className="bank-avatar bank-avatar-sm"
                          style={{ backgroundColor: row.bank.brandColor }}
                        >
                          {row.bank.shortCode}
                        </span>
                        <div>
                          <div>{row.bank.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
                            {row.productCount} ürün
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="num-col mono text-positive">
                      {formatMoney(row.accounts, currency)}
                    </td>
                    <td className="num-col mono">{formatMoney(row.loans, currency)}</td>
                    <td className="num-col mono">{formatMoney(row.cards, currency)}</td>
                    <td className="num-col mono text-warning">{formatMoney(row.kmh, currency)}</td>
                    <td className="num-col mono text-danger">
                      {formatMoney(row.totalDebt, currency)}
                    </td>
                    <td
                      className={`num-col mono ${
                        row.net >= 0 ? 'text-positive' : 'text-danger'
                      }`}
                      style={{ fontWeight: 700 }}
                    >
                      {formatMoney(row.net, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    <strong>Genel Toplam</strong>
                  </td>
                  <td className="num-col mono text-positive">
                    <strong>{formatMoney(portfolio.totalAssets, currency)}</strong>
                  </td>
                  <td className="num-col mono">
                    <strong>{formatMoney(portfolio.loanDebt, currency)}</strong>
                  </td>
                  <td className="num-col mono">
                    <strong>{formatMoney(portfolio.cardDebt, currency)}</strong>
                  </td>
                  <td className="num-col mono text-warning">
                    <strong>{formatMoney(portfolio.kmhDebt, currency)}</strong>
                  </td>
                  <td className="num-col mono text-danger">
                    <strong>{formatMoney(portfolio.totalDebt, currency)}</strong>
                  </td>
                  <td
                    className={`num-col mono ${
                      portfolio.netWorth >= 0 ? 'text-positive' : 'text-danger'
                    }`}
                  >
                    <strong>{formatMoney(portfolio.netWorth, currency)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Credit Cards, Loans, and KMH Detailed Analytics */}
      <div className="grid-2">
        {/* Credit Card & KMH Utilization Report */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Kredi Kartı & KMH Limit Kullanım Raporu</h2>
              <p className="panel-subtitle">
                Kart doluluk: %{portfolio.cardUtilization} • KMH doluluk: %{portfolio.kmhUtilization}
              </p>
            </div>
            <CreditCard size={18} style={{ color: 'var(--text-muted)' }} />
          </div>

          <div className="panel-body">
            {creditCards.length === 0 && kmhAccounts.length === 0 ? (
              <div className="empty-state" style={{ padding: '18px 8px' }}>
                <p className="empty-desc">Kayıtlı kredi kartı veya KMH hesabı bulunmuyor.</p>
              </div>
            ) : (
              <>
                {creditCards.map((card) => {
                  const lim = card.limit || 0;
                  const pct = lim > 0 ? Math.min(100, Math.round((card.balance / lim) * 100)) : 0;
                  const bank = bankMap.get(card.bankId);
                  return (
                    <div key={card.id} className="due-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="badge badge-credit_card">Kredi Kartı</span>
                          <strong style={{ fontSize: 13.5 }}>{card.name}</strong>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            ({bank?.name || 'Banka'})
                          </span>
                        </div>
                        <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
                          {formatMoney(card.balance, card.currency)} / {formatMoney(lim, card.currency)}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className={`progress-fill ${
                            pct >= 80 ? 'crimson' : pct >= 55 ? 'amber' : 'cobalt'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)' }}>
                        <span>Kullanım: %{pct} • Kesim: {card.statementDay || '-'}. gün / Son Ödeme: {card.dueDay || '-'}. gün</span>
                        <span className="mono">
                          Boş Limit: {formatMoney(Math.max(0, lim - card.balance), card.currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {kmhAccounts.map((kmh) => {
                  const lim = kmh.limit || 0;
                  const pct = lim > 0 ? Math.min(100, Math.round((kmh.balance / lim) * 100)) : 0;
                  const bank = bankMap.get(kmh.bankId);
                  const monthlyCost = kmh.interestRate
                    ? estimateKmhMonthlyCost(kmh.balance, kmh.interestRate)
                    : 0;
                  return (
                    <div key={kmh.id} className="due-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="badge badge-kmh">KMH</span>
                          <strong style={{ fontSize: 13.5 }}>{kmh.name}</strong>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            ({bank?.name || 'Banka'})
                          </span>
                        </div>
                        <span className="mono text-warning" style={{ fontSize: 13, fontWeight: 700 }}>
                          {formatMoney(kmh.balance, kmh.currency)} / {formatMoney(lim, kmh.currency)}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className={`progress-fill ${pct >= 75 ? 'crimson' : 'amber'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)', flexWrap: 'wrap', gap: 6 }}>
                        <span>
                          Kullanım: %{pct} {kmh.interestRate ? `• Akdi Faiz: %${kmh.interestRate}` : ''}
                        </span>
                        <span className="mono text-warning">
                          Tahmini Faiz (KKDF+BSMV): {formatMoney(monthlyCost, kmh.currency)}/ay ({formatMoney(monthlyCost * 12, kmh.currency)}/yıl)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </section>

        {/* Loans Amortization & Remaining Term Report */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Kredi Borcu & Kalan Taksit Raporu</h2>
              <p className="panel-subtitle">
                Toplam kalan kredi: {formatMoney(portfolio.loanDebt, currency)} • Aylık taksit yükü:{' '}
                {formatMoney(portfolio.monthlyLoanLoad, currency)}
              </p>
            </div>
            <Landmark size={18} style={{ color: 'var(--text-muted)' }} />
          </div>

          <div className="panel-body">
            {loans.length === 0 ? (
              <div className="empty-state" style={{ padding: '18px 8px' }}>
                <p className="empty-desc">Kayıtlı kredi bulunmuyor.</p>
              </div>
            ) : (
              loans.map((loan) => {
                const bank = bankMap.get(loan.bankId);
                const totalInst = loan.totalInstallments || 0;
                const paidInst = loan.paidInstallments || 0;
                const remainInst = Math.max(0, totalInst - paidInst);
                const pct = totalInst > 0 ? Math.min(100, Math.round((paidInst / totalInst) * 100)) : 0;

                return (
                  <div key={loan.id} className="due-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-loan">Kredi</span>
                        <strong style={{ fontSize: 13.5 }}>{loan.name}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          ({bank?.name || 'Banka'})
                        </span>
                      </div>
                      <span className="mono text-danger" style={{ fontSize: 13, fontWeight: 700 }}>
                        {formatMoney(loan.balance, loan.currency)}
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill emerald" style={{ width: `${pct}%` }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)', flexWrap: 'wrap', gap: 6 }}>
                      <span>
                        Ödenen: {paidInst}/{totalInst} taksit ({remainInst} ay kaldı • %{pct})
                      </span>
                      <span className="mono">
                        Taksit: {formatMoney(loan.monthlyInstallment || 0, loan.currency)}/ay
                        {loan.interestRate ? ` • %${loan.interestRate}` : ''}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Category Variance Table + Payment Instrument Breakdown */}
      <div className="grid-main-side">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Kategori Bazlı Harcama & Bütçe Analizi</h2>
              <p className="panel-subtitle">
                {period === '1m'
                  ? `${formatMonthLabel(anchorMonth)} bütçe hedefleri ile karşılaştırmalı`
                  : `${PERIOD_OPTIONS.find((p) => p.id === period)?.label} toplam kategori kırılımı`}
              </p>
            </div>
            <BarChart3 size={18} style={{ color: 'var(--text-muted)' }} />
          </div>

          {categoryReport.length === 0 ? (
            <div className="empty-state">
              <p className="empty-desc">Seçili dönemde kategori analizi için gider kaydı yok.</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Kategori</th>
                    <th className="num-col">İşlem</th>
                    <th className="num-col">Ort. Tutar</th>
                    <th className="num-col">Pay</th>
                    <th className="num-col">Toplam Harcama</th>
                    {period === '1m' && <th className="num-col">Bütçe Farkı</th>}
                  </tr>
                </thead>
                <tbody>
                  {categoryReport.map((row) => (
                    <tr key={row.category}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                          <span className="legend-dot" style={{ backgroundColor: row.color }} />
                          <span>{row.category}</span>
                        </div>
                      </td>
                      <td className="num-col mono">{row.count}</td>
                      <td className="num-col mono">{formatMoney(row.avg, currency)}</td>
                      <td className="num-col mono">%{row.share}</td>
                      <td className="num-col mono" style={{ fontWeight: 700 }}>
                        {formatMoney(row.spent, currency)}
                      </td>
                      {period === '1m' && (
                        <td className="num-col mono">
                          {row.variance === undefined ? (
                            <span style={{ color: 'var(--text-muted)' }}>Limit yok</span>
                          ) : row.variance >= 0 ? (
                            <span className="text-positive">
                              +{formatMoney(row.variance, currency)}
                            </span>
                          ) : (
                            <span className="text-danger">
                              {formatMoney(row.variance, currency)}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Ödeme Aracı Dağılımı</h2>
              <p className="panel-subtitle">Harcamaların hesap, kart, KMH ve nakit payları</p>
            </div>
            <Wallet size={18} style={{ color: 'var(--text-muted)' }} />
          </div>

          <div className="panel-body">
            {paymentBreakdown.length === 0 ? (
              <div className="empty-state" style={{ padding: '18px 8px' }}>
                <p className="empty-desc">Seçili dönemde harcama kaydı bulunmuyor.</p>
              </div>
            ) : (
              paymentBreakdown.map((item) => (
                <div key={item.key} className="progress-wrap">
                  <div className="progress-labels">
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {item.label}
                    </span>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {formatMoney(item.amount, currency)} (%{item.pct})
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {item.count} işlem • Ortalama {formatMoney(item.amount / item.count, currency)}
                  </div>
                </div>
              ))
            )}

            {/* Financial Health Snapshot Box */}
            <div
              className="due-row"
              style={{ marginTop: 8, flexDirection: 'column', alignItems: 'stretch', gap: 6 }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                Finansal Sağlık Özeti
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Borç / Varlık Oranı</span>
                <strong
                  className={`mono ${
                    portfolio.debtToAssetRatio <= 40
                      ? 'text-positive'
                      : portfolio.debtToAssetRatio <= 80
                      ? 'text-warning'
                      : 'text-danger'
                  }`}
                >
                  %{portfolio.debtToAssetRatio}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Toplam Kredi Kartı Doluluğu</span>
                <strong className="mono">%{portfolio.cardUtilization}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Toplam KMH Kullanımı</span>
                <strong className="mono">%{portfolio.kmhUtilization}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Yıllık Tahmini KMH Faizi</span>
                <strong className="mono text-warning">
                  {formatMoney(portfolio.kmhYearlyInterest, currency)}
                </strong>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
