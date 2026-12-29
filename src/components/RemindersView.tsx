import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type { CurrencyCode, RecurringPayment } from '../types';
import { formatMoney } from '../utils/format';
import {
  downloadRemindersIcs,
  getNotificationPermission,
  requestBrowserNotificationPermission,
  sendDeviceNotification,
  type UnifiedPaymentReminder,
} from '../utils/notifications';

interface RemindersViewProps {
  reminders: UnifiedPaymentReminder[];
  recurringPayments: RecurringPayment[];
  currency: CurrencyCode;
  notificationsEnabled: boolean;
  defaultRemindDaysBefore: number;
  onUpdateNotificationSettings: (enabled: boolean, remindDays: number) => Promise<void>;
  onAddRecurring: (presetCategory?: string, presetTitle?: string) => void;
  onEditRecurring: (item: RecurringPayment) => void;
  onDeleteRecurring: (item: RecurringPayment) => Promise<void>;
  onToggleRecurringActive: (item: RecurringPayment) => Promise<void>;
  onPayReminder: (item: UnifiedPaymentReminder) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminders,
  recurringPayments,
  currency,
  notificationsEnabled,
  defaultRemindDaysBefore,
  onUpdateNotificationSettings,
  onAddRecurring,
  onEditRecurring,
  onDeleteRecurring,
  onToggleRecurringActive,
  onPayReminder,
}) => {
  const [permission, setPermission] = useState(getNotificationPermission());
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  const dueAlerts = reminders.filter((r) => r.isDueAlert && !r.isPaidThisMonth);

  const handleEnableNotifications = async () => {
    setTestFeedback(null);
    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      await onUpdateNotificationSettings(true, defaultRemindDaysBefore);
      await sendDeviceNotification(
        'Ödeme Bildirimleri Açıldı',
        'Kredi, kredi kartı, KMH, kira ve aidat ödemelerinizden 1 gün önce bildirim alacaksınız.',
        'kb-welcome-notif'
      );
      setTestFeedback('Cihaz bildirimleri etkinleştirildi ve onay bildirimi gönderildi.');
    } else if (result === 'denied') {
      setTestFeedback(
        'Tarayıcı bildirim izni engellenmiş. Tarayıcı site ayarlarından bildirimlere izin verebilirsiniz.'
      );
    } else if (result === 'unsupported') {
      setTestFeedback(
        'Bu tarayıcıda doğrudan bildirim desteklenmiyor. iPhone’da Safari → Ana Ekrana Ekle ile kurun veya aşağıdaki "Takvime Aktar (.ics)" seçeneğini kullanın.'
      );
    }
  };

  const handleSendTest = async () => {
    setTestFeedback(null);
    let perm = getNotificationPermission();
    if (perm === 'default') {
      perm = await requestBrowserNotificationPermission();
      setPermission(perm);
    }
    if (perm !== 'granted') {
      setTestFeedback('Test bildirimi için önce cihaz bildirim iznini açmalısınız.');
      return;
    }
    const ok = await sendDeviceNotification(
      'Yarın Ödeme Günü (Test): Kişisel Bütçe',
      'Kredi, kredi kartı, KMH, kira ve aidat ödemeleriniz için 1 gün önce bildirim sistemi aktif.',
      `kb-test-${Date.now()}`
    );
    setTestFeedback(
      ok
        ? 'Test bildirimi cihazınıza gönderildi!'
        : 'Bildirim gönderilemedi; cihazınızın "Rahatsız Etme" ayarlarını kontrol edin.'
    );
  };

  return (
    <div className="reports-root">
      {/* Notification Settings & Device Permission Panel */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Otomatik Ödeme Bildirimleri</h2>
            <p className="panel-subtitle">
              Kredi, kredi kartı, KMH, kira, aidat ve fatura ödemelerinden önce otomatik hatırlatma
            </p>
          </div>
          <span
            className={`badge ${
              permission === 'granted' && notificationsEnabled
                ? 'badge-account'
                : permission === 'denied'
                ? 'badge-loan'
                : 'badge-kmh'
            }`}
          >
            {permission === 'granted' && notificationsEnabled
              ? 'Bildirimler Aktif'
              : permission === 'denied'
              ? 'Tarayıcıda Engelli'
              : permission === 'unsupported'
              ? 'Takvim / Uygulama İçi'
              : 'İzin Bekliyor'}
          </span>
        </div>

        <div className="panel-body">
          <div className="notif-controls-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {permission !== 'granted' ? (
                <button
                  id="enable-notifications-btn"
                  type="button"
                  className="btn btn-primary"
                  onClick={handleEnableNotifications}
                >
                  <BellRing size={16} />
                  Cihaz Bildirimlerini Aç
                </button>
              ) : (
                <button
                  type="button"
                  className={`btn ${notificationsEnabled ? '' : 'btn-primary'}`}
                  onClick={() =>
                    onUpdateNotificationSettings(!notificationsEnabled, defaultRemindDaysBefore)
                  }
                >
                  {notificationsEnabled ? <BellOff size={15} /> : <Bell size={15} />}
                  {notificationsEnabled ? 'Bildirimleri Duraklat' : 'Bildirimleri Aç'}
                </button>
              )}

              <button type="button" className="btn" onClick={handleSendTest}>
                <Send size={15} />
                Test Bildirimi Gönder
              </button>

              <button
                type="button"
                className="btn"
                disabled={reminders.length === 0}
                onClick={() => downloadRemindersIcs(reminders)}
                title="Telefon ve bilgisayar takviminize aylık otomatik 1 gün öncesi alarm olarak ekleyin"
              >
                <CalendarPlus size={15} />
                Takvime Aktar (.ics)
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label
                htmlFor="default-remind-days"
                style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}
              >
                Varsayılan Hatırlatma:
              </label>
              <select
                id="default-remind-days"
                className="select"
                value={defaultRemindDaysBefore}
                onChange={(e) =>
                  onUpdateNotificationSettings(notificationsEnabled, Number(e.target.value))
                }
              >
                <option value={1}>1 gün önce (Önerilen)</option>
                <option value={2}>2 gün önce</option>
                <option value={3}>3 gün önce</option>
                <option value={5}>5 gün önce</option>
                <option value={0}>Ödeme günü</option>
              </select>
            </div>
          </div>

          {testFeedback && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary-text)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {testFeedback}
            </div>
          )}

          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
            • <strong>Kredi, Kredi Kartı ve KMH</strong> ödeme günleri banka ürünlerinizden otomatik
            alınır. <strong>Kira, Aidat ve Faturalarınızı</strong> aşağıdan ekleyebilirsiniz.
            <br />• Uygulama kapalıyken bile telefonunuzdan kesin alarm almak için{' '}
            <strong>Takvime Aktar (.ics)</strong> dosyasıyla tüm aylık ödemelerinizi Google/Apple
            Takvim’e 1 gün öncesi alarmlı olarak tek tıkla ekleyebilirsiniz.
          </p>
        </div>
      </section>

      {/* Quick Add Recurring Payment Buttons */}
      <div className="toolbar">
        <div>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Ödeme Takvimi & Sabit Ödemeler ({reminders.length})
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            {dueAlerts.length > 0
              ? `${dueAlerts.length} ödeme için bildirim zamanı geldi (yarın veya bugün).`
              : 'Tüm yaklaşan banka borçları ve sabit ödemeleriniz gün sırasına göre listelenir.'}
          </p>
        </div>

        <div className="filter-controls">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onAddRecurring('Kira', 'Ev Kirası')}
          >
            <Plus size={14} />
            Kira Ekle
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onAddRecurring('Aidat', 'Site Aidatı')}
          >
            <Plus size={14} />
            Aidat Ekle
          </button>
          <button
            id="add-recurring-btn"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onAddRecurring()}
          >
            <Plus size={14} />
            Sabit Ödeme Ekle
          </button>
        </div>
      </div>

      {/* Unified Upcoming Payments & Bank Products */}
      <div className="grid-main-side">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Tüm Yaklaşan Ödemeler</h2>
              <p className="panel-subtitle">
                Kredi, Kredi Kartı, KMH, Kira, Aidat ve Faturalar
              </p>
            </div>
            <Clock size={18} style={{ color: 'var(--text-muted)' }} />
          </div>

          <div className="panel-body">
            {reminders.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 12px' }}>
                <div className="empty-icon">
                  <Bell size={22} />
                </div>
                <h3 className="empty-title">Henüz tanımlı ödeme hatırlatıcısı yok</h3>
                <p className="empty-desc">
                  Kira, aidat, fatura ekleyerek veya bankalarınıza kredi, kredi kartı ve KMH
                  tanımlayarak 1 gün öncesinden otomatik bildirim alabilirsiniz.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onAddRecurring('Kira', 'Ev Kirası')}
                >
                  <Plus size={14} />
                  İlk Sabit Ödemeyi Ekle
                </button>
              </div>
            ) : (
              reminders.map((item) => (
                <div
                  key={item.id}
                  className={`due-row ${item.isDueAlert && !item.isPaidThisMonth ? 'due-row-alert' : ''}`}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span
                        className={`badge ${
                          item.source === 'loan'
                            ? 'badge-loan'
                            : item.source === 'credit_card'
                            ? 'badge-credit_card'
                            : item.source === 'kmh'
                            ? 'badge-kmh'
                            : 'badge-neutral'
                        }`}
                      >
                        {item.sourceLabel}
                      </span>
                      <strong style={{ fontSize: 13.5 }}>{item.title}</strong>
                      {item.isPaidThisMonth && (
                        <span className="badge badge-account">
                          <CheckCircle2 size={11} />
                          Bu Ay Ödendi
                          {item.paidAmountThisMonth
                            ? ` (${formatMoney(item.paidAmountThisMonth, item.currency)})`
                            : ''}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                      {item.subtitle} • {item.remindDaysBefore} gün önce hatırlat
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontSize: 13.5, fontWeight: 700 }}>
                        {formatMoney(item.amount, item.currency)}
                      </div>
                      {!item.isPaidThisMonth && (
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
                            ? 'Bugün Son Gün'
                            : item.daysLeft === 1
                            ? 'Yarın (1 gün)'
                            : `${item.daysLeft} gün kaldı`}
                        </span>
                      )}
                    </div>

                    {!item.isPaidThisMonth ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onPayReminder(item)}
                      >
                        Öde
                      </button>
                    ) : item.product ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onPayReminder(item)}
                      >
                        Ek Öde
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Manage Recurring Fixed Payments (Kira, Aidat, Faturalar) */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Kayıtlı Sabit Ödemeler</h2>
              <p className="panel-subtitle">Kira, aidat, fatura ve abonelikleriniz</p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onAddRecurring()}
            >
              <Plus size={14} />
              Ekle
            </button>
          </div>

          <div className="panel-body">
            {recurringPayments.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 8px' }}>
                <p className="empty-desc">
                  Henüz kira, aidat veya fatura eklenmedi. Banka kredisi, kart ve KMH
                  ödemeleriniz sol listede otomatik takip edilir.
                </p>
              </div>
            ) : (
              recurringPayments.map((rec) => (
                <div key={rec.id} className="due-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong
                        style={{
                          fontSize: 13.5,
                          opacity: rec.isActive ? 1 : 0.55,
                        }}
                      >
                        {rec.title}
                      </strong>
                      <span className="badge badge-neutral">{rec.category}</span>
                      {!rec.isActive && <span className="badge badge-kmh">Duraklatıldı</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      <span className="mono">{formatMoney(rec.amount, rec.currency)}</span> • Ayın{' '}
                      {rec.dueDay}. günü • {rec.remindDaysBefore} gün önce uyar
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      title={rec.isActive ? 'Hatırlatıcıyı Duraklat' : 'Hatırlatıcıyı Aç'}
                      aria-label={rec.isActive ? 'Duraklat' : 'Etkinleştir'}
                      onClick={() => onToggleRecurringActive(rec)}
                    >
                      {rec.isActive ? <Bell size={14} /> : <BellOff size={14} />}
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label={`${rec.title} düzenle`}
                      onClick={() => onEditRecurring(rec)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label={`${rec.title} sil`}
                      onClick={() => onDeleteRecurring(rec)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
