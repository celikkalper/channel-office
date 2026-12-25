# Connecting Instagram

*(Türkçesi aşağıda.)*

The office posts through Meta's official interface, with **your own** Meta app. Meta reviews apps that work for other people's accounts; an app that only serves accounts you manage needs no review. Checked in December 2026; Meta moves its menus often.

**Once, for all your accounts**

1. [business.facebook.com](https://business.facebook.com): create a business portfolio.
2. [developers.facebook.com](https://developers.facebook.com) → My Apps → Create app → use case for managing messaging and content on Instagram. Link it to the portfolio (App settings → Basic → Verification / business portfolio).
3. Use cases → Customize → **API setup with Unified login** → create a configuration. Tick `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments` and `instagram_manage_insights`; token expiration: **Never**.

**For every Instagram account**

1. In the Instagram app: Settings → Account type and tools → switch to a professional account. The account must be public.
2. business.facebook.com → Settings → Accounts → Instagram accounts → Add.
3. In the Meta app, "Generate access tokens" → Add account → enter the user name. Then, signed in as that account on a computer, accept the invitation at [instagram.com/accounts/manage_access](https://www.instagram.com/accounts/manage_access/) (Tester invites).
4. Say `Connect Instagram` in the office. It opens a page on your own computer. Press **Generate token** at Meta, choose the portfolio and the account, copy the token and paste it on that page. Never paste it in the chat.

**Pictures:** Reels and story videos go straight from your computer to Meta. Meta does not accept pictures that way; it wants to fetch them from a web address. `npm run instagram -- pictures on` installs Cloudflare's free tunnel program (cloudflared, no account, [their terms](https://www.cloudflare.com/website-terms/) apply). While a post goes out, exactly its pictures can be reached at a random address, and nothing else of your computer; then the address is gone.

**Times:** Meta's interface has no scheduling. The office posts at the time you approved, so the computer and the office must be on. If it was off, it still posts within three hours; after that it tells you instead.

---

# Instagram'ı bağlama

Ofis, Meta'nın resmî arayüzüyle ve **senin kendi** Meta uygulamanla paylaşır. Meta, başkalarının hesaplarında çalışan uygulamaları incelemeden geçirir; yalnızca yönettiğin hesaplara hizmet eden uygulamaya inceleme gerekmez. Aralık 2026'da kontrol edildi; Meta menülerini sık değiştirir.

**Bir kez, bütün hesaplar için**

1. [business.facebook.com](https://business.facebook.com): bir işletme portföyü oluştur.
2. [developers.facebook.com](https://developers.facebook.com) → Uygulamalarım → Uygulama oluştur → Instagram'da mesajlaşma ve içerik yönetimi kullanım alanı. Uygulamayı portföye bağla (Uygulama ayarları → Temel → işletme portföyü).
3. Kullanım alanları → Özelleştir → **Unified login ile API kurulumu** (API setup with Unified login) → yapılandırma oluştur. `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments` ve `instagram_manage_insights` izinlerini işaretle; belirteç süresi: **Hiçbir zaman** (Never).

**Her Instagram hesabı için**

1. Instagram uygulamasında: Ayarlar → Hesap türü ve araçlar → profesyonel hesaba geç. Hesap herkese açık olmalı.
2. business.facebook.com → Ayarlar → Hesaplar → Instagram hesapları → Ekle.
3. Meta uygulamasında "Erişim belirteçleri oluştur" (Generate access tokens) → Hesap ekle → kullanıcı adını yaz. Sonra bilgisayarda o hesapla giriş yapmışken [instagram.com/accounts/manage_access](https://www.instagram.com/accounts/manage_access/) sayfasında test davetini kabul et.
4. Ofiste `Instagram'ı bağla` de. Kendi bilgisayarında bir sayfa açılır. Meta'da **Belirteç oluştur** (Generate token) düğmesine bas, portföyü ve hesabı seç, çıkan metni kopyalayıp o sayfaya yapıştır. Sohbete asla yapıştırma.

**Resimler:** Reels ve hikâye videoları doğrudan bilgisayarından Meta'ya gider. Meta resimleri böyle kabul etmiyor, bir internet adresinden kendisi almak istiyor. `npm run instagram -- pictures on` Cloudflare'in ücretsiz tünel programını kurar (cloudflared, hesap gerekmez, [kendi koşulları](https://www.cloudflare.com/website-terms/) geçerlidir). Paylaşım sürerken yalnızca o gönderinin resimleri rastgele bir adresten görünür, bilgisayarındaki başka hiçbir şey görünmez; sonra adres kapanır.

**Saatler:** Meta'nın arayüzünde zamanlama yok. Ofis, onayladığın saatte kendisi paylaşır; bilgisayar ve ofis açık olmalı. Kapalıysa üç saat içinde açıldığında yine paylaşır, daha geç kalırsa paylaşmaz ve sana söyler.
