import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agents, agentsOf, departments } from './catalog';
import { applyEvent, createOfficeState, type OfficeState } from './officeState';
import { setLang } from '../i18n/lang';
import { getJobs } from './sampleJob';
import { SampleRunner } from './sampleRunner';

setLang('tr');
const jobs = getJobs();
import type { JobKind, TimedEvent } from './types';

function setup() {
  let state: OfficeState = createOfficeState();
  const events: TimedEvent[] = [];
  let maxBusy = 0;
  const runner = new SampleRunner((event) => {
    events.push(event);
    state = applyEvent(state, event);
    maxBusy = Math.max(maxBusy, Object.values(state.agents).filter((agent) => agent.status === 'working').length);
  });
  return { runner, events, get state() { return state; }, get maxBusy() { return maxBusy; } };
}

const untilApproval = () => vi.advanceTimersByTimeAsync(60_000);

async function approveAll(office: ReturnType<typeof setup>, kind: JobKind) {
  for (const stage of jobs[kind].stages.filter((item) => item.kind === 'approval')) {
    await untilApproval();
    expect(office.state.stageId).toBe(stage.id);
    office.runner.decide(office.state.approval!.id, { approved: true, optionId: 'bread' });
  }
  await untilApproval();
}

describe('örnek işler', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('altı departmanda 15 ajan vardır ve her departmanın ajanı bulunur', () => {
    expect(departments).toHaveLength(6);
    expect(agents).toHaveLength(15);
    expect(departments.every((department) => agentsOf(department.id).length > 0)).toBe(true);
  });

  it('onay verilmeden sonraki aşamaya geçmez', async () => {
    const office = setup();
    void office.runner.start('video');
    await untilApproval();
    await untilApproval();
    expect(office.state.stageId).toBe('ideaApproval');
    expect(office.state.approval?.kind).toBe('idea');
  });

  it('video baştan sona biter, bir kez DÜZELT alır ve aynı anda en fazla iki ajan çalışır', async () => {
    const office = setup();
    void office.runner.start('video');
    await approveAll(office, 'video');
    expect(office.state.jobFinished).toBe(true);
    expect(office.state.jobTitle).toBe('Ekmek neden bayatlar?');
    expect(office.events.filter((event) => event.type === 'agent.finished' && event.verdict === 'fix')).toHaveLength(1);
    expect(office.state.agents.scriptwriter.runs).toHaveLength(2);
    expect(office.maxBusy).toBe(2);
  });

  it('geri gönderilen iş, notuyla birlikte doğru ajana döner', async () => {
    const office = setup();
    void office.runner.start('video');
    await untilApproval();
    office.runner.decide(office.state.approval!.id, { approved: false, note: 'Daha kolay bir konu olsun' });
    await untilApproval();
    expect(office.state.agents.planner.runs).toHaveLength(2);
    expect(office.state.agents.planner.runs[1]!.notes[0]).toContain('Daha kolay bir konu olsun');
    expect(office.state.agents.trendAnalyst.runs).toHaveLength(1);
    expect(office.state.approval?.kind).toBe('idea');
  });

  it('aynı onay iki kez verilemez ve yeniden başlatınca eski iş durur', async () => {
    const office = setup();
    void office.runner.start('video');
    await untilApproval();
    const id = office.state.approval!.id;
    office.runner.decide(id, { approved: true, optionId: 'bread' });
    office.runner.decide(id, { approved: true, optionId: 'bread' });
    expect(office.events.filter((event) => event.type === 'approval.decided')).toHaveLength(1);
    void office.runner.start('video');
    await untilApproval();
    expect(office.state.stageId).toBe('ideaApproval');
    expect(office.state.agents.researcher.runs).toHaveLength(0);
  });

  it('kanal analizi master prompt ile başlar, ajanlar onu okur ve rapor ona dayanır', async () => {
    const office = setup();
    const prompt = 'İlk 30 saniyede neden izleyici kaybettiğimi bul';
    void office.runner.start('channelAnalysis', `  ${prompt}  `);
    expect(office.state.masterPrompt).toBe(prompt);
    expect(office.state.stages.map((stage) => stage.id)).toEqual(jobs.channelAnalysis.stages.map((stage) => stage.id));
    await untilApproval();
    expect(office.state.approval?.kind).toBe('plan');
    office.runner.decide(office.state.approval!.id, { approved: true });
    await untilApproval();
    await untilApproval();
    expect(office.state.approval?.kind).toBe('report');
    expect(office.state.approval?.body).toContain('Master prompt');
    expect(office.state.agents.nicheResearcher.runs[0]!.notes[0]).toContain('Master prompt');
    expect(office.state.agents.statsAnalyst.runs).toHaveLength(3);
    office.runner.decide(office.state.approval!.id, { approved: true });
    await untilApproval();
    expect(office.state.jobFinished).toBe(true);
    expect(office.state.agents.planner.runs).toHaveLength(1);
  });

  it("iş planı dosyadaki prompt'un başlıklarını listeler", async () => {
    const office = setup();
    void office.runner.start('channelAnalysis', { name: 'Master Prompt v3', text: '# YOUTUBE MASTER PROMPT v3\n## 1. ROLE & MISSION\nmetin\n# 19. GO / NO-GO DECISION GATE' });
    await untilApproval();
    expect(office.state.promptName).toBe('Master Prompt v3');
    expect(office.state.approval?.body).toContain('• 19. GO / NO-GO DECISION GATE');
    expect(office.state.agents.nicheResearcher.runs[0]!.notes[0]).toContain('“Master Prompt v3”');
  });

  it('master prompt verilmezse standart analiz yapıldığı söylenir', async () => {
    const office = setup();
    void office.runner.start('channelAnalysis');
    await untilApproval();
    expect(office.state.approval?.body).toContain('Standart analiz');
    office.runner.decide(office.state.approval!.id, { approved: true });
    await untilApproval();
    await untilApproval();
    expect(office.state.masterPrompt).toBeNull();
    expect(office.state.approval?.body).toContain('standart analiz');
  });

  it('İngilizce seçilince örnek iş ve adlar İngilizce gelir', async () => {
    setLang('en');
    try {
      const office = setup();
      void office.runner.start('video');
      await untilApproval();
      expect(office.state.approval?.title).toBe('Which video should we make?');
      expect(agents[0]!.name).toBe('Niche researcher');
      expect(departments[0]!.name).toBe('Strategy');
    } finally {
      setLang('tr');
    }
  });
});
