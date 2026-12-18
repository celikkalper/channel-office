# Kanal Ofisi

[English](README.md) · **Türkçe**

YouTube kanalını senin için kuran ve yöneten bir yapay zekâ ajan ofisi; henüz kanalın olmasa bile. On beş Claude ajanı küçük bir medya şirketi gibi altı departmanda çalışır; sen onları 3D ofiste izler ve kararları verirsin.

![Kanal Ofisi Türkçe](docs/screenshot-tr.jpg)

- **Kendi Claude planınla çalışır.** Ofis için API anahtarı ya da ek abonelik gerekmez. Her şey bilgisayarında, Claude Desktop'ın Code sekmesinde (ya da Claude Code'da) çalışır.
- **Önemli her adımı sen onaylarsın.** Fikir, senaryo, bitmiş video ve kredi harcayan her şey ofis ekranındaki Kurucu Odası'na gelir.
- **Araçlarını sen seçersin.** Seslendirme için ai33 ya da ElevenLabs, görsel ve klip için Google Flow, Higgsfield ya da Topview; istersen kendi dosyalarını koyarsın.
- **Türkçe ve İngilizce.** Ekran, ajanların notları ve raporlar ofis diliyle gelir; her kanalın video dili ayrıdır.

## Neler yapar

| Sohbete yaz | Ne olur |
| --- | --- |
| `Yeni kanal kur` | Niş önerileri, kanal adı, marka dosyası, ses ve ilk 10 video fikri |
| `Kanal analizi` | Pazar ve rakip analizi; istersen kendi master prompt dosyanla (.md, .txt, .docx) |
| `Hazır doküman ekle` | Elindeki analiz ya da plan dokümanını kanal dosyalarına böler |
| `Yeni video` | Fikir → araştırma → senaryo → doğruluk kontrolü → görsel → ses → kurgu (Remotion) → kapak → kalite kontrol → yayın paketi |
| `Yeni senaryo: <konu>` | Yalnızca araştırma ve kaynaklı senaryo |
| `Video sonucu` | YouTube Studio verisi ve yorumlardan dersler |
| `Ofis ayarları` | Dili ve sağlayıcıları değiştirir |

İngilizce komutlar da çalışır (`New channel`, `New video`…). YouTube'a yüklemeyi sen yaparsın; ofis videoyu, kapağı, altyazıyı ve metinleri hazırlar.

## Gerekenler

- Windows, macOS ya da Linux
- [Node.js](https://nodejs.org) 22 ya da üstü
- [Claude Desktop](https://claude.ai/download) ve ücretli bir Claude planı (Pro ya da üstü). Windows'ta Code sekmesi için [Git for Windows](https://git-scm.com/downloads/win) gerekebilir.
- İsteğe bağlı, üretim için: bir seslendirme ve bir görsel sağlayıcısında hesap (bkz. [Sağlayıcılar](#sağlayıcılar)). Yoksa ajanlar promptları hazırlar, dosyaları sen eklersin.

## Kurulum

```bash
git clone https://github.com/celikkalper/channel-office.git
cd channel-office
npm run office        # ilk seferde paketleri kurar, sonra ofisi tarayıcıda açar
```

Windows'ta bunun yerine `start-office.cmd` dosyasına çift tıklayabilirsin.

Sonra Claude Desktop'ta:

1. **Code** sekmesini aç ve `channel-office` klasörünü seç.
2. `Ofisi kur` yaz. Claude ajanları ve ayarları kopyalar, dilini ve sağlayıcılarını sorar. Dosya değişikliklerine izin ver.
3. O sohbeti kapat, aynı klasörde yeni sohbet aç. `office` MCP sunucusu için izin sorulursa ver.
4. `Yeni kanal kur` ya da `Yeni video` yaz.

İlk video kurgusunda Remotion bir kez tarayıcı bileşeni indirir; bu yüzden biraz uzun sürer.

## Her gün

- Ofisi aç: `npm run office` (ya da `start-office.cmd`, ya da Claude'a "ofisi aç" de).
- Kapat: `npm run office:stop` (ya da `stop-office.cmd`).
- İşi Claude sohbetinden ver; ilerlemeyi <http://127.0.0.1:5173> adresindeki ofis ekranından izle ve onayla.
- Dili ekrandaki TR / EN düğmeleriyle değiştir.

## Sağlayıcılar

Kurulumda ya da sonradan `Ofis ayarları` ile seçilir; `workspace/office.config.json` dosyasına yazılır.

| Sağlayıcı | Ne için | Nasıl bağlanır |
| --- | --- | --- |
| [ai33](https://ai33.pro) | Ses | ai33.pro hesabınla ai33 eklentisi ya da MCP sunucusu |
| [ElevenLabs](https://elevenlabs.io) | Ses | Claude Desktop → Ayarlar → Connectors → ElevenLabs, ya da `https://api.elevenlabs.io/v1/mcp` adresine özel connector |
| Google Flow | Görsel, klip | Bilgisayarında çalışan Flow MCP sunucusu |
| [Higgsfield](https://higgsfield.ai/mcp) | Görsel, klip | `https://mcp.higgsfield.ai/mcp` adresine özel connector |
| [Topview](https://topview.ai/mcp) | Görsel, klip | `https://mcp.topview.ai/mcp` adresine özel connector |
| Elle | Hepsi | Kendi dosyalarını videonun `audio/` ve `assets/` klasörlerine koy |

Her sağlayıcı kendi hesabını ve kredini kullanır. Ofis harcamadan önce her zaman tahmini gösterir ve sorar.

## Nasıl çalışır

```
Claude Desktop (senin hesabın)
 ├─ ana sohbet: CLAUDE.md'deki iş akışını yürütür
 ├─ 15 ajan (.claude/agents)             ──hook──▶  ofis sunucusu (127.0.0.1:5174)  ──WebSocket──▶  ofis ekranı (127.0.0.1:5173)
 └─ office MCP sunucusu (onay, aşama)    ──HTTP──▶        ▲ ekrandan gelen kararlar ─────────────────────┘
```

- `apps/web`: ofis ekranı (React, three.js). Sunucu yokken örnek bir işi oynatır, böylece deneyebilirsin.
- `apps/server`: yerel ofis sunucusu, Claude Code hook alıcısı ve `office` MCP köprüsü.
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

- Kanal Ofisi bağımsız bir açık kaynak projedir. Anthropic, YouTube/Google, ElevenLabs, Higgsfield, Topview ya da ai33 ile bağlantısı yoktur ve onlar tarafından desteklenmez.
- Ajanlar Claude planının kullanım limitinden harcar. Uzun video işleri bu limitin önemli bir kısmını kullanabilir.
- Yayınladığın içerikten sen sorumlusun. YouTube kurallarına, yapay ya da değiştirilmiş içerik beyanı dahil, uy.

## Lisans

[MIT](LICENSE)
