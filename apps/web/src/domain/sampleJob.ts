import { pick as L } from '../i18n/lang';
import type { AgentId, ApprovalKind, ApprovalOption, DepartmentId, JobKind, StageInfo, Verdict } from './types';

export interface SampleTask {
  agentId: AgentId;
  task: string;
  notes: string[];
  output: string;
  /** Verdicts handed out in order by checking agents. The last one repeats once the list ends. */
  verdicts?: { verdict: Verdict; output: string }[];
}

export interface WorkStage {
  kind: 'work';
  id: string;
  label: string;
  departmentIds: DepartmentId[];
  tasks: SampleTask[];
  /** On FIX: the stage to go back to and the agents that work again there. */
  fixTo?: { stageId: string; agentIds: AgentId[] };
  /** Agents in this stage start by reading the user's master prompt. */
  readsMasterPrompt?: boolean;
}

export interface ApprovalStage {
  kind: 'approval';
  id: string;
  label: string;
  approvalKind: ApprovalKind;
  title: string;
  body: string;
  options?: ApprovalOption[];
  reworkTo?: { stageId: string; agentIds: AgentId[] };
}

export type Stage = WorkStage | ApprovalStage;

const scriptTr = `AÇILIŞ
Ekmeği poşete koydun, ağzını sıkıca kapattın. Ertesi gün yine sertleşti. Demek ki sorun sadece kurumak değil.

ASIL NEDEN
Ekmek pişerken içindeki nişasta su alıp yumuşar. Soğuyunca nişasta yeniden düzenli bir yapıya döner ve içi sertleşir. Ekmek hiç su kaybetmese bile bu olur.

BUZDOLABI HATASI
Bu değişim buzdolabı sıcaklığında hızlanır. Yani dolaba koyduğun ekmek, tezgâhtakinden daha çabuk bayatlar. Dondurucu ise süreci neredeyse durdurur.

GERİ DÖNÜŞ
Bayat ekmeği ısıtınca nişasta yeniden yumuşar. Bu yüzden kızarmış ekmek bir süreliğine tazelenir.

KAPANIŞ
Bugün yiyeceğini tezgâhta, gerisini dilimleyip dondurucuda tut.`;

const scriptEn = `OPENING
You put the bread in a bag and sealed it tight. The next day it was hard again. So the problem isn't just drying out.

THE REAL CAUSE
While bread bakes, its starch takes up water and softens. As it cools, the starch slowly goes back to an ordered structure and the crumb firms up. This happens even if the bread loses no water at all.

THE FRIDGE MISTAKE
That change speeds up at fridge temperature. Bread in the fridge goes stale faster than bread on the counter. The freezer almost stops it.

THE COMEBACK
Warming stale bread softens the starch again. That's why toast tastes fresh for a while.

CLOSING
Keep today's bread on the counter; slice the rest and freeze it.`;

const reportTr = `ÖZET
Kanal düzenli yayın yapıyor ama izleyicilerin önemli bir kısmı ilk 30 saniyede ayrılıyor. Asıl fırsat açılışlarda ve başlıklarda.

GÜÇLÜ YANLAR
• Haftalık yayın düzeni bozulmamış.
• En çok izlenen videolar tek bir soruya net cevap veriyor.

ZAYIF YANLAR
• Açılışlar uzun; konu ilk cümlede söylenmiyor.
• Kapaklarda yazı fazla, telefonda okunmuyor.

RAKİPLER
• Benzer kanallarda öne çıkan videolar kısa başlıklı ve tek nesneli kapaklı.

ÖNERİLER
1. Cevabı vaat eden açılış cümlesi, ilk 5 saniyede.
2. Kapakta en fazla üç kelime.
3. En iyi çalışan konu tipinden dört yeni video.`;

const reportEn = `SUMMARY
The channel publishes regularly, but many viewers leave in the first 30 seconds. The real opportunity is in openings and titles.

STRENGTHS
• The weekly schedule has held.
• The most-watched videos give a clear answer to a single question.

WEAKNESSES
• Openings are long; the topic isn't named in the first sentence.
• Thumbnails carry too much text to read on a phone.

COMPETITORS
• Breakout videos on similar channels have short titles and single-object thumbnails.

RECOMMENDATIONS
1. An opening line that promises the answer, within the first 5 seconds.
2. Three words at most on the thumbnail.
3. Four new videos in the best-performing topic type.`;

const ideas = (): ApprovalOption[] => [
  { id: 'bread', title: L('Ekmek neden bayatlar?', 'Why does bread go stale?'), reason: L('Herkesin evinde olan bir sorun; buzdolabı yanlışı güçlü bir açılış veriyor.', 'A problem in every home; the fridge mistake makes a strong opening.') },
  { id: 'onion', title: L('Soğan neden ağlatır?', 'Why do onions make you cry?'), reason: L('Çok aranan bir soru, ama benzer video sayısı fazla.', 'A popular search, but there are many similar videos.') },
  { id: 'pan', title: L('Yumurta tavaya neden yapışır?', 'Why do eggs stick to the pan?'), reason: L('Gösterilmesi kolay; çekim ya da animasyon gerektirir.', 'Easy to show; needs filming or animation.') },
];

