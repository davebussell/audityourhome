import test from 'node:test';
import assert from 'node:assert/strict';
import { findings, type FindingInput } from './findings';
const base: FindingInput = { home: { heating: 'gas', heating_age: 'old' }, audits: [], needs: [], rooms: [], fits: [], loss: null, bench: null, heatM2: null, plans: null, hourly: null, elecPrice: null, verified: [] };
const ids = (x: Partial<FindingInput>) => findings({ ...base, ...x }).map((f) => f.id);
const room = (name: string, level: number, issues: string[]) => ({ name, kind: 'other', level, issues, w: 10, d: 10 });
test('an empty account is told what to add', () => assert.deepEqual(ids({}), ['bills', 'map', 'radon-none']));
test('high radon comes first, and the newest result counts', () => {
  assert.equal(ids({ audits: [{ kind: 'radon-test', radon_bq: 410, done_on: '2026-03-01' }], rooms: [room('Hall', 0, ['drafty'])] })[0], 'radon-high');
  assert.ok(!ids({ audits: [{ kind: 'radon-test', radon_bq: 410, done_on: '2025-03-01' }, { kind: 'radon-test', radon_bq: 60, done_on: '2026-03-01' }] }).includes('radon-high'));
});
test('mould outranks insulation work', () => { const i = ids({ rooms: [room('Bath', 1, ['mould', 'cold'])] }); assert.ok(i.indexOf('moisture') < i.indexOf('attic')); });
test('a one-storey house has no attic floor to blame by level', () => assert.ok(!ids({ rooms: [room('Living', 0, ['cold'])] }).includes('attic')));
test('work already in the plan is not offered again', () => assert.equal(findings({ ...base, rooms: [room('Hall', 0, ['drafty'])], needs: [{ category: 'air-sealing' }] }).find((f) => f.id === 'air-seal')!.add, undefined));
test('a leaky house is compared with its own kind', () => {
  const bench = { homes: 1058, rating: [110, 129, 154], ach: [4, 5, 6], heatM2: [85, 105, 128], areaM2: 196, loss: { air: 21, ceiling: 6, walls: 21, foundation: 26, windows: 22 }, where: 'area' as const, key: 'K1' };
    const f = findings({ ...base, bench, heatM2: 160 }).find((x) => x.id === 'envelope')!;
  assert.match(f.why, /foundation \(26%\) and windows and doors \(22%\)/); assert.match(f.why, /1,058 similar homes in postal codes starting K1/);
});
test('no em dashes in any wording', () => assert.ok(!/—/.test(JSON.stringify(findings({ ...base, rooms: ['cold', 'hot', 'drafty', 'damp', 'mould', 'stuffy'].map((i, n) => room(`R${n}`, n % 3 - 1, [i])) })))));
