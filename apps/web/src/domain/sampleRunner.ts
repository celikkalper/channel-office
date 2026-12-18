import { promptSections, wordCount } from '../prompts/readPromptFile';
import { pick as L, locale } from '../i18n/lang';
import { getJobs, getSampleIdeas, stageInfo, type ApprovalStage, type WorkStage } from './sampleJob';
import type { AgentId, ApprovalDecision, JobKind, OfficeEvent, TimedEvent } from './types';

const excerpt = (text: string) => (text.length > 140 ? `${text.slice(0, 140).trimEnd()}…` : text);

export interface JobPrompt { name: string; text: string }

type Emit = (event: TimedEvent) => void;
interface Rework { agentIds: AgentId[]; note: string }

/** Runs a sample job from start to finish so the office can be tried without Claude. */
export class SampleRunner {
  speed = 1;
  private runId = 0;
  private approvalCount = 0;
  private checkCounts = new Map<AgentId, number>();
  private masterPrompt = '';
  private promptName = '';
  private ideas = getSampleIdeas();
  private pending: { id: string; resolve: (decision: ApprovalDecision) => void } | null = null;
  private readonly emitTimed: Emit;

  constructor(emit: Emit) {
    this.emitTimed = emit;
  }

  stop() {
    this.runId += 1;
    this.pending = null;
  }

  decide(approvalId: string, decision: ApprovalDecision) {
    if (this.pending?.id !== approvalId) return;
    const { resolve } = this.pending;
    this.pending = null;
    this.emit({ type: 'approval.decided', approvalId, decision });
    resolve(decision);
  }

  async start(kind: JobKind = 'video', prompt: JobPrompt | string | null = null) {
    const given = typeof prompt === 'string' ? { name: L('Master prompt', 'Master prompt'), text: prompt } : prompt;
    this.stop();
    const run = this.runId;
    const isCurrent = () => run === this.runId;
    const job = getJobs()[kind];
    this.ideas = getSampleIdeas();
    const stages = job.stages;
    const stageOrder = stages.map((stage) => stage.id);
    this.checkCounts.clear();
    this.masterPrompt = given?.text.trim() ?? '';
    this.promptName = this.masterPrompt ? given!.name : '';
    this.emit({ type: 'job.started', kind, title: job.title, stages: stageInfo(stages), masterPrompt: this.masterPrompt || undefined, promptName: this.promptName || undefined });

    let index = 0;
    let rework: Rework | null = null;
    while (index < stages.length) {
      const stage = stages[index]!;
      this.emit({ type: 'stage.entered', stageId: stage.id });
      const jump: { stageId: string; rework: Rework } | null =
        stage.kind === 'work' ? await this.runWork(stage, rework, isCurrent) : await this.runApproval(stage, isCurrent);
      if (!isCurrent()) return;
      rework = jump?.rework ?? null;
      index = jump ? stageOrder.indexOf(jump.stageId) : index + 1;
    }
    this.emit({ type: 'job.finished' });
  }

  private async runWork(stage: WorkStage, rework: Rework | null, isCurrent: () => boolean) {
    const tasks = rework ? stage.tasks.filter((task) => rework.agentIds.includes(task.agentId)) : stage.tasks;
    let fixNote: string | null = null;

    await Promise.all(tasks.map(async (task, order) => {
      await this.wait(order * 900);
      if (!isCurrent()) return;
      this.emit({ type: 'agent.started', agentId: task.agentId, task: task.task });
      const briefNote = !stage.readsMasterPrompt || rework ? []
        : [this.masterPrompt
          ? L(`Master prompt okundu: “${this.promptName}” (${wordCount(this.masterPrompt).toLocaleString(locale())} kelime)`, `Read the master prompt: “${this.promptName}” (${wordCount(this.masterPrompt).toLocaleString(locale())} words)`)
          : L('Master prompt verilmedi, standart analiz yapılıyor', 'No master prompt given, running a standard analysis')];
      const notes = rework ? [L(`Gelen not: ${rework.note}`, `Note received: ${rework.note}`)] : [...briefNote, ...task.notes];
      for (const text of notes) {
        await this.wait(1900);
        if (!isCurrent()) return;
        this.emit({ type: 'agent.progressed', agentId: task.agentId, text });
      }
      await this.wait(1900);
      if (!isCurrent()) return;

      const checks = this.checkCounts.get(task.agentId) ?? 0;
      const result = task.verdicts?.[Math.min(checks, task.verdicts.length - 1)];
      this.checkCounts.set(task.agentId, checks + 1);
      this.emit({ type: 'agent.finished', agentId: task.agentId, output: result?.output ?? task.output, verdict: result?.verdict });
      if (result?.verdict === 'fix') fixNote = result.output;
    }));

    await this.wait(700);
    return fixNote && stage.fixTo
      ? { stageId: stage.fixTo.stageId, rework: { agentIds: stage.fixTo.agentIds, note: fixNote as string } }
      : null;
  }

