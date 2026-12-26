# Framecrew

[English](README.md) · **Türkçe**

YouTube kanalını senin için kuran ve yöneten bir yapay zekâ ajan ofisi; yeni ya da mevcut kanal için. On dokuz Claude ajanı küçük bir medya şirketi gibi yedi departmanda çalışır; sen onları 3D ofiste izler ve kararları verirsin.

**Web sitesi ve canlı demo:** [framecrew.flagraph.com](https://framecrew.flagraph.com/tr/)

![Framecrew Türkçe](docs/screenshot-tr.jpg)

- **Kendi Claude planınla çalışır.** Ofis için API anahtarı ya da ek abonelik gerekmez. Her şey bilgisayarında, Claude Desktop'ın Code sekmesinde (ya da Claude Code'da) çalışır.
- **Önemli her adımı sen onaylarsın.** Fikir, senaryo, bitmiş video ve kredi harcayan her şey ofis ekranındaki Kurucu Odası'na gelir.
- **Araçlarını sen seçersin.** Seslendirme için ai33 ya da ElevenLabs, görsel için Canva, görsel ve klip için Google Flow, Higgsfield ya da Topview; istersen kendi dosyalarını koyarsın.
- **Her aşamada sürüm noktası.** Bir aşama kötü giderse işi ekrandan ya da sohbetten o aşamanın başına döndürürsün.
- **Müzik, efekt ve yükleme.** YouTube Ses Kitaplığı'ndan, kendi dosyalarından ya da ElevenLabs'tan arka plan müziği ve efekt; istersen kendi Google bağlantınla kanalına otomatik yükleme.
- **Türkçe ve İngilizce.** Ekran, ajanların notları ve raporlar ofis diliyle gelir; her kanalın video dili ayrıdır.

## Neler yapar

| Sohbete yaz | Ne olur |
| --- | --- |
| `Yeni kanal kur` | Niş önerileri, kanal adı, marka dosyası, ses ve ilk 10 video fikri |
| `Mevcut kanalı bağla` | Var olan kanalını inceler, videolarından profil, stil ve plan dosyalarını çıkarır |
| `Kanal analizi` | Pazar ve rakip analizi; istersen kendi master prompt dosyanla (.md, .txt, .docx) |
| `Hazır doküman ekle` | Elindeki analiz ya da plan dokümanını kanal dosyalarına böler |
| `Instagram'ı kur` | Bir kanal ya da tek başına bir profil için profil metni, konular, görünüm, ritim ve ilk gönderi fikirleri |
| `Instagram'ı bağla` | Ofis o hesapta, onayladığın saatte kendisi paylaşır |
| `Videodan Instagram` | Bitmiş videodan carousel, Reels ve hikâyeler |
| `Yeni gönderi: <konu>` | Araştırılmış, yazılmış ve çizilmiş, paylaşmaya hazır carousel, tek görsel ya da hikâye |
| `Yeni video` | Fikir → araştırma → senaryo → doğruluk kontrolü → görsel → ses → müzik ve efekt → kurgu (Remotion) → kapak → kalite kontrol → yayın paketi → yükleme |
| `Yeni senaryo: <konu>` | Yalnızca araştırma ve kaynaklı senaryo |
| `Video sonucu` | YouTube Studio verisi ve yorumlardan dersler |
| `Ofis ayarları` | Dili ve sağlayıcıları değiştirir |
| `YouTube'u bağla` | Otomatik yükleme ve kendi video verilerin için kanalını bağlar |
| `Geri al` | İşi önceki bir aşamaya döndürür |
| `Kanal planı` | Yayın takvimini gösterir, boş yerleri fikirlerle doldurur |
| `Yeni kısa video: <konu>` | YouTube Shorts, Reels ya da TikTok için dikey video |
| `Videodan kısalar` | Biten uzun videodan 2-5 an seçip Short yapar |
| `Ofisi güncelle` | `git pull` sonrası değişen ajanları ve ayarları kopyalar |

