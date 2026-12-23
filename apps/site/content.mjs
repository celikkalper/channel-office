// Every word of the website, in both languages. The order of the lists is the order on the page.
export const repo = 'https://github.com/celikkalper/framecrew';

const flow = (words) => {
  const [idea, pickIdea, research, script, facts, okScript, okProduction, visuals, voice, sound, edit, quality, watch, pack, upload] = words;
  const you = (text) => ({ text, you: true });
  const work = (text, department) => ({ text, department });
  return [
    [work(idea, 'strategy'), you(pickIdea), work(research, 'content'), work(script, 'content'), work(facts, 'content'), you(okScript)],
    [you(okProduction), work(visuals, 'production'), work(voice, 'production'), work(sound, 'production'), work(edit, 'production')],
    [work(quality, 'analysis'), you(watch)],
    [work(pack, 'publishing'), you(upload)],
  ];
};

export const content = {
  en: {
    path: '/', other: { path: '/tr/', label: 'Türkçe', lang: 'tr' },
    title: 'Framecrew: AI crew for YouTube channels',
    description: 'Open-source office of 16 AI agents that research, write, voice, edit and package YouTube videos on your own computer. You approve every step.',
    skip: 'Skip to content', menu: 'Menu', main: 'Install Framecrew',
    nav: { office: 'Office', steps: 'Steps', crew: 'Crew', tools: 'Tools', questions: 'Questions' },
    mega: {
      produce: 'One video', run: 'Your channels',
      items: { steps: ['Steps', 'From idea to upload'], crew: ['Crew', '16 agents, six departments'], channels: ['Channels', 'A tab for each one'], tools: ['Tools', 'What it works with'], install: ['Install', 'Three steps'] },
      card: ['Live demo', 'Run a sample video yourself'],
    },
    hero: {
      h1: 'AI crew for YouTube channels',
      lead: '16 agents research, write, voice, edit and package your videos on your own computer. Nothing is published until you say yes.',
      demo: 'Try the live demo', proof: 'Free and open source, in English and Turkish.',
      art: 'The Framecrew office in 3D: six departments around the founder\'s room',
    },
    office: { h2: 'One screen for the whole office', p: 'Watch each agent at its desk, read what it is doing and answer its questions. Every channel has its own tab.', alt: 'The office screen: channel tabs, the 3D office and a script waiting for approval' },
    steps: {
      h2: 'Ten steps, five approvals', p: 'The red steps are yours. Send work back with a note and the right agent does it again.',
      rows: ['Idea and script', 'Production', 'Check', 'Publishing'],
      flow: flow(['Ideas', 'Pick one', 'Research', 'Script', 'Fact check', 'Approve the script', 'Approve the cost', 'Pictures', 'Voice', 'Music and effects', 'Edit and thumbnail', 'Quality check', 'Watch the video', 'Title, text, tags', 'Approve the upload']),
    },
    crew: {
      h2: '16 agents in six departments',
      rooms: {
        strategy: ['Finds what to make', 'Niche researcher, trend analyst and planner.'],
        content: ['Writes and checks the script', 'Researcher, scriptwriter and fact checker.'],
        production: ['Makes the video', 'Visual director, voice artist, sound designer and editor.'],
        design: ['Designs thumbnails and the brand', 'Thumbnail and brand designer.'],
        publishing: ['Prepares the upload', 'SEO specialist, publish planner and comment assistant.'],
        analysis: ['Measures the result', 'Quality checker and stats analyst.'],
      },
    },
    channels: {
      h2: 'Several channels at once', p: 'Give each chat its own job. Analysis, production and upload run side by side, and every approval stays with its channel.',
      facts: ['Each channel keeps its own plan, style and voice', 'Every stage can be undone from a restore point', 'The screen fits a phone-sized window'],
      alt: 'The office in a narrow window: channel tabs, the current job and the 3D office',
    },
    tools: {
      h2: 'Works with your own accounts', p: 'No account with us and no API key for the office itself.',
      ai: {
        title: 'AI tools', text: 'The crew works inside the tool you already pay for.',
        rows: [['claude', 'Claude Code', 'The main setup'], ['gemini', 'Gemini CLI', 'Own setup'], ['antigravity', 'Antigravity', 'Own setup'], ['openai', 'Codex', 'Not tested yet']],
      },
      accounts: {
        title: 'Voice, picture and channel services', text: 'Canva, Google Flow, Higgsfield, Topview, ai33 or your own files work too.',
        rows: [['elevenlabs', 'ElevenLabs', 'Voice, music, effects'], ['youtube', 'YouTube', 'Upload, results, free music'], ['obsidian', 'Obsidian', 'Channel notes'], ['nodejs', 'Node.js', 'Runs the office locally']],
      },
    },
    install: {
      h2: 'Install in 3 steps', source: 'Download from GitHub', copy: 'Copy', copied: 'Copied',
      steps: [
        ['Get the files', 'You need Node.js 22 and Git. The office then opens in your browser.'],
        ['Set up the office', 'Open the folder in the Code tab of Claude Desktop and write this.'],
        ['Start your channel', 'Begin from nothing, or connect a channel you already have.'],
      ],
      chat: [['Set up office', 'Language, voice and picture services: I will ask one at a time.'], ['New channel', 'Which subjects interest you, and how many hours a week do you have?']],
    },
    faq: {
      h2: 'Questions', alt: 'The founder\'s room in the middle of the office', p: 'What people ask before they install it.',
      items: [
        ['Is Framecrew free?', 'Yes, under the MIT licence. You need a paid Claude plan or another supported AI tool, and your own accounts for voice and pictures.'],
        ['Can it publish or spend money without me?', 'No. The office shows an estimate before it uses credits and asks before every upload. Uploads start as private.'],
        ['Where do my files stay?', 'In a folder on your computer. The AI tool and the services you connect receive what they need for their part.'],
        ['Can I start without a channel?', 'Yes. It suggests three niches, then prepares the name, logo, banner and the first ten video ideas.'],
        ['Does it run on Windows?', 'It is made for Windows, macOS and Linux. On Windows you can open it with a double click.'],
      ],
    },
    close: { h2: 'Your crew is one download away', p: 'MIT licence. No sign-up.' },
    footer: { lede: 'An AI office for YouTube channels.', product: 'Office', project: 'Project', legal: 'Not affiliated with YouTube, Google or Anthropic. Product names and logos are trademarks of their owners.', links: { demo: 'Live demo', github: 'GitHub', releases: 'Releases', license: 'Licence', privacy: 'Privacy' } },
  },
  tr: {
    path: '/tr/', other: { path: '/', label: 'English', lang: 'en' },
    title: 'Framecrew: YouTube kanalları için yapay zekâ ekibi',
    description: 'YouTube videolarını kendi bilgisayarında araştıran, yazan, seslendiren, kurgulayan ve yayına hazırlayan 16 ajanlı açık kaynak ofis. Her adımı sen onaylarsın.',
    skip: 'İçeriğe geç', menu: 'Menü', main: 'Framecrew\'u kur',
    nav: { office: 'Ofis', steps: 'Adımlar', crew: 'Ekip', tools: 'Araçlar', questions: 'Sorular' },
    mega: {
      produce: 'Tek video', run: 'Kanalların',
      items: { steps: ['Adımlar', 'Fikirden yüklemeye'], crew: ['Ekip', '16 ajan, altı departman'], channels: ['Kanallar', 'Her birine bir sekme'], tools: ['Araçlar', 'Neyle çalıştığı'], install: ['Kurulum', 'Üç adım'] },
      card: ['Canlı demo', 'Örnek bir videoyu kendin yürüt'],
    },
    hero: {
      h1: 'YouTube kanalları için yapay zekâ ekibi',
      lead: '16 ajan videolarını kendi bilgisayarında araştırır, yazar, seslendirir, kurgular ve yayına hazırlar. Sen onaylamadan hiçbir şey yayınlanmaz.',
      demo: 'Canlı demoyu dene', proof: 'Ücretsiz ve açık kaynak, Türkçe ve İngilizce.',
      art: 'Üç boyutlu Framecrew ofisi: Kurucu Odası\'nın çevresinde altı departman',
    },
    office: { h2: 'Bütün ofis tek ekranda', p: 'Her ajanı masasında izle, ne yaptığını oku, sorularını yanıtla. Her kanalın kendi sekmesi var.', alt: 'Ofis ekranı: kanal sekmeleri, üç boyutlu ofis ve onay bekleyen bir senaryo' },
    steps: {
      h2: 'On adım, beş onay', p: 'Kırmızı adımlar senin. Beğenmediğin işi notunla geri gönderirsin, ilgili ajan yeniden yapar.',
      rows: ['Fikir ve senaryo', 'Üretim', 'Kontrol', 'Yayın'],
      flow: flow(['Fikirler', 'Birini seç', 'Araştırma', 'Senaryo', 'Doğruluk', 'Senaryoyu onayla', 'Maliyeti onayla', 'Görseller', 'Seslendirme', 'Müzik ve efekt', 'Kurgu ve kapak', 'Kalite kontrol', 'Videoyu izle', 'Başlık, metin, etiket', 'Yüklemeyi onayla']),
    },
    crew: {
      h2: 'Altı departmanda 16 ajan',
      rooms: {
        strategy: ['Ne üreteceğini bulur', 'Niş araştırmacısı, trend analisti ve planlayıcı.'],
        content: ['Senaryoyu yazar ve doğrular', 'Araştırmacı, senarist ve doğruluk kontrolü.'],
        production: ['Videoyu yapar', 'Görsel yönetmen, seslendirmen, ses tasarımcısı ve kurgucu.'],
        design: ['Kapağı ve markayı tasarlar', 'Kapak ve marka tasarımcısı.'],
        publishing: ['Yüklemeyi hazırlar', 'SEO uzmanı, yayın planlayıcı ve yorum asistanı.'],
        analysis: ['Sonucu ölçer', 'Kalite kontrol ve istatistik analisti.'],
      },
    },
    channels: {
      h2: 'Aynı anda birkaç kanal', p: 'Her sohbete bir iş ver. Analiz, üretim ve yükleme yan yana yürür; her onay kendi kanalında kalır.',
      facts: ['Her kanalın planı, stili ve sesi ayrıdır', 'Her aşama sürüm noktasından geri alınır', 'Ekran, telefon genişliğindeki pencereye sığar'],
      alt: 'Dar pencerede ofis: kanal sekmeleri, süren iş ve üç boyutlu ofis',
    },
    tools: {
      h2: 'Kendi hesaplarınla çalışır', p: 'Bizde hesap açmazsın, ofis için API anahtarı da gerekmez.',
      ai: {
        title: 'Yapay zekâ araçları', text: 'Ekip, zaten ödediğin aracın içinde çalışır.',
        rows: [['claude', 'Claude Code', 'Ana kurulum'], ['gemini', 'Gemini CLI', 'Ayrı kurulum'], ['antigravity', 'Antigravity', 'Ayrı kurulum'], ['openai', 'Codex', 'Henüz denenmedi']],
      },
      accounts: {
        title: 'Ses, görsel ve kanal servisleri', text: 'Canva, Google Flow, Higgsfield, Topview, ai33 ve kendi dosyaların da olur.',
        rows: [['elevenlabs', 'ElevenLabs', 'Ses, müzik, efekt'], ['youtube', 'YouTube', 'Yükleme, sonuçlar, ücretsiz müzik'], ['obsidian', 'Obsidian', 'Kanal notları'], ['nodejs', 'Node.js', 'Ofisi bilgisayarında çalıştırır']],
      },
    },
    install: {
      h2: '3 adımda kurulum', source: 'GitHub\'dan indir', copy: 'Kopyala', copied: 'Kopyalandı',
      steps: [
        ['Dosyaları al', 'Node.js 22 ve Git gerekir. Komutlardan sonra ofis tarayıcında açılır.'],
        ['Ofisi kur', 'Klasörü Claude Desktop\'ın Code sekmesinde aç ve bunu yaz.'],
        ['Kanalını başlat', 'Sıfırdan başla ya da var olan kanalını bağla.'],
      ],
      chat: [['Ofisi kur', 'Dil, ses ve görsel servisleri: hepsini tek tek soracağım.'], ['Yeni kanal kur', 'Hangi konular ilgini çekiyor, haftada kaç saatin var?']],
    },
    faq: {
      h2: 'Sorular', alt: 'Ofisin ortasındaki Kurucu Odası', p: 'Kurmadan önce merak edilenler.',
      items: [
        ['Framecrew ücretsiz mi?', 'Evet, MIT lisansıyla. Ücretli bir Claude planı ya da desteklenen başka bir araç, ses ve görsel için de kendi hesapların gerekir.'],
        ['Bana sormadan yayınlar ya da para harcar mı?', 'Hayır. Kredi kullanmadan önce tahmini gösterir, her yüklemeden önce sorar. Yüklemeler özel olarak başlar.'],
        ['Dosyalarım nerede durur?', 'Bilgisayarındaki bir klasörde. Yapay zekâ aracı ve bağladığın servisler kendi işleri için gerekeni alır.'],
        ['Kanalım yokken başlayabilir miyim?', 'Evet. Üç niş önerir; sonra adı, logoyu, kanal görselini ve ilk on video fikrini hazırlar.'],
        ['Windows\'ta çalışır mı?', 'Windows, macOS ve Linux için yapıldı. Windows\'ta çift tıklayarak da açabilirsin.'],
      ],
    },
    close: { h2: 'Ekibin bir indirme uzağında', p: 'MIT lisansı. Üyelik yok.' },
    footer: { lede: 'YouTube kanalları için yapay zekâ ofisi.', product: 'Ofis', project: 'Proje', legal: 'YouTube, Google ya da Anthropic ile bağlantılı değildir. Ürün adları ve logolar sahiplerinin markasıdır.', links: { demo: 'Canlı demo', github: 'GitHub', releases: 'Sürümler', license: 'Lisans', privacy: 'Gizlilik' } },
  },
};
