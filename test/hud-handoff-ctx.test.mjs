import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { composeCard } from '../lib/framed-card.mjs';

// With automatic handoff on, the ctx readout on the card's bottom edge warns ten points before the handoff percent and
// is red from it; with it off, the card keeps its own 70 / 85 marks.
const NOW = Date.UTC(2026, 11, 17);
const VIOLET = '#b48cff';
const ACCENT = '#8be9fd';
const AMBER = '#ffaf3c';
const RED = '#ff5f6b';
const card = { active: true, route: 'start-work', session: 's', activeMs: 60_000, updated: NOW, now: NOW, noColor: false, plan: null, lanes: [], goal: null, threads: { rows: [], omitted: 0 } };
const facts = (percent, handoff) => ({ frames: [], skills: [], tool: null, ctx: { used: 1, percent }, branch: 'main', handoff });

// The `~N%` label's ink and the first gauge cell's fill, read from the bottom edge.
function readout(percent, handoff, { width = 99, round = false } = {}) {
  const view = composeCard(card, facts(percent, handoff), { width, round, working: true });
  const rows = view.grid(null);
  const bottom = rows.at(-1);
  const text = bottom.map((cell) => cell?.ch ?? ' ').join('');
  const label = `~${percent}%`;
  const at = text.indexOf(label);
  return {
    ink: at < 0 ? null : bottom[at].fg,
    gauge: at < 0 ? null : bottom[at + label.length + 1]?.bg ?? null,
    all: rows.map((row) => row.map((cell) => cell?.ch ?? ' ').join('')).join('\n'),
  };
}

test('handoff on at 40: ctx warns at 35 and is red at 40 and 45, the text and the gauge alike', () => {
  const on = { percent: 40 };
  assert.deepEqual([readout(29, on).ink, readout(29, on).gauge], [ACCENT, VIOLET]);
  assert.deepEqual([readout(35, on).ink, readout(35, on).gauge], [AMBER, AMBER]);
  assert.deepEqual([readout(40, on).ink, readout(40, on).gauge], [RED, RED]);
  assert.deepEqual([readout(45, on).ink, readout(45, on).gauge], [RED, RED]);
  assert.match(readout(45, on).all, /handoff@40%/u);
});

test('handoff off or invalid: ctx keeps its 70 / 85 marks', () => {
  for (const handoff of [null, { invalid: true }]) {
    assert.deepEqual([readout(35, handoff).ink, readout(35, handoff).gauge], [ACCENT, VIOLET]);
    assert.deepEqual([readout(45, handoff).ink, readout(45, handoff).gauge], [ACCENT, VIOLET]);
    assert.equal(readout(75, handoff).ink, AMBER);
    assert.equal(readout(90, handoff).ink, RED);
  }
});

test('a narrow card keeps ctx in its handoff colour', () => {
  for (const width of [64, 70, 80]) {
    const shown = readout(45, { percent: 40 }, { width, round: true });
    assert.equal(shown.ink, RED, `width ${width}`);
  }
});