const videoStages = (): Stage[] => [
  {
    kind: 'work', id: 'idea', label: L('Fikir', 'Idea'), departmentIds: ['strategy'],
    tasks: [
      { agentId: 'trendAnalyst', task: L('Nişte öne çıkan videoları inceliyor', 'Reviewing breakout videos in the niche'), notes: [L('Benzer kanalların son videolarına bakılıyor', 'Looking at recent videos from similar channels'), L('Ortak nokta: evde denenebilen tek bir soru', 'Common thread: one question you can try at home')], output: L('Tek soruya cevap veren kısa anlatımlar öne çıkıyor.', 'Short explainers that answer one question stand out.') },
      { agentId: 'planner', task: L('Üç video fikri hazırlıyor', 'Preparing three video ideas'), notes: [L('Fikirler kanal profiliyle karşılaştırılıyor', 'Checking ideas against the channel profile')], output: L('3 fikir hazır, seçim bekliyor.', '3 ideas ready, waiting for a pick.') },
    ],
  },
  {
    kind: 'approval', id: 'ideaApproval', label: L('1. onay', 'Approval 1'), approvalKind: 'idea',
    title: L('Hangi videoyu yapalım?', 'Which video should we make?'), body: L('Strateji ekibi üç fikir hazırladı. Birini seç ya da notunla geri gönder.', 'The strategy team prepared three ideas. Pick one or send it back with a note.'),
    options: ideas(), reworkTo: { stageId: 'idea', agentIds: ['planner'] },
  },
  {
    kind: 'work', id: 'script', label: L('Senaryo', 'Script'), departmentIds: ['content'],
    tasks: [
      { agentId: 'researcher', task: L('Konuyu kaynaklarıyla araştırıyor', 'Researching the topic with sources'), notes: [L('Nişastanın soğuyunca ne yaptığı not edildi', 'Noted what starch does as it cools'), L('Her bilgiye kaynak ekleniyor', 'Adding a source to every fact')], output: L('Bilgi dosyası hazır: research.md', 'Research file ready: research.md') },
      { agentId: 'scriptwriter', task: L('Senaryoyu yazıyor', 'Writing the script'), notes: [L('Açılış: poşetteki ekmek de sertleşir', 'Opening: bread in a bag goes hard too'), L('Beş bölümlük akış kuruldu', 'Built a five-part flow')], output: L('Senaryo hazır: script.md', 'Script ready: script.md') },
    ],
  },
  {
    kind: 'work', id: 'factCheck', label: L('Doğruluk', 'Fact check'), departmentIds: ['content'],
    tasks: [{
      agentId: 'factChecker', task: L('Her iddiayı kaynağıyla karşılaştırıyor', 'Checking every claim against its source'), notes: [L('Buzdolabı iddiası kontrol ediliyor', 'Checking the fridge claim')], output: '',
      verdicts: [
        { verdict: 'fix', output: L('DÜZELT: "Ekmek sadece kuruduğu için bayatlar" cümlesi kaynakla çelişiyor.', 'FIX: "Bread goes stale only because it dries out" contradicts the source.') },
        { verdict: 'pass', output: L('GEÇER: bütün iddiaların kaynağı var.', 'PASS: every claim has a source.') },
      ],
    }],
    fixTo: { stageId: 'script', agentIds: ['scriptwriter'] },
  },
  {
    kind: 'approval', id: 'scriptApproval', label: L('2. onay', 'Approval 2'), approvalKind: 'script',
    title: L('Senaryo doğru yolda mı?', 'Is the script on track?'), body: L(scriptTr, scriptEn), reworkTo: { stageId: 'script', agentIds: ['scriptwriter'] },
  },
  {
    kind: 'work', id: 'visuals', label: L('Görsel ve ses', 'Visuals and voice'), departmentIds: ['production'],
    tasks: [
      { agentId: 'visualDirector', task: L('Sahneleri hazırlıyor', 'Preparing the scenes'), notes: [L('Senaryo sahnelere bölündü', 'Split the script into scenes'), L('Görseller sırayla üretiliyor', 'Generating visuals one by one')], output: L('Sahne görselleri assets klasöründe.', 'Scene visuals are in the assets folder.') },
      { agentId: 'voiceArtist', task: L('Senaryoyu seslendiriyor', 'Recording the voiceover'), notes: [L('Anlatım sahnelere bölündü', 'Split the narration by scene')], output: L('Ses dosyaları audio klasöründe.', 'Voice files are in the audio folder.') },
      { agentId: 'soundDesigner', task: L('Müzik ve efekt seçiyor', 'Choosing music and effects'), notes: [L('Ses Kitaplığı\'nda sakin, merak uyandıran parçalar aranıyor', 'Searching the Audio Library for calm, curious tracks'), L('Geçişlere iki hafif efekt yerleştirildi', 'Placed two light effects on transitions')], output: L('Müzik ve efektler hazır: sound.json', 'Music and effects ready: sound.json') },
    ],
  },
  {
    kind: 'work', id: 'edit', label: L('Kurgu ve kapak', 'Edit and thumbnail'), departmentIds: ['production', 'design'],
    tasks: [
      { agentId: 'editor', task: L('Videoyu birleştiriyor', 'Assembling the video'), notes: [L('Görüntü ve ses eşlendi', 'Matched picture and sound'), L('Altyazı ekleniyor', 'Adding captions')], output: L('Video hazır: output/video.mp4', 'Video ready: output/video.mp4') },
      { agentId: 'coverDesigner', task: L('Üç kapak taslağı hazırlıyor', 'Preparing three thumbnail drafts'), notes: [L('Kısa yazı, tek nesne', 'Short text, one object')], output: L('3 kapak taslağı hazır.', '3 thumbnail drafts ready.') },
    ],
  },
  {
    kind: 'work', id: 'quality', label: L('Kalite', 'Quality'), departmentIds: ['analysis'],
    tasks: [{
      agentId: 'qualityChecker', task: L('Bitmiş videoyu kontrol ediyor', 'Checking the finished video'), notes: [L('Altyazı senaryoyla karşılaştırılıyor', 'Comparing captions with the script'), L('Ses düzeyi ölçülüyor', 'Measuring loudness')], output: '',
      verdicts: [{ verdict: 'pass', output: L('GEÇER: altyazı, ses ve görüntü uyumlu.', 'PASS: captions, sound and picture match.') }],
    }],
    fixTo: { stageId: 'edit', agentIds: ['editor'] },
  },
  {
    kind: 'approval', id: 'videoApproval', label: L('3. onay', 'Approval 3'), approvalKind: 'video',
    title: L('Video yayına hazır mı?', 'Is the video ready to publish?'), body: L('Kalite kontrol GEÇER verdi. Gerçek işte bitmiş video burada oynar.', 'Quality check gave a PASS. In a real job the finished video plays here.'),
    reworkTo: { stageId: 'edit', agentIds: ['editor', 'coverDesigner'] },
  },
  {
    kind: 'work', id: 'package', label: L('Yayın paketi', 'Upload package'), departmentIds: ['publishing'],
    tasks: [
      { agentId: 'seoSpecialist', task: L('Açıklama, etiket ve bölümleri yazıyor', 'Writing description, tags and chapters'), notes: [L('Bölüm saatleri çıkarılıyor', 'Working out chapter times')], output: L('Yayın metni hazır: publish.md', 'Publish text ready: publish.md') },
      { agentId: 'publishPlanner', task: L('Yükleme listesini hazırlıyor', 'Preparing the upload checklist'), notes: [L('Takvime yerleştiriliyor', 'Placing it on the calendar')], output: L('Yükleme listesi hazır.', 'Upload checklist ready.') },
    ],
  },
  {
    kind: 'approval', id: 'upload', label: L('Yükleme', 'Upload'), approvalKind: 'upload',
    title: L('Sıra sende: videoyu yükle', 'Your turn: upload the video'), body: L('Video, kapak ve metinler tek klasörde. YouTube Studio\'dan yükledikten sonra buradan işaretle.', 'Video, thumbnail and texts are in one folder. Mark it here after you upload in YouTube Studio.'),
  },
  {
    kind: 'work', id: 'stats', label: L('İstatistik', 'Stats'), departmentIds: ['analysis', 'publishing'],
    tasks: [
      { agentId: 'statsAnalyst', task: L('Sonuçları derslere çeviriyor', 'Turning results into lessons'), notes: [L('İzleyicinin ayrıldığı yerler aranıyor', 'Finding where viewers leave')], output: L('Sonraki videoya not: cevabı daha erken ver.', 'Note for the next video: give the answer sooner.') },
      { agentId: 'commentAssistant', task: L('Yorumlara cevap taslağı yazıyor', 'Drafting replies to comments'), notes: [L('Sorular ayrılıyor', 'Sorting out the questions')], output: L('Cevap taslakları hazır.', 'Reply drafts ready.') },
    ],
  },
];