  private async runApproval(stage: ApprovalStage, isCurrent: () => boolean) {
    this.approvalCount += 1;
    const id = `${stage.id}-${this.approvalCount}`;
    const decision = await new Promise<ApprovalDecision>((resolve) => {
      this.pending = { id, resolve };
      this.emit({
        type: 'approval.requested',
        approval: { id, stageId: stage.id, kind: stage.approvalKind, title: stage.title, body: this.approvalBody(stage), options: stage.options },
      });
    });
    if (!isCurrent()) return null;

    if (!decision.approved && stage.reworkTo) {
      return { stageId: stage.reworkTo.stageId, rework: { agentIds: stage.reworkTo.agentIds, note: decision.note?.trim() || L('Yeniden dene', 'Try again') } };
    }
    const idea = this.ideas.find((option) => option.id === decision.optionId);
    if (idea) this.emit({ type: 'job.renamed', title: idea.title });
    return null;
  }

  private approvalBody(stage: ApprovalStage) {
    if (stage.approvalKind === 'plan') return this.planBody();
    if (stage.approvalKind !== 'report') return stage.body;
    const basis = this.masterPrompt
      ? L(`“${this.promptName}” prompt'una göre hazırlandı.`, `Prepared following the “${this.promptName}” prompt.`)
      : L('Master prompt verilmedi; standart analiz yapıldı.', 'No master prompt given; a standard analysis was done.');
    return `${basis}\n\n${stage.body}`;
  }

  /** Sample plan: lists the prompt's real headings; the task split is an example. */
  private planBody() {
    const words = wordCount(this.masterPrompt).toLocaleString(locale());
    if (!this.masterPrompt) {
      return L(
        'PROMPT\nVerilmedi. Standart analiz yapılacak: kanal verisi, rakipler, paketleme ve öneriler.\n\nARAÇLAR\nKullanılabilen veri araçları; kredi harcayan her adım ayrıca sorulur.',
        'PROMPT\nNone given. A standard analysis will be done: channel data, competitors, packaging and recommendations.\n\nTOOLS\nThe data tools available; every step that spends credits is asked separately.',
      );
    }
    const sections = promptSections(this.masterPrompt);
    const list = sections.length
      ? sections.map((heading) => `• ${heading}`).join('\n')
      : L(`• Başlık bulunamadı; prompt tek parça olarak uygulanacak.\n• ${excerpt(this.masterPrompt)}`, `• No headings found; the prompt will be followed as one piece.\n• ${excerpt(this.masterPrompt)}`);
    return L([
      `PROMPT\n“${this.promptName}”, ${words} kelime`,
      `PROMPT'TAKİ BÖLÜMLER\n${list}`,
      'GÖREV DAĞILIMI (örnek)\n• Pazar ve rakipler: niş araştırmacısı, trend analisti\n• Veri ve izleyici: istatistik analisti\n• Keyword ve paketleme: SEO uzmanı\n• Kanıt ve politika: kalite kontrol',
      'ONAY NOKTALARI\n• Bu plan\n• Rapor\n• Prompt kendi onay kapıları istiyorsa onlar da buraya eklenir',
      'Gerçek sürümde plan prompt okunarak çıkarılır ve tahmini kredi kullanımı da burada gösterilir.',
    ], [
      `PROMPT\n“${this.promptName}”, ${words} words`,
      `SECTIONS IN THE PROMPT\n${list}`,
      'TASK SPLIT (example)\n• Market and competitors: niche researcher, trend analyst\n• Data and audience: stats analyst\n• Keywords and packaging: SEO specialist\n• Evidence and policy: quality checker',
      'APPROVAL POINTS\n• This plan\n• The report\n• Any approval gates the prompt asks for are added here',
      'In a real job the plan is drawn from the prompt, and the estimated credit use is shown here too.',
    ]).join('\n\n');
  }

  private emit(event: OfficeEvent) {
    this.emitTimed({ ...event, at: Date.now() });
  }

  private wait(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms / this.speed));
  }
}
