# YouTube connection setup / YouTube bağlantısı kurulumu

Türkçe: [aşağıda](#türkçe). English first.

## English

Automatic upload and reading your own channel's numbers need a Google "OAuth client" that **you** create once. It is free, it lives in your own Google Cloud project, and the keys never leave your computer. Without it everything else still works and you upload by hand in YouTube Studio.

### 1. Make the client (once, about 10 minutes)

1. Open https://console.cloud.google.com and sign in with any Google account. Create a project (name it "Channel Office").
2. **APIs & Services → Library** → search "YouTube Data API v3" → **Enable**.
3. **APIs & Services → OAuth consent screen** (Google may call it "Google Auth platform") → **Get started**. App name "Channel Office", your email, audience **External**, your email again, accept the terms, **Create**.
4. **Audience → Test users → Add users**: add **every Google account** that owns a channel you will connect (up to 100).
5. **Clients → Create client**, type **Desktop app**, name "Channel Office", **Create**, then **Download JSON**.
6. Save that file as `google-client.json` in your user folder's `.channel-office` folder:
   - Windows: `C:\Users\<you>\.channel-office\google-client.json`
   - Mac / Linux: `~/.channel-office/google-client.json`
   Never paste the file's contents into a chat.
7. Check: `npm run youtube -- status`. It should say the client file was found.

### 2. Keep the connection alive: publish the app

While the app is in "Testing", Google expires the connection every **7 days**. To avoid that: **Audience → Publish app → Confirm**. The status becomes "In production". Nobody else can use your app unless you give them the client file; only you and the accounts you connect do. If Google asks for a homepage or privacy URL, use your channel link and the project's `PRIVACY.md` on GitHub. (Google may complain that github.com is not an authorized domain; you can publish anyway.)

### 3. Connect a channel (once per channel)

Say "YouTube'u bağla" / "Connect YouTube" in Claude Code and name the channel, or run `npm run youtube -- connect "workspace/channels/<channel>"`. The browser opens:

- Choose the Google account **that owns that channel**.
- Google shows "Google hasn't verified this app": click **Advanced → Go to Channel Office (unsafe)**. It is your own app, so this is expected.
- Allow the YouTube permissions. The command prints the channel name; confirm it is the right one.

Each channel folder has its own connection (`youtube.json` in the folder, token in `~/.channel-office/tokens/`), so channels on different Google accounts work side by side. Check with `npm run youtube -- status`.

### Publish times

`npm run schedule -- config "<channel folder>" --days tue,fri --time 18:00 --tz Europe/Istanbul` saves the channel's rhythm. After that every new video gets the next free slot as its `publishAt`: it is uploaded private and YouTube makes it public at that time. `npm run schedule -- calendar "<channel folder>"` shows all videos and times.

### Problems

| Message | What to do |
| --- | --- |
| `invalid_grant` / "token expired" | The app was still in Testing (7 days) or access was removed. Publish the app (step 2), then connect again. |
| "Access blocked: app not verified" with no Advanced link | The Google account is not in **Test users** (step 1.4) |
| "quota exceeded" | The free YouTube API quota is about 6 uploads a day; try tomorrow |
| Video stays private after upload | An unverified API project keeps API uploads private; use `publishAt`, or make it public in Studio |
| Wrong channel connected | Run connect again and choose the right account |

## Türkçe

Otomatik yükleme ve kendi kanalının rakamlarını okumak için **senin** bir kez oluşturacağın bir Google "OAuth istemcisi" gerekir. Ücretsizdir, kendi Google Cloud projende durur, anahtarlar bilgisayarından çıkmaz. Bu olmadan da her şey çalışır; videoyu YouTube Studio'dan elle yüklersin.

### 1. İstemciyi oluştur (bir kez, yaklaşık 10 dakika)

1. https://console.cloud.google.com adresini aç, herhangi bir Google hesabıyla gir. Bir proje oluştur ("Channel Office").
2. **API'ler ve Hizmetler → Kitaplık** → "YouTube Data API v3" ara → **Etkinleştir**.
3. **API'ler ve Hizmetler → OAuth izin ekranı** ("Google Auth platform" da denebilir) → **Başlayın**. Uygulama adı "Channel Office", e-postan, kitle **Harici**, e-postan, şartları kabul et, **Oluştur**.
4. **Kitle → Test kullanıcıları → Kullanıcı ekle**: bağlayacağın her kanalın sahibi olan **her Google hesabını** ekle (en fazla 100).
5. **İstemciler → İstemci oluştur**, tür **Masaüstü uygulaması**, ad "Channel Office", **Oluştur**, sonra **JSON'u indir**.
6. Dosyayı `google-client.json` adıyla kullanıcı klasöründeki `.channel-office` klasörüne koy:
   - Windows: `C:\Users\<sen>\.channel-office\google-client.json`
   - Mac / Linux: `~/.channel-office/google-client.json`
   Dosyanın içeriğini asla bir sohbete yapıştırma.
7. Kontrol: `npm run youtube -- status`. İstemci dosyasının bulunduğunu söylemeli.

### 2. Bağlantı düşmesin: uygulamayı yayınla

Uygulama "Test" durumundayken Google bağlantıyı her **7 günde** bir düşürür. Bunu önlemek için: **Kitle → Uygulamayı yayınla → Onayla**. Durum "Üretimde" olur. İstemci dosyasını vermediğin sürece başkası uygulamanı kullanamaz. Google ana sayfa veya gizlilik adresi isterse kanal bağlantını ve projedeki `PRIVACY.md` dosyasının GitHub adresini kullan. (Google github.com'un yetkili alan adı olmadığını söyleyebilir; yine de yayınlayabilirsin.)

### 3. Kanalı bağla (her kanal için bir kez)

Claude Code'da "YouTube'u bağla" de ve kanalı söyle, ya da `npm run youtube -- connect "workspace/channels/<kanal>"` çalıştır. Tarayıcı açılır:

- **O kanalın sahibi olan** Google hesabını seç.
- Google "Google bu uygulamayı doğrulamadı" der: **Gelişmiş → Channel Office'e git (güvenli değil)**. Uygulama senin kendi uygulaman, bu normal.
- YouTube izinlerini ver. Komut kanal adını yazar; doğru kanal olduğunu onayla.

Her kanal klasörünün kendi bağlantısı vardır (klasörde `youtube.json`, token `~/.channel-office/tokens/` içinde), bu yüzden farklı Google hesaplarındaki kanallar yan yana çalışır. Kontrol: `npm run youtube -- status`.

### Yayın zamanları

`npm run schedule -- config "<kanal klasörü>" --days tue,fri --time 18:00 --tz Europe/Istanbul` kanalın ritmini kaydeder. Bundan sonra her yeni video bir sonraki boş zamanı `publishAt` olarak alır: video özel yüklenir, YouTube o saatte herkese açar. `npm run schedule -- calendar "<kanal klasörü>"` tüm videoları ve zamanları gösterir.

### Sorunlar

| Mesaj | Ne yapmalı |
| --- | --- |
| `invalid_grant` / "token süresi doldu" | Uygulama hâlâ Test durumundaydı (7 gün) ya da erişim kaldırıldı. Uygulamayı yayınla (adım 2), sonra yeniden bağla. |
| "Erişim engellendi: uygulama doğrulanmadı", Gelişmiş bağlantısı yok | Google hesabı **Test kullanıcıları** listesinde değil (adım 1.4) |
| "quota exceeded" | Ücretsiz YouTube API kotası günde yaklaşık 6 yükleme; yarın dene |
| Yüklemeden sonra video özel kalıyor | Doğrulanmamış API projesi yüklemeleri özel tutar; `publishAt` kullan ya da Studio'dan herkese aç |
| Yanlış kanal bağlandı | Connect'i yeniden çalıştır, doğru hesabı seç |
