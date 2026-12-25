import { pick } from '../i18n/lang';
import type { Agent, AgentId, Department, DepartmentId } from './types';

type Text = [tr: string, en: string];

const department = (id: DepartmentId, color: string, name: Text, purpose: Text): Department => ({
  id, color,
  get name() { return pick(...name); },
  get purpose() { return pick(...purpose); },
});

const agent = (id: AgentId, departmentId: DepartmentId, name: Text, delivers: Text, tools: (string | Text)[]): Agent => ({
  id, departmentId,
  get name() { return pick(...name); },
  get delivers() { return pick(...delivers); },
  get tools() { return tools.map((tool) => (typeof tool === 'string' ? tool : pick(...tool))); },
});

const webSearch: Text = ['Web araması', 'Web search'];
const readOnly: Text = ['Salt okuma', 'Read only'];
const visuals = 'Flow / Canva / Higgsfield / Topview';

/** Order is the order work moves through the office; the 3D ring follows it. */
export const departments: Department[] = [
  department('strategy', '#f0ab2e', ['Strateji', 'Strategy'], ['Ne üreteceğimizi bulur', 'Finds what to make']),
  department('content', '#4a86e8', ['İçerik', 'Content'], ['Araştırır, yazar, doğrular', 'Researches, writes, verifies']),
  department('production', '#9c66d6', ['Prodüksiyon', 'Production'], ['Görüntü, ses ve kurgu', 'Visuals, voice and edit']),
  department('design', '#ec7fb4', ['Tasarım', 'Design'], ['Kapak ve marka', 'Thumbnails and brand']),
  department('social', '#8fbf3f', ['Sosyal medya', 'Social media'], ['Instagram profili ve gönderiler', 'Instagram profile and posts']),
  department('publishing', '#2fa583', ['Yayın', 'Publishing'], ['Yayın paketi ve yorumlar', 'Upload package and comments']),
  department('analysis', '#1fb0c6', ['Analiz', 'Analysis'], ['Kontrol eder, ölçer', 'Checks and measures']),
];

export const agents: Agent[] = [
  agent('nicheResearcher', 'strategy', ['Niş araştırmacısı', 'Niche researcher'], ['Gerekçeli 3 niş önerisi', '3 niche proposals with reasons'], [webSearch]),
  agent('trendAnalyst', 'strategy', ['Trend analisti', 'Trend analyst'], ['Nişte öne çıkan videolar ve nedenleri', 'Breakout videos in the niche and why'], ['yt-viral']),
  agent('planner', 'strategy', ['Planlayıcı', 'Planner'], ['Video fikirleri ve haftalık takvim', 'Video ideas and a weekly calendar'], ['yt-plan']),
  agent('researcher', 'content', ['Araştırmacı', 'Researcher'], ['Kaynak bağlantılı bilgi dosyası', 'Research file with linked sources'], [webSearch]),
  agent('scriptwriter', 'content', ['Senarist', 'Scriptwriter'], ['Kanal dilinde senaryo', 'Script in the channel\'s voice'], ['yt-script']),
  agent('factChecker', 'content', ['Doğruluk kontrolü', 'Fact checker'], ['Her iddia için kaynak raporu', 'Source report for every claim'], [readOnly, webSearch]),
  agent('visualDirector', 'production', ['Görsel yönetmen', 'Visual director'], ['Sahne listesi ve görseller', 'Scene list and visuals'], [visuals]),
  agent('voiceArtist', 'production', ['Seslendirmen', 'Voice artist'], ['Sahnelere bölünmüş ses dosyaları', 'Voice files split by scene'], ['ai33 / ElevenLabs']),
  agent('soundDesigner', 'production', ['Ses tasarımcısı', 'Sound designer'], ['Arka plan müziği ve efektler', 'Background music and sound effects'], [['YouTube Ses Kitaplığı', 'YouTube Audio Library'], 'ElevenLabs']),
  agent('editor', 'production', ['Kurgucu', 'Editor'], ['Birleştirilmiş video ve altyazı', 'Assembled video and captions'], ['Remotion', 'yt-edit']),
  agent('coverDesigner', 'design', ['Kapak ve marka tasarımcısı', 'Thumbnail and brand designer'], ['Marka dosyası ve 3 kapak taslağı', 'Brand file and 3 thumbnail drafts'], ['yt-package', visuals]),
  agent('instagramStrategist', 'social', ['Instagram stratejisti', 'Instagram strategist'], ['Profil, içerik konuları ve gönderi planı', 'Profile, content themes and post plan'], [webSearch]),
  agent('postDesigner', 'social', ['Gönderi tasarımcısı', 'Post designer'], ['Carousel, tek görsel, hikâye ve Reels kapağı', 'Carousels, pictures, stories and Reel covers'], ['Remotion', visuals]),
  agent('copywriter', 'social', ['Metin yazarı', 'Copywriter'], ['Kare yazıları, açıklama ve hashtag', 'Slide texts, caption and hashtags'], [['Yazı araçları', 'Writing tools']]),
  agent('seoSpecialist', 'publishing', ['SEO uzmanı', 'SEO specialist'], ['Başlık, açıklama, etiket, bölümler', 'Title, description, tags, chapters'], ['yt-seo', 'yt-chapters']),
  agent('publishPlanner', 'publishing', ['Yayın planlayıcı', 'Publish planner'], ['Yükleme listesi ve yayın saati önerisi', 'Upload checklist and publish time'], [['Takvim dosyası', 'Calendar file']]),
  agent('commentAssistant', 'publishing', ['Yorum asistanı', 'Comment assistant'], ['Yorumlara cevap taslağı', 'Draft replies to comments'], ['yt-comment']),
  agent('statsAnalyst', 'analysis', ['İstatistik analisti', 'Stats analyst'], ['Video sonucu ve sonraki videoya dersler', 'Video results and lessons for the next one'], ['yt-retention', 'yt-audit']),
  agent('qualityChecker', 'analysis', ['Kalite kontrol', 'Quality checker'], ['Kanıtlı GEÇER ya da DÜZELT', 'PASS or FIX with evidence'], [readOnly]),
];

const agentIndex = new Map(agents.map((item) => [item.id, item]));
const departmentIndex = new Map(departments.map((item) => [item.id, item]));

export const getAgent = (id: AgentId): Agent => agentIndex.get(id)!;
export const getDepartment = (id: DepartmentId): Department => departmentIndex.get(id)!;
export const agentsOf = (id: DepartmentId): Agent[] => agents.filter((item) => item.departmentId === id);