const channelAnalysisStages = (): Stage[] => [
  {
    kind: 'work', id: 'brief', label: L('Yönerge', 'Brief'), departmentIds: ['strategy'], readsMasterPrompt: true,
    tasks: [{ agentId: 'nicheResearcher', task: L('Yönergeyi ve kanal bilgisini okuyor', 'Reading the brief and channel info'), notes: [L('Bakılacak konular listelendi', 'Listed what to look at')], output: L('Analiz planı hazır: neye bakılacağı belirlendi.', 'Analysis plan ready: what to look at is set.') }],
  },
  {
    kind: 'approval', id: 'planApproval', label: L('İş planı', 'Work plan'), approvalKind: 'plan',
    title: L('İş planını onayla', 'Approve the work plan'), body: '', reworkTo: { stageId: 'brief', agentIds: ['nicheResearcher'] },
  },
  {
    kind: 'work', id: 'data', label: L('Veri', 'Data'), departmentIds: ['analysis', 'strategy'], readsMasterPrompt: true,
    tasks: [
      { agentId: 'statsAnalyst', task: L('Kanalın son videolarını inceliyor', 'Reviewing the channel\'s recent videos'), notes: [L('İzlenme, izlenme süresi ve tıklanma oranı toplanıyor', 'Collecting views, watch time and click-through rate')], output: L('Son videoların verisi toplandı.', 'Recent video data collected.') },
      { agentId: 'trendAnalyst', task: L('Benzer kanallarla karşılaştırıyor', 'Comparing with similar channels'), notes: [L('Nişte öne çıkan kanallar seçildi', 'Picked the standout channels in the niche')], output: L('Rakiplerin öne çıkan videoları listelendi.', 'Competitors\' breakout videos listed.') },
    ],
  },
  {
    kind: 'work', id: 'analysis', label: L('Analiz', 'Analysis'), departmentIds: ['analysis', 'publishing'], readsMasterPrompt: true,
    tasks: [
      { agentId: 'statsAnalyst', task: L('Güçlü ve zayıf yanları çıkarıyor', 'Working out strengths and weaknesses'), notes: [L('İzleyicinin ayrıldığı yerler işaretlendi', 'Marked where viewers leave')], output: L('Bulgular hazır: analysis.md', 'Findings ready: analysis.md') },
      { agentId: 'seoSpecialist', task: L('Başlık, açıklama ve kapakları değerlendiriyor', 'Reviewing titles, descriptions and thumbnails'), notes: [L('Başlıklar arama terimleriyle karşılaştırılıyor', 'Comparing titles with search terms')], output: L('Paketleme notları hazır.', 'Packaging notes ready.') },
    ],
  },
  {
    kind: 'work', id: 'reportCheck', label: L('Kontrol', 'Check'), departmentIds: ['analysis'],
    tasks: [{
      agentId: 'qualityChecker', task: L('Her bulgunun verisini kontrol ediyor', 'Checking the data behind every finding'), notes: [L('Bulgular veriyle karşılaştırılıyor', 'Comparing findings with the data')], output: '',
      verdicts: [
        { verdict: 'fix', output: L('DÜZELT: "İzleyiciler uzun videoları sevmiyor" bulgusunun verisi gösterilmemiş.', 'FIX: no data is shown for "viewers dislike long videos".') },
        { verdict: 'pass', output: L('GEÇER: her bulgunun verisi gösterilmiş.', 'PASS: every finding shows its data.') },
      ],
    }],
    fixTo: { stageId: 'analysis', agentIds: ['statsAnalyst'] },
  },
  {
    kind: 'approval', id: 'reportApproval', label: L('Rapor onayı', 'Report approval'), approvalKind: 'report',
    title: L('Kanal analizi raporu', 'Channel analysis report'), body: L(reportTr, reportEn), reworkTo: { stageId: 'analysis', agentIds: ['statsAnalyst'] },
  },
  {
    kind: 'work', id: 'plan', label: L('Plan', 'Plan'), departmentIds: ['strategy'],
    tasks: [{ agentId: 'planner', task: L('Rapora göre sonraki dört videoyu planlıyor', 'Planning the next four videos from the report'), notes: [L('Öneriler takvime yerleştiriliyor', 'Placing recommendations on the calendar')], output: L('Dört haftalık plan hazır: plan.md', 'Four-week plan ready: plan.md') }],
  },
];

export interface JobDefinition {
  title: string;
  request: string;
  stages: Stage[];
}

/** Built in the current language each time a sample job starts. */
export const getJobs = (): Record<JobKind, JobDefinition> => ({
  video: { title: L('Yeni video', 'New video'), request: L('Yeni video hazırla.', 'Make a new video.'), stages: videoStages() },
  channelAnalysis: { title: L('Kanal analizi', 'Channel analysis'), request: L('Kanalımı analiz et.', 'Analyse my channel.'), stages: channelAnalysisStages() },
});

export const getSampleIdeas = ideas;

export const stageInfo = (stages: Stage[]): StageInfo[] => stages.map(({ id, label, kind }) => ({ id, label, kind }));
