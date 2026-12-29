# Kişisel Bütçe

Bilgisayar ve telefonda gerçek zamanlı senkronize çalışan, masaüstü ve mobil uygulama (PWA) olarak kurulabilen kişisel bütçe ve bankacılık yönetim uygulaması.

## Özellikler

- **Banka Yönetimi:** Hazır Türk bankaları (Ziraat, Garanti BBVA, İş Bankası, Yapı Kredi, Akbank, QNB, Enpara, VakıfBank, Halkbank, DenizBank, TEB, Kuveyt Türk) veya özel banka ekleme.
- **4 Bankacılık Ürün Türü:**
  - **Hesaplar:** Vadesiz, vadeli, altın ve döviz hesapları + IBAN kopyalama.
  - **Krediler:** İhtiyaç, konut, taşıt kredisi; kalan borç, aylık taksit, ödenen/toplam taksit ilerleme çubuğu, faiz oranı ve taksit ödeme günü.
  - **Kredi Kartları:** Toplam limit, güncel borç, kalan limit grafiği, hesap kesim ve son ödeme günü.
  - **KMH (Ek Hesap):** KMH limiti, kullanılan tutar, tahmini aylık faiz (KKDF + BSMV dahil) ve ödeme takibi.
- **Otomatik Bakiye Güncelleyen İşlemler:** Gelir, gider, borç ödemesi (kredi taksiti / kart / KMH) ve hesaplar arası transferlerde ilgili banka ürünleri atomik olarak güncellenir.
- **Aylık Bütçe Planı ve Grafikler:** Kategori bazlı harcama limitleri, aylık nakit akışı, yaklaşan ödeme takvimi, kategori dağılımı ve banka bazlı varlık/borç kıyaslaması.
- **Veritabanı Tabanlı Koyu & Açık Tema:** Tema tercihiniz bulut veritabanına kaydedilir ve bilgisayar/telefon arasında senkronize olur.
- **Masaüstü & Mobil Senkronizasyon (PWA):** Aynı Google hesabıyla giriş yaptığınız tüm cihazlarda veriler anlık olarak eşitlenir; iOS, Android, Windows ve macOS cihazlara bağımsız uygulama gibi kurulabilir.

## Yerel Geliştirme

```bash
npm install
npm run dev
```

## Üretim Derlemesi

```bash
npm run build
npm start
```