İngilizce komutlar da çalışır (`New channel`, `New video`…). Ofis videoyu, kapağı, altyazıyı ve metinleri hazırlar; sonunda yüklemeyi kendin mi yapacağını yoksa ofisin mi yükleyeceğini seçersin (varsayılan özel).

**Master prompt**'unu ofis ekranının üstündeki Master prompt düğmesiyle eklersin (.md, .txt ya da .docx). Kanal analizi ve yeni kanal kurulumu seçtiğin prompt'a göre yapılır.

## Gerekenler

- Windows, macOS ya da Linux
- [Node.js](https://nodejs.org) 22 ya da üstü
- [Claude Desktop](https://claude.ai/download) ve ücretli bir Claude planı (Pro ya da üstü). Windows'ta Code sekmesi için [Git for Windows](https://git-scm.com/downloads/win) gerekebilir.
- İsteğe bağlı, üretim için: bir seslendirme ve bir görsel sağlayıcısında hesap (bkz. [Sağlayıcılar](#sağlayıcılar)). Yoksa ajanlar promptları hazırlar, dosyaları sen eklersin.

## Kurulum

```bash
git clone https://github.com/celikkalper/framecrew.git
cd framecrew
npm run office        # ilk seferde paketleri kurar, sonra ofisi tarayıcıda açar
```

Windows'ta bunun yerine `start-office.cmd` dosyasına çift tıklayabilirsin.

Sonra Claude Desktop'ta:

1. **Code** sekmesini aç ve `framecrew` klasörünü seç.
2. `Ofisi kur` yaz. Claude ajanları ve ayarları kopyalar, dilini ve sağlayıcılarını sorar. Dosya değişikliklerine izin ver.
3. O sohbeti kapat, aynı klasörde yeni sohbet aç. `office` MCP sunucusu için izin sorulursa ver.
4. `Yeni kanal kur` ya da `Yeni video` yaz.

İlk video kurgusunda Remotion bir kez tarayıcı bileşeni indirir; bu yüzden biraz uzun sürer.

## Her gün

- Ofisi aç: `npm run office` (ya da `start-office.cmd`, ya da Claude'a "ofisi aç" de).
- **Kanallar ve işler:** ekranda klasördeki her kanal için bir sekme vardır. Her sohbete bir iş ver; farklı kanallardaki işler yan yana yürür, her birinin onayı ayrıdır. Aynı kanaldaki iki iş plan dosyalarını paylaşır, ajanlar buna dikkat eder; aynı videoda iki iş başlarsa ofis durup sorar. Render'lar birbirini bekler.
- **Her yapay zekâ aracına bir ofis:** Claude için bir klasör, Antigravity için başka bir klasör kullanabilirsin. Her ofis adının yanında aracını gösterir ve kendi adresinde açılır: 5173 doluysa boş bir adres seçip yazar.
- **Küçük ekranda** her şey tek sütundadır. Ofis yalnızca çalıştığı bilgisayardan açılır; telefon ağ üzerinden bağlanamaz.
- Kapat: `npm run office:stop` (ya da `stop-office.cmd`).
- İşi Claude sohbetinden ver; ilerlemeyi <http://127.0.0.1:5173> adresindeki ofis ekranından izle ve onayla.
- Dili ekrandaki TR / EN düğmeleriyle değiştir.

## Güncelleme

Yeni sürüm çıkınca ofis ekranı haber verir. Windows'ta `update-office.cmd` dosyasına çift tıkla ya da şunu çalıştır:

```bash
npm run update
```

Ofisi kapatır, yeni sürümü uygular, gerekenleri kurar ve ofisi yeniden açar. Senin (ya da bir ajanın) klasörde yaptığı değişiklikler korunur; yeni sürüm aynı satırları değiştiriyorsa hiçbir şey uygulanmaz ve dosyaların adı söylenir. Sonra Claude Code'da `Ofisi güncelle` de ve yeni bir sohbet aç; Gemini CLI, Antigravity ve Codex'in dosyalarını güncelleme kendisi yeniler, yalnızca yeni sohbet aç.

1.13.0'dan eski bir sürümden mi geliyorsun (onda `npm run update` yok)? Bir kez: `npm run office:stop`, `git stash`, `git pull --no-edit`, `git stash pop`, `npm run setup`, diğer araçlar için de `npm run setup:gemini` / `setup:antigravity` / `setup:codex`. (`git stash` ve `git stash pop` yalnızca dosya değiştirdiysen gerekir.)

## Sağlayıcılar

Kurulumda ya da sonradan `Ofis ayarları` ile seçilir; `workspace/office.config.json` dosyasına yazılır.

| Sağlayıcı | Ne için | Nasıl bağlanır |
| --- | --- | --- |
| [ai33](https://ai33.pro) | Ses | ai33.pro hesabınla ai33 eklentisi ya da MCP sunucusu |
| [ElevenLabs](https://elevenlabs.io) | Ses | Claude Desktop → Ayarlar → Connectors → ElevenLabs, ya da `https://api.elevenlabs.io/v1/mcp` adresine özel connector |
| Google Flow | Görsel, klip | Bilgisayarında çalışan Flow MCP sunucusu |
| [Higgsfield](https://higgsfield.ai/mcp) | Görsel, klip | `https://mcp.higgsfield.ai/mcp` adresine özel connector |
| Canva (Claude Connectors) | Görsel, kapak, başlık kartı | Ayarlar → Connectors → Canva |
| [Topview](https://topview.ai/mcp) | Görsel, klip | `https://mcp.topview.ai/mcp` adresine özel connector |
| YouTube Ses Kitaplığı | Müzik, efekt | YouTube hesabınla oturum açık Claude in Chrome |
| Kendi kitaplığın | Müzik, efekt | Dosyaları `workspace/library/music/` ve `workspace/library/sfx/` klasörlerine koy |
| Elle | Hepsi | Kendi dosyalarını videonun `audio/`, `assets/` ve `sound/` klasörlerine koy |

Her sağlayıcı kendi hesabını ve kredini kullanır. Ofis harcamadan önce her zaman tahmini gösterir ve sorar.

### Görseller için Canva kullanımı

1. Claude Desktop'ta Ayarlar → Connectors → Canva'yı aç ve giriş yap.
2. `Ofis ayarları` de ve görsel sağlayıcısı olarak `canva`'yı seç (ya da `workspace/office.config.json` içine `"images": "canva"` yaz).
3. Videoyu her zamanki gibi başlat. Üretim onayı kartında kaç görsel üretileceği gösterilir; onayladıktan sonra görsel yönetmen her sahne görselini Canva'nın görsel üreticisiyle yapar (video için 16:9, Short için 9:16) ve videonun `assets/` klasörüne kaydeder. Kapak tasarımcısı Canva'da düzenlenebilir kapak ve başlık kartı da hazırlayabilir.

Görsellerin içine yazı konmaz; başlıklar ve altyazılar render sırasında eklenir. Sağlayıcıyı değiştirdikten sonra araçların yüklenmesi için yeni bir sohbet aç.

## YouTube'a yükleme (isteğe bağlı)

Adım adım kurulum (Türkçe ve İngilizce): [docs/youtube-setup.md](docs/youtube-setup.md). Yayın saatleri: `npm run schedule -- config "<kanal klasörü>" --days tue,fri --time 18:00 --tz Europe/Istanbul`; sonra her yeni video sıradaki boş saati alır ve kendiliğinden herkese açılır. Takvimi görmek ve doldurmak için `Kanal planı` de.

Ofis, YouTube'un resmi Data API'si ile senin kendi Google Cloud projen üzerinden yükler; hesabını başka bir servis görmez:

1. [Google Cloud Console](https://console.cloud.google.com)'da proje aç, **YouTube Data API v3**'ü etkinleştir, OAuth izin ekranını External olarak kur ve kendini test kullanıcısı olarak ekle.
2. Türü **Desktop app** olan bir **OAuth client ID** oluştur ve JSON dosyasını `~/.channel-office/google-client.json` olarak kaydet (Windows'ta `C:\Users\<sen>\.channel-office\google-client.json`).
3. `npm run youtube -- connect "workspace/channels/<kanal>"` çalıştır (ya da Claude'a `YouTube'u bağla` de) ve tarayıcıda **o kanalın kendi Google hesabını** seçip izin ver. Bağlayacağın her Google hesabını 1. adımda test kullanıcısı olarak ekle.

Her kanalın kendi bağlantısı vardır; kanalları farklı hesaplarda yönetebilirsin ve yeni bir bağlantı bir diğerini silmez. `npm run youtube -- status` bağlı kanalları listeler; yükleme, `brand` ve `videos` komutları her zaman verilen kanal klasörünün bağlantısını kullanır, hesapta o kanal yoksa durur.

Yüklemeler başlık, açıklama, etiket, kapak ve altyazıyla, sen başka seçmedikçe **özel** olarak yapılır. Google doğrulanmamış projelerden gelen yüklemeleri özel tutabilir; YouTube Studio'dan herkese açık yaparsın. Erişim anahtarı proje dışında, `~/.channel-office/tokens/` içinde durur.

## Instagram'da paylaşım (isteğe bağlı)

Adım adım kurulum: [docs/instagram-setup.md](docs/instagram-setup.md). Ofis, kendi ücretsiz Meta uygulamanla ve Meta'nın resmî arayüzüyle Reels, carousel, resim ve hikâye paylaşır; her birini yalnızca sen onayladıktan sonra. `Instagram'ı bağla` de; erişim belirteci kendi bilgisayarında açılan sayfaya yapıştırılır ve `~/.channel-office/instagram/` içinde kalır. Meta'nın arayüzünde zamanlama olmadığı için paylaşım saatinde bilgisayar ve ofis açık olmalı. Bağlantı kurmazsan elle paylaşırsın, takvim hatırlatır.

## Her video kendine özgüdür

Senaryo yazarı her videoyu planlar (`treatment.md`: açılış tipi, yapı, tempo, bakış açısı); böylece video kanalın son videolarından farklı olur ve kalite kontrol tekrarı görürse DÜZELT der. Render da her videoya kendi görünüşünü verir: sahne hareketi, geçişler, altyazı stili ve renk tonu, `scenes.json` belirtmediyse video klasörünün adından seçilir ve `output/treatment.json` dosyasına yazılır.

## Kısa videolar, hız, hafıza

- **Shorts, Reels, TikTok:** `Yeni kısa video: <konu>` ya da `Videodan kısalar` de. Dikey videolar kelime kelime büyük altyazı alır, her platform için ayrı metin hazırlanır. Çıktıkları uzun videonun klasöründe dururlar: `videos/<video>/shorts/`, `instagram/` ve `tiktok/`; tek başına yapılan kısa video `videos/shorts/` altına gider. Platformları kanalın `profile.md` dosyasına yaz.
- **Şu an yapılan iş:** aşamaların üstündeki çubuk çalışan ajanı ve görevini, render'ı ya da onayını bekleyen kartı kalan süreyle gösterir. Görseller ve ses kayıtları geldikçe sayılır; diğer işlerde tahmin, aynı işin bu ofiste daha önce ne kadar sürdüğünden çıkar (`workspace/.office/durations.json`), yani her videoda iyileşir.
- **Render ilerlemesi:** video render edilirken ofis ekranında yüzdeyi ve tahmini kalan süreyi gösteren bir çubuk görünür (taslak ve son render için; başarısız render de gösterilir). Tahmin, ölçmeye yetecek kadar ilerleme olunca, birkaç saniye sonra çıkar. `npm run render` komutunu kendin çalıştırırsan aynı satırlar terminalde de yazılır.
- **Daha hızlı render:** `npm run render -- <video klasörü> --draft` (yarım boyut, kontrol için); kurgu şablonu bir kez derlenir ve yeniden kullanılır. Varsayılan olarak render işlemcinin yarısını düşük öncelikle kullanır, sen çalışmaya devam edersin; `workspace/office.config.json` içine `"render": { "cores": 8, "priority": "normal", "gpu": true }` yazarsan hızlanır. `gpu` açıkken ekran kartı çizer ve kodlar; olmazsa render kendiliğinden işlemciyle biter.
- **Süreler:** her işin sonunda ofis hangi aşama ve ajanın en çok sürdüğünü söyler (`timings.json`).
- **Hafıza:** her kanalın `memory.md` dosyası kalıcı kararlarını tutar ve her işin başında okunur.
- **Takvim:** ofis ekranının ilk sekmesi bütün kanalların yayın tarihlerini, boş yayın günlerini ve ilgilenmen gerekenleri gösterir. Planlarındaki tarihleri almak için bir kez `Takvimi doldur` yaz; `YouTube'dan yenile` yüklenen videoların gerçek durumunu okur, orada hiçbir şeyi değiştirmez.
- **Telefon bildirimleri:** takvimdeki "Bildirimleri aç" düğmesi; telefonun her yayından önce hatırlatır, onayın beklenince haber verir. Yalnızca ücretsiz ntfy uygulaması ve bir kod gerekir, hesap gerekmez.
- **Obsidian (isteğe bağlı):** `workspace/office.config.json` içine `"obsidian": { "vault": "<kasan>" }` yaz (ya da `Ofis ayarları` de), açık ofis notları iki dakikada bir kasanla iki yönlü eşitler. `npm run notes -- sync` hemen eşitler; `vault` yanına `"autoSync": false` yazarsan otomatik eşitleme kapanır. Bir tarafta silinen not diğer tarafta kalır. İki ofis varsa klasör adları farklı olmalı: `"folder": "Framecrew-Claude"`.

## Gemini CLI ve Antigravity

Ofis Google'ın ajan araçlarında da çalışır, Claude Code'un yanında (Claude kurulumuna dokunulmaz):

```bash
npm run setup:gemini        # Gemini CLI
npm run setup:antigravity   # Antigravity (uygulama, IDE ve CLI)
```

`GEMINI.md` dosyasını (araca `CLAUDE.md`'yi izlemesini, farklarıyla birlikte söyler), 19 ajanı (`.gemini/agents/` ya da `.agents/agents/`), `office` MCP sunucusunu ve ajanları ofis ekranında gösteren hook'ları yazarlar. Güncellemeden sonra yeniden çalıştır. Sonra klasörü o araçta aç: Gemini CLI'da `/mcp` ve `/agents`'ı kontrol et; Antigravity'de klasöre güven ve Customizations'ı kontrol et. Ofis ekranındaki ajan ayarları (bir ajanı aç) o zaman Haiku / Sonnet / Opus yerine aracın kendi modellerini listeler: Gemini CLI'da Gemini Flash, Gemini Pro ya da oturumun modeli; Antigravity'de hızlı katman, güçlü katman ya da oturumun modeli (alt ajanlar Neon gibi isim değil katman alır). Kurulum komutu aracı `workspace/office.config.json` içine `platform` olarak yazar (`claude`, `gemini` ya da `antigravity`); seçimin ajanın dosyasına yazılır. Sağlayıcıları (ai33, Flow, ElevenLabs…) o aracın MCP ayarlarına da eklemelisin. Araç, Claude'un değil Google hesabının kotasını kullanır. Antigravity'de ajanlar arka planda çalışır; ana ajan bittiklerini `office_agent_status` ile ekrana bildirir.

## Codex (ChatGPT) — deneysel, TEST EDİLMEMİŞTİR

> **Henüz test edilmedi.** Bu kurulum OpenAI'ın Codex belgelerinden yazıldı, Codex'te çalıştırılmadı. Pürüzler olabilir; bozulan şeyi bize söyle.

```bash
npm run setup:codex   # Codex (ChatGPT uygulaması, CLI, IDE)
```

`AGENTS.md` (araç `CLAUDE.md`'yi izler ve her ajanı adıyla başlatır; Codex alt ajanı yalnızca istenince başlatır), 19 ajanı `.codex/agents/*.toml` olarak ve `office` MCP sunucusu ile hook'lar içeren `.codex/config.toml` dosyasını yazar. `AGENTS.md` içindeki kendi yazın ve `config.toml` içindeki kendi ayarların korunur; yalnızca işaretli blok yeniden yazılır. Sonra klasörü Codex'te aç ve projeye güven. Codex hook'ları çalışmadan önce gözden geçirmeni ister (`/hooks`); bunu yapana kadar ofis ekranı ajanların hareketini göstermez ama iş yine de yürür. Sağlayıcıları (ai33, Flow…) Codex'in MCP ayarlarına da ekle. ChatGPT planının kotasını kullanır. Ajan ayarlarında "hızlı" ve "güçlü", `workspace/office.config.json` içindeki `codexModels` adlarını kullanır (varsayılan `gpt-5.4-mini` ve `gpt-5.5`); Codex'in model adları farklıysa değiştir.

## Renkleri seç

[Color Hunt](https://colorhunt.co) sitesini aç, beğendiğin palete tıkla, adres çubuğundaki linki kopyala ve yapıştır: `Palet: https://colorhunt.co/palette/222831393e46ffd369eeeeee`. Renk kodu da olur (`Palet: #222831 #393e46 #ffd369 #eeeeee`). Ofis bütün kanal için mi yoksa yalnızca bu video için mi olduğunu sorar, hangi rengin nerede kullanılacağını söyler; görseller, çizilen klipler, kapaklar, logo ve banner ona uyar. Linki onay kartının not alanına da yazabilirsin.

## Beğendiğin bir videoyu incele

`Videoyu incele: <link ya da dosya>` de (ya da "buna benzer bir video yap: <link>"). Ofis kurguyu ölçer: dakikadaki kesme sayısı, ilk 30 saniyenin geri kalandan farkı, plan süreleri, ana renkler, ses seviyesi, dakikadaki kelime; açılışın ve bütün videonun resimlerini de çıkarır. Sonra alınacakları önerir: ritim ve yapı. Görüntü, ses ve cümle asla alınmaz.

```bash
npm run reference -- setup                                  # bir kez: yt-dlp'yi workspace/tools/ içine indirir
npm run reference -- study "<link ya da dosya>" "workspace/channels/<kanal>"
```

İndirilen video ölçüldükten sonra silinir (`--keep` bırakır). YouTube'un kuralları izinsiz indirmeye izin vermez; link kullanıp kullanmamak senin kararın, elindeki bir dosya da aynı şekilde çalışır. Yalnızca herkese açık videolar, oturum açmadan.

## Kalite denetimleri

Bir videoda her görsel ve klip bir kez kullanılır; klipler başa sarılmaz, ters oynatılmaz. Son render bunu bulursa durur. Uzun bir sahne birden çok çekim (`shots`) alır. Uzun videoların sonuna 12 saniyelik bitiş ekranı eklenir (`scenes.json` içinde `"endScreen": { "text": "...", "seconds": 12 }` ya da `false`); üstündeki video ve abone ol öğeleri YouTube Studio'da yerleştirilir.

Her render kendini ölçer ve video klasöründe `output/check/` içine yazar: bir rapor (siyah ekran, hiçbir şeyin değişmediği yerler, parlamalar, sessizlik, ses seviyesi, tekrar eden, başa saran ya da ters oynayan görseller, eşit uzunlukta sahneler) ve her sahnenin ve açılışın resimleri. Kalite denetçisi raporu okur ve resimlere bakar. Ses -14 LUFS seviyesine getirilir (`workspace/office.config.json` içinde `"render": { "loudness": -16 }` değiştirir, `false` kapatır).

```bash
npm run check -- "<video klasörü>"   # bitmiş videoyu yeniden ölç
npm run videos -- list             # bütün videolar, türüne göre (tidy: kısaları uzun videolarının klasörüne taşır)
npm run words -- "<video klasörü>"   # seslendirmeden önce senaryoyu denetle
npm run visuals -- "<video klasörü>" # renderdan önce görselleri ve klipleri denetle
```

Metin denetimi kaynağı olmayan yerleri, kanalın başka videolarından kopyalanmış cümleleri, `research.md` içinde olmayan sayıları ve kalıp ifadeleri bulur. `Yeni video` ve `Yeni senaryo` akışlarında ikisi de kendiliğinden çalışır. Telaffuzu, ses tonunu ya da bir esprinin tutup tutmadığını ölçemezler: onaylamadan önce videoyu yine sen izlersin. Bir kısmı [Vidbucks](https://github.com/eynalliomer/vidbucks) projesinden (MIT) uyarlandı.

## Hazır şablon paketleri (isteğe bağlı)

Bir sahneye koyabileceğin başlık kartları, sayaçlar, grafikler, alt bantlar ve geçişler. Hepsi MIT lisanslıdır ve bilgisayarına indirilir; bu depoyla birlikte gelmez.

```bash
npm run packs -- add rendercomp      # RenderComp Free, 50 şablon
npm run packs -- add rve             # React Video Editor Templates, 81
npm run packs -- add remocn          # Remocn, 700+ bileşen
npm run packs -- find chapter        # dizinlerde ara
npm run packs -- use rendercomp/chapter-title --install
```

`scenes.json` içinde: `"template": { "id": "rendercomp/chapter-title", "props": { "title": "..." }, "mode": "replace" }` (`overlay` görselin üstüne çizer). Sahne gerektirdiğinde kurgu ajanı bunu senin yerine yapar. İsteğe bağlı [remotion-superpowers](https://github.com/DojoCodingLabs/remotion-superpowers) eklentisi daha fazla Remotion becerisi ekler: `/plugin marketplace add DojoCodingLabs/remotion-superpowers`, `/plugin install remotion-superpowers@remotion-superpowers`, sonra `/setup`.

### Explainer Video stilleri (isteğe bağlı)

Ofis kodla çizilen 214 stil bilir: 132 hazır şablon ve 82 rehber. [Explainer Video](https://doorlessai.github.io/explainer-video/) (MIT) 132 3D ve animasyon stilini sunar: ürün tanıtımı, geri sayım, nasıl çalışır kesitleri, harita ve grafikler, denemeler. Bir sahnenin görseli olarak kullanılan sessiz kliplere dönüşürler, görsel kredisi harcamazlar. Node, Chromium ve FFmpeg gerekir; yavaş bilgisayarlarda render biraz sürer.

```bash
npm run explainer -- add                  # indir ve kur
npm run explainer -- list map             # stil ara
npm run explainer -- info <stil>          # nasıl göründüğü
npm run explainer -- sample <stil> out.mp4
```

**Okuma süresi:** `npm run explainer -- check`, klipteki bir yazı okunmadan kayboluyorsa söyler; render raporu bunu sahnenin gerçek uzunluğuyla bir daha karşılaştırır. Hareket, grafik ve sayı kuralları `setup/guides/motion.md` dosyasında.

**Kendi 3D sahneleri:** görsel yönetmen, cümle derinliği olan bir şeyi anlatıyorsa (makine, bina, kesit) hazır stil olmadan da Three.js sahnesi çizebilir. `npm run explainer -- start three <proje klasörü>` ilk sayfayı yazar, `npm run explainer -- still <proje klasörü> out.png --at 2` tek kare gösterir. İnsan, araba, uçak, robot ve kedi hazırdır, videonun kendi renklerini alır (`npm run explainer -- model`). "Explainer klipleri kullan" seçeneğinin parçasıdır, ayrıca kurulum istemez. Bilgisayarında Blender 4.2 ya da yenisi varsa ve bir sahnede istersen söylemen yeter ("3. sahneyi Blender ile yap"); istemezsen hiç kullanılmaz.

**Rehber stiller** (listede `[rehber]` yazanlar), örneğin neon tüp, ukiyo-e, termal kamera, vitray ya da piksel RPG, hazır örnek filmle gelmez. Görünümü tarif ederler (renkler, yazı tipleri, imza öğesi, kurallar); klibi görsel yönetmen sıfırdan çizer, bu yüzden hazır şablondan uzun sürer. `npm run explainer -- start neon-tubes <proje klasörü>` ilk sayfayı yazar. Vidbucks ve Lemo-Opuscar projelerinden (MIT) uyarlandı.

**Nasıl kullanılır:** `npm run setup` motoru ofisle birlikte kurar, ayrıca açman gereken bir şey yok. `Yeni video` akışında üretim onayı kartı video başına bir kez sorar: **Explainer klipleri kullan (ücretsiz)** ya da **Sadece resimler**; ve hangi sahnelerin uygun olduğunu söyler (diyagram, harita, kesit, geri sayım, sayı gösterimi). Bir kanal için soruyu kapatmak istersen o kanalın `memory.md` dosyasına bir satır ekle, örneğin `2026-12-22: Explainer klipleri her zaman kullan` ya da `Explainer klipleri kullanma`. Motor eksikse bir kez `npm run explainer -- add` çalıştır.

Görsel yönetmen her video için küçük bir proje yazar, kontrol eder ve klibi üretir (`check`, `build`). Stiller gerçek kanallardan esinlenmiştir; ofis onların adlarını, logolarını ya da karakterlerini asla kullanmaz.

## Sürüm noktaları

Her aşama başlarken ofis iş klasörünü kaydeder (yalnızca değişen dosyalar yer kaplar). İş çubuğundaki **Sürümler** düğmesinden ya da Claude'a `Geri al` diyerek herhangi bir aşamanın başına dönersin. Önce şimdiki hâl kaydedilir, yani geri almak da geri alınabilir. Render edilmiş videolar ve 200 MB üstü dosyalar kopyalanmaz (geri dönünce yeniden render alınır); 30 günden eski kayıtlar silinir, her klasörün en yenisi kalır.

## Nasıl çalışır

```
Claude Desktop (senin hesabın)
 ├─ ana sohbet: CLAUDE.md'deki iş akışını yürütür
 ├─ 19 ajan (.claude/agents)             ──hook──▶  ofis sunucusu (127.0.0.1:5174)  ──WebSocket──▶  ofis ekranı (127.0.0.1:5173)
 └─ office MCP sunucusu (onay, aşama)    ──HTTP──▶        ▲ ekrandan gelen kararlar ─────────────────────┘
```

- `apps/web`: ofis ekranı (React, Tailwind CSS, shadcn/ui, three.js). Sunucu yokken örnek bir işi oynatır, böylece deneyebilirsin.
- `apps/server`: yerel ofis sunucusu, Claude Code hook alıcısı, `office` MCP köprüsü, sürüm noktaları, master prompt'lar ve YouTube istemcisi.
- `apps/render`: sahneleri, sesi ve altyazıyı `output/video.mp4` ve `captions.srt` olarak birleştiren Remotion şablonu.
- `setup/claude`: `Ofisi kur` komutunun `.claude/` klasörüne kopyaladığı ajanlar, izinler ve hook'lar.
- `workspace/channels/<kanal>`: senin kanalların. Bu klasör depoya hiç girmez.

Sunucu yalnızca `127.0.0.1` adresini dinler ve başka sitelerden gelen istekleri reddeder. Medya yalnızca kanal klasöründen verilir.

## Geliştirme

```bash
npm run setup     # bütün paketleri kurar
npm run dev       # sunucu + ekran, canlı yenilemeyle
npm test          # ekran ve sunucu testleri
npm run build     # ekranı derler
```

Koddaki adlar İngilizce; ekran metinleri `apps/web/src/i18n/strings.ts` dosyasında. Bkz. [CONTRIBUTING.md](CONTRIBUTING.md).

## Notlar

- Framecrew bağımsız bir açık kaynak projedir. Anthropic, YouTube/Google, ElevenLabs, Higgsfield, Topview ya da ai33 ile bağlantısı yoktur ve onlar tarafından desteklenmez.
- Ajanlar Claude planının kullanım limitinden harcar. Uzun video işleri bu limitin önemli bir kısmını kullanabilir.
- Yayınladığın içerikten sen sorumlusun. YouTube kurallarına, yapay ya da değiştirilmiş içerik beyanı dahil, uy.

## Lisans

[MIT](LICENSE)
