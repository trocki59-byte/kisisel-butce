import React from 'react';
import { CATEGORY_COLORS, type CurrencyCode } from '../types';
import { formatMoney } from '../utils/format';

interface DonutSlice {
  label: string;
  value: number;
  color?: string;
}

interface CategoryDonutChartProps {
  slices: DonutSlice[];
  total: number;
  currency: CurrencyCode;
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({
  slices,
  total,
  currency,
}) => {
  const radius = 64;
  const strokeWidth = 20;
  const circumference = 2 * Math.PI * radius;

  if (total <= 0 || slices.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '20px 10px' }}>
        <p className="empty-desc">Bu ay için henüz gider kaydı bulunmuyor.</p>
      </div>
    );
  }

  let offsetAccumulator = 0;

  return (
    <div className="donut-layout">
      <div className="donut-svg-wrap" role="img" aria-label="Aylık kategori gider dağılımı">
        <svg viewBox="0 0 164 164" width="164" height="164">
          <circle
            cx="82"
            cy="82"
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={strokeWidth}
          />
          {slices.map((slice) => {
            const pct = slice.value / total;
            const dash = pct * circumference;
            const dashOffset = -offsetAccumulator;
            offsetAccumulator += dash;
            const strokeColor = slice.color || CATEGORY_COLORS[slice.label] || '#0D9488';

            return (
              <circle
                key={slice.label}
                cx="82"
                cy="82"
                r={radius}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeDasharray={`${Math.max(dash - 1.5, 0)} ${circumference}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 82 82)"
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="donut-center">
          <span className="donut-center-label">Toplam Gider</span>
          <span className="donut-center-value mono">{formatMoney(total, currency)}</span>
        </div>
      </div>

      <div className="donut-legend">
        {slices.slice(0, 6).map((slice) => {
          const pct = Math.round((slice.value / total) * 100);
          const color = slice.color || CATEGORY_COLORS[slice.label] || '#0D9488';
          return (
            <div key={slice.label} className="legend-row">
              <div className="legend-left">
                <span className="legend-dot" style={{ backgroundColor: color }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {slice.label}
                </span>
              </div>
              <div className="mono" style={{ fontSize: 12.5, fontWeight: 600, flexShrink: 0 }}>
                {formatMoney(slice.value, currency)}{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface BankComparisonBarProps {
  items: {
    id: string;
    name: string;
    shortCode: string;
    brandColor: string;
    assets: number;
    debts: number;
  }[];
  currency: CurrencyCode;
}

export const BankComparisonBars: React.FC<BankComparisonBarProps> = ({ items, currency }) => {
  if (items.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '20px 10px' }}>
        <p className="empty-desc">Banka eklendikçe varlık ve borç dağılımınız burada görünür.</p>
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...items.map((item) => Math.max(item.assets, item.debts))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {items.map((item) => {
        const assetPct = Math.round((item.assets / maxVal) * 100);
        const debtPct = Math.round((item.debts / maxVal) * 100);
        return (
          <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 13,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                <span
                  className="bank-avatar bank-avatar-sm"
                  style={{ backgroundColor: item.brandColor }}
                >
                  {item.shortCode}
                </span>
                <span>{item.name}</span>
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Net:{' '}
                <strong
                  className={item.assets - item.debts >= 0 ? 'text-positive' : 'text-danger'}
                >
                  {formatMoney(item.assets - item.debts, currency)}
                </strong>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    marginBottom: 4,
                  }}
                >
                  <span>Varlık</span>
                  <span className="mono text-positive">{formatMoney(item.assets, currency)}</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill emerald" style={{ width: `${assetPct}%` }} />
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    marginBottom: 4,
                  }}
                >
                  <span>Borç</span>
                  <span className="mono text-danger">{formatMoney(item.debts, currency)}</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill crimson" style={{ width: `${debtPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
