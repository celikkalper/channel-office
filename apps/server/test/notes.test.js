import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { syncNotes } from '../../../scripts/notes.mjs';

const write = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const read = (file) => readFileSync(file, 'utf8');

test('notes go both ways, media and output folders are left out', () => {
  const project = mkdtempSync(path.join(os.tmpdir(), 'notes-p-'));
  const vault = mkdtempSync(path.join(os.tmpdir(), 'notes-v-'));
  write(path.join(project, 'ch', 'profile.md'), 'profile');
  write(path.join(project, 'ch', 'videos', 'v1', 'script.md'), 'script');
  write(path.join(project, 'ch', 'videos', 'v1', 'output', 'notes.md'), 'skip me');
  write(path.join(vault, 'ch', 'memory.md'), 'remember this');
  const first = syncNotes(project, vault, {});
  assert.deepEqual(first.copiedToVault, ['ch/profile.md', 'ch/videos/v1/script.md']);
  assert.deepEqual(first.copiedToProject, ['ch/memory.md']);
  assert.equal(existsSync(path.join(vault, 'ch', 'videos', 'v1', 'output', 'notes.md')), false);

  write(path.join(vault, 'ch', 'profile.md'), 'profile edited in Obsidian');
  const second = syncNotes(project, vault, first.state);
  assert.deepEqual(second.copiedToProject, ['ch/profile.md']);
  assert.equal(read(path.join(project, 'ch', 'profile.md')), 'profile edited in Obsidian');

  write(path.join(project, 'ch', 'memory.md'), 'project side');
  write(path.join(vault, 'ch', 'memory.md'), 'vault side');
  const third = syncNotes(project, vault, second.state);
  assert.deepEqual(third.conflicts, ['ch/memory.md']);
  assert.equal(read(path.join(vault, 'ch', 'memory.md')), 'project side');
  assert.equal(read(path.join(vault, 'ch', 'memory (vault).md')), 'vault side');
});

test('a dry run changes nothing', () => {
  const project = mkdtempSync(path.join(os.tmpdir(), 'notes-p-'));
  const vault = mkdtempSync(path.join(os.tmpdir(), 'notes-v-'));
  write(path.join(project, 'ch', 'plan.md'), 'plan');
  const result = syncNotes(project, vault, {}, { dryRun: true });
  assert.deepEqual(result.copiedToVault, ['ch/plan.md']);
  assert.equal(existsSync(path.join(vault, 'ch', 'plan.md')), false);
});
