import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The event log and approvals of one job. With a file, they are written to disk and shown again after a restart.
 */
export class OfficeStore {
  constructor({ file = null, now = () => Date.now() } = {}) {
    this.now = now;
    this.events = [];
    this.listeners = new Set();
    this.approvals = new Map();
    this.waiters = new Map();
    this.asked = new Map(); // when the chat last asked for a decision
    this.file = file;
    if (this.file) {
      mkdirSync(path.dirname(file), { recursive: true });
      if (existsSync(this.file)) this.restore();
    }
  }

  restore() {
    for (const line of readFileSync(this.file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const event = JSON.parse(line);
        this.events.push(event);
        this.track(event);
      } catch { /* skip a broken line */ }
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event) {
    const timed = { ...event, at: this.now() };
    if (timed.type === 'job.started') {
      this.events = [];
      this.approvals.clear();
      this.asked.clear();
      if (this.file) writeFileSync(this.file, '');
    }
    this.events.push(timed);
    if (this.events.length > 2000) this.events = this.events.slice(-2000);
    this.track(timed);
    if (this.file) appendFileSync(this.file, `${JSON.stringify(timed)}\n`);
    for (const listener of this.listeners) listener(timed);
    return timed;
  }

  track(event) {
    if (event.type === 'approval.requested') this.approvals.set(event.approval.id, { approval: event.approval, decision: null });
    if (event.type === 'approval.decided') {
      const entry = this.approvals.get(event.approvalId);
      if (entry) Object.assign(entry, { decision: event.decision, unheard: event.heard === false });
    }
    if (event.type === 'approval.heard') { const entry = this.approvals.get(event.approvalId); if (entry) entry.unheard = false; }
    if (event.type === 'approval.closed') { const entry = this.approvals.get(event.approvalId); if (entry) entry.closed = true; }
  }

  /** Looks at the agent's last start/finish event. */
  isAgentWorking(agentId) {
    for (let index = this.events.length - 1; index >= 0; index -= 1) {
      const event = this.events[index];
      if (event.agentId !== agentId) continue;
      if (event.type === 'agent.started') return true;
      if (event.type === 'agent.finished' || event.type === 'agent.failed') return false;
    }
    return false;
  }

  requestApproval({ stageId, kind, title, body, options, media }) {
    const approval = { id: randomUUID(), stageId: stageId ?? 'approval', kind: kind ?? 'plan', title, body: body ?? '', ...(options?.length ? { options } : {}), ...(media?.length ? { media } : {}) };
    this.emit({ type: 'approval.requested', approval });
    this.asked.set(approval.id, this.now());
    return approval;
  }

  /** An approval can't be decided twice; returns false for an unknown or decided one. */
  decide(approvalId, decision, { inChat = false } = {}) {
    const entry = this.approvals.get(approvalId);
    if (!entry || entry.decision || entry.closed) return false;
    const clean = {
      approved: Boolean(decision?.approved),
      ...(typeof decision?.optionId === 'string' ? { optionId: decision.optionId } : {}),
      ...(typeof decision?.note === 'string' && decision.note.trim() ? { note: decision.note.trim().slice(0, 4000) } : {}),
    };
    // Nobody in the chat may be waiting any more: then the decision is kept and handed over with the chat's next office call.
    const heard = inChat || Boolean(this.waiters.get(approvalId)?.size);
    this.emit({ type: 'approval.decided', approvalId, decision: clean, ...(heard ? {} : { heard: false }) });
    for (const resolve of this.waiters.get(approvalId) ?? []) resolve(clean);
    this.waiters.delete(approvalId);
    return true;
  }

  /** Takes the card off the screen without a decision: the job went on, so it was settled in the chat. */
  closeApproval(approvalId) {
    const entry = this.approvals.get(approvalId);
    if (!entry || entry.decision || entry.closed) return;
    this.emit({ type: 'approval.closed', approvalId });
    for (const resolve of [...this.waiters.get(approvalId) ?? []]) resolve(null);
    this.waiters.delete(approvalId);
  }

  /** Approvals nobody has decided yet, oldest first. */
  pendingApprovals() {
    return [...this.approvals.values()].filter((entry) => !entry.decision && !entry.closed).map((entry) => entry.approval);
  }

  /** Is the chat still asking for this decision? Between two questions a tool needs a moment. */
  isListening(approvalId) {
    return Boolean(this.waiters.get(approvalId)?.size) || this.now() - (this.asked.get(approvalId) ?? 0) < 30_000;
  }

  /** Decisions made on the screen that the chat does not know yet. */
  unheard() {
    return [...this.approvals.values()].filter((entry) => entry.unheard).map(({ approval, decision }) => ({ status: 'decided', approval, decision }));
  }

  markHeard(approvalId) { if (this.approvals.get(approvalId)?.unheard) this.emit({ type: 'approval.heard', approvalId }); }

  approvalStatus(approvalId) {
    const entry = this.approvals.get(approvalId);
    if (!entry) return { status: 'unknown' };
    if (entry.closed) return { status: 'movedOn', approval: entry.approval };
    return entry.decision ? { status: 'decided', decision: entry.decision, approval: entry.approval } : { status: 'waiting', approval: entry.approval };
  }

  /** The job was taken off the screen: nobody waits for its approvals any more. */
  close() {
    for (const waiting of this.waiters.values()) for (const resolve of waiting) resolve(null);
    this.waiters.clear();
    this.listeners.clear();
    this.file = null;
  }

  /** Waits until a decision arrives or the time runs out. */
  waitForDecision(approvalId, timeoutMs, signal) {
    const current = this.approvalStatus(approvalId);
    if (current.status !== 'waiting') return Promise.resolve(current);
    return new Promise((resolve) => {
      const done = (decision) => { clearTimeout(timer); resolve(decision ? { status: 'decided', decision, approval: current.approval } : this.approvals.get(approvalId)?.closed ? this.approvalStatus(approvalId) : { status: 'closed' }); };
      const stop = (askedAt) => {
        clearTimeout(timer);
        this.waiters.get(approvalId)?.delete(done);
        this.asked.set(approvalId, askedAt);
        resolve({ status: 'waiting', approval: current.approval });
      };
      const timer = setTimeout(() => stop(this.now()), timeoutMs);
      // The chat was interrupted (the user wrote something) or closed: it no longer listens.
      signal?.addEventListener('abort', () => stop(0), { once: true });
      if (!this.waiters.has(approvalId)) this.waiters.set(approvalId, new Set());
      this.waiters.get(approvalId).add(done);
    });
  }
}
