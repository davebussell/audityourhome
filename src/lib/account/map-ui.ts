/** The house map: rooms drawn to scale by floor, with the comfort problems marked on them. Sizes in feet. */
import { h, mount, field, select, input, textarea, toast, formData, busy } from './dom';

type Row = Record<string, any>;
export interface MapCtx {
  rooms: Row[]; readonly: boolean; hasHome: boolean;
  insert(r: Row): Promise<Row>; update(id: string, r: Row): Promise<void>; remove(id: string): Promise<void>;
  /** rooms changed: refresh whatever leans on them, without redrawing the map */
  changed(): void;
  fail(e: unknown): void;
}
export const LEVELS = [{ v: -1, label: 'Basement' }, { v: 0, label: 'Main floor' }, { v: 1, label: 'Second floor' }, { v: 2, label: 'Third floor' }];
export const ROOM_KINDS: { value: string; label: string; w: number; d: number }[] = [
  { value: 'living', label: 'Living room', w: 18, d: 14 }, { value: 'kitchen', label: 'Kitchen', w: 14, d: 12 }, { value: 'dining', label: 'Dining room', w: 12, d: 11 },
  { value: 'bedroom', label: 'Bedroom', w: 12, d: 11 }, { value: 'bathroom', label: 'Bathroom', w: 8, d: 6 }, { value: 'office', label: 'Office', w: 10, d: 10 },
  { value: 'hall', label: 'Hall or stairs', w: 12, d: 4 }, { value: 'laundry', label: 'Laundry', w: 8, d: 7 }, { value: 'utility', label: 'Furnace room', w: 10, d: 8 },
  { value: 'garage', label: 'Garage', w: 20, d: 20 }, { value: 'storage', label: 'Storage', w: 10, d: 8 }, { value: 'other', label: 'Other room', w: 12, d: 10 },
];
export const ISSUES: { value: string; label: string }[] = [
  { value: 'cold', label: 'Cold' }, { value: 'drafty', label: 'Drafty' }, { value: 'hot', label: 'Too hot' }, { value: 'stuffy', label: 'Stuffy' },
  { value: 'damp', label: 'Damp' }, { value: 'condensation', label: 'Wet windows' }, { value: 'mould', label: 'Mould' }, { value: 'noisy', label: 'Noisy' },
];
const issueLabel = (v: string) => ISSUES.find((i) => i.value === v)?.label ?? v;
const tone = (r: Row) => (r.issues?.some((i: string) => ['mould', 'damp', 'condensation'].includes(i)) ? 'wet' : r.issues?.some((i: string) => ['cold', 'drafty'].includes(i)) ? 'cold' : r.issues?.includes('hot') ? 'hot' : r.issues?.length ? 'other' : 'ok');
/** Heated floor area in square feet: every room but the garage. */
export const mappedArea = (rooms: Row[]) => Math.round(rooms.filter((r) => r.kind !== 'garage').reduce((s, r) => s + Number(r.w) * Number(r.d), 0));

const NS = 'http://www.w3.org/2000/svg';
const s = (tag: string, a: Record<string, string | number>, ...kids: (Node | string)[]) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); kids.forEach((k) => e.append(k)); return e; };

let level = 0, picked: string | null = null;

export function houseMap(ctx: MapCtx): HTMLElement {
  const root = h('div', { class: 'hm' });
  if (ctx.rooms.length && !ctx.rooms.some((r) => r.level === level)) level = Math.min(...ctx.rooms.map((r) => r.level).filter((l) => l >= 0), 9) % 9;
  const N = (r: Row) => { r.x = Number(r.x); r.y = Number(r.y); r.w = Number(r.w); r.d = Number(r.d); return r; };
  ctx.rooms.forEach(N);
  const on = () => ctx.rooms.filter((r) => r.level === level);
  const save = async (r: Row, what: string[]) => { try { await ctx.update(r.id, Object.fromEntries(what.map((k) => [k, r[k]]))); ctx.changed(); } catch (e) { ctx.fail(e); } };

  /** first free spot to the right of, or under, what's drawn */
  const spot = (w: number, d: number) => {
    const rs = on();
    const free = (x: number, y: number) => !rs.some((r) => x < r.x + r.w && x + w > r.x && y < r.y + r.d && y + d > r.y);
    for (let y = 0; y < 120; y++) for (let x = 0; x + w <= 48; x++) if (free(x, y)) return { x, y };
    return { x: 0, y: 0 };
  };
  const addRoom = async (kind: string) => {
    const k = ROOM_KINDS.find((x) => x.value === kind)!, n = ctx.rooms.filter((r) => r.kind === kind).length;
    try {
      const row = await ctx.insert({ name: n ? `${k.label} ${n + 1}` : k.label, kind, level, w: k.w, d: k.d, ...spot(k.w, k.d) });
      ctx.rooms.push(N(row)); picked = row.id; draw(); ctx.changed();
    } catch (e) { ctx.fail(e); }
  };

  const svgBox = h('div', { class: 'hm-canvas' }), side = h('div', { class: 'hm-side' });
  function plan() {
    const rs = on(), W = Math.max(40, ...rs.map((r) => r.x + r.w + 4)), D = Math.max(26, ...rs.map((r) => r.y + r.d + 4));
    const grid = s('pattern', { id: 'hm-g', width: 2, height: 2, patternUnits: 'userSpaceOnUse' }, s('path', { d: 'M2 0H0V2', fill: 'none', class: 'hm-grid' }));
    const svg = s('svg', { viewBox: `-1 -1 ${W + 1} ${D + 1}`, class: 'hm-svg', role: 'group', 'aria-label': `${LEVELS.find((l) => l.v === level)?.label}, ${rs.length} rooms` }, s('defs', {}, grid), s('rect', { x: -1, y: -1, width: W + 1, height: D + 1, fill: 'url(#hm-g)' })) as SVGSVGElement;
    for (const r of rs) {
      const small = window.innerWidth < 600 ? 1.35 : 1, fs = small * Math.min(1.5, Math.max(0.8, r.w / Math.max(6, r.name.length * 0.62)));
      const box = s('rect', { x: r.x, y: r.y, width: r.w, height: r.d, rx: 0.25 });
      const name = s('text', { x: r.x + r.w / 2, y: r.y + r.d / 2 - (r.d > 5 ? 0.2 : -0.4), 'font-size': fs, class: 'hm-name' }, r.name);
      const size = s('text', { x: r.x + r.w / 2, y: r.y + r.d / 2 + 1.35, 'font-size': small, class: 'hm-size' }, `${r.w} × ${r.d} ft`);
      const marks = s('text', { x: r.x + r.w / 2, y: r.y + r.d / 2 + 2.7, 'font-size': small, class: 'hm-marks' }, (r.issues ?? []).map(issueLabel).join(', '));
      const g = s('g', { class: `hm-room t-${tone(r)}${picked === r.id ? ' is-on' : ''}`, tabindex: ctx.readonly ? -1 : 0, role: 'button', 'aria-label': `${r.name}, ${r.w} by ${r.d} feet${r.issues?.length ? `, ${r.issues.map(issueLabel).join(', ')}` : ''}` }, box, name, r.d > 5 ? size : '', r.d > 7 ? marks : '');
      svg.append(g);
      if (ctx.readonly) continue;
      const grip = s('rect', { x: r.x + r.w - 1.3, y: r.y + r.d - 1.3, width: 1.6, height: 1.6, rx: 0.3, class: 'hm-grip' });
      // a finger needs a bigger target than the square it sees
      const pad = s('rect', { x: r.x + r.w - 2.6, y: r.y + r.d - 2.6, width: 4.6, height: 4.6, class: 'hm-pad' });
      if (picked === r.id) g.append(pad, grip);
      g.addEventListener('click', () => { if (picked !== r.id) { picked = r.id; draw(); } });
      const drag = (e: PointerEvent, size_: boolean) => {
        if (e.button) return;
        // a finger on a room that isn't picked yet may be scrolling the page: a tap picks it, and only then can it be dragged
        if (e.pointerType === 'touch' && picked !== r.id) return;
        e.preventDefault(); e.stopPropagation();
        const m = svg.getScreenCTM()!, sx = e.clientX, sy = e.clientY, o = { ...r };
        let moved = false;
        const others = on().filter((q) => q !== r);
        const snap = (v: number, edges: number[]) => { const b = edges.reduce((a, q) => (Math.abs(q - v) < Math.abs(a - v) ? q : a), Infinity); return Math.abs(b - v) <= 0.8 ? b : Math.round(v); };
        const mv = (p: PointerEvent) => {
          const dx = (p.clientX - sx) / m.a, dy = (p.clientY - sy) / m.d;
          if (!moved && Math.hypot(p.clientX - sx, p.clientY - sy) < 4) return;
          moved = true;
          const xs = others.flatMap((q) => [q.x, q.x + q.w]), ys = others.flatMap((q) => [q.y, q.y + q.d]);
          if (size_) { r.w = Math.min(100, Math.max(3, snap(o.x + o.w + dx, xs) - r.x)); r.d = Math.min(100, Math.max(3, snap(o.y + o.d + dy, ys) - r.y)); } else {
            r.x = Math.min(150, Math.max(0, snap(o.x + dx, [...xs, ...xs.map((q) => q - r.w)]))); r.y = Math.min(150, Math.max(0, snap(o.y + dy, [...ys, ...ys.map((q) => q - r.d)])));
          }
          const cx = r.x + r.w / 2, cy = r.y + r.d / 2;
          for (const [k, v] of Object.entries({ x: r.x, y: r.y, width: r.w, height: r.d })) box.setAttribute(k, String(v));
          name.setAttribute('x', String(cx)); name.setAttribute('y', String(cy - (r.d > 5 ? 0.2 : -0.4))); size.setAttribute('x', String(cx)); size.setAttribute('y', String(cy + 1.35)); size.textContent = `${r.w} × ${r.d} ft`; marks.setAttribute('x', String(cx)); marks.setAttribute('y', String(cy + 2.7));
          grip.setAttribute('x', String(r.x + r.w - 1.3)); grip.setAttribute('y', String(r.y + r.d - 1.3));
        };
        const up = (p: PointerEvent) => {
          window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
          if (p.type === 'pointercancel') { Object.assign(r, { x: o.x, y: o.y, w: o.w, d: o.d }); draw(); return; }
          picked = r.id; draw();
          if (moved) void save(r, size_ ? ['w', 'd'] : ['x', 'y']);
        };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      };
      box.addEventListener('pointerdown', (e) => drag(e as PointerEvent, false)); [name, size, marks].forEach((t) => t.addEventListener('pointerdown', (e) => drag(e as PointerEvent, false)));
      [grip, pad].forEach((t) => t.addEventListener('pointerdown', (e) => drag(e as PointerEvent, true)));
      g.addEventListener('keydown', (ev) => {
        const e = ev as KeyboardEvent, k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picked = r.id; draw(); side.querySelector<HTMLInputElement>('input')?.focus(); return; }
        if (!k) return;
        e.preventDefault(); picked = r.id;
        if (e.shiftKey) { r.w = Math.min(100, Math.max(3, r.w + k[0])); r.d = Math.min(100, Math.max(3, r.d + k[1])); } else { r.x = Math.min(150, Math.max(0, r.x + k[0])); r.y = Math.min(150, Math.max(0, r.y + k[1])); }
        draw(); svgBox.querySelector<SVGGElement>('.is-on')?.focus();
        window.clearTimeout(timer); timer = window.setTimeout(() => void save(r, ['x', 'y', 'w', 'd']), 500);
      });
    }
    return svg;
  }
  let timer: number | undefined;

  function details() {
    const r = ctx.rooms.find((q) => q.id === picked && q.level === level);
    if (!r) return h('p', { class: 'small' }, on().length ? 'Press a room to set its size and mark what’s wrong with it. Drag to move it, or drag its corner to resize it.' : 'Add your first room with the buttons above. Rough sizes are fine.');
    const btn = h('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, 'Save room');
    return h('form', {
      on: { submit: async (e: Event) => {
        e.preventDefault();
        if (ctx.readonly) return;
        const f = formData(e.target as HTMLFormElement), num = (v: unknown, lo: number, hi: number, was: number) => { const n = parseFloat(String(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 2) / 2)) : was; };
        const next = { name: String(f.name || '').trim().slice(0, 60) || r.name, kind: f.kind, level: Number(f.level), w: num(f.w, 2, 100, r.w), d: num(f.d, 2, 100, r.d), windows: f.windows === '' ? null : num(f.windows, 0, 40, 0) | 0, issues: Array.isArray(f.issues) ? f.issues : f.issues ? [f.issues] : [], notes: String(f.notes || '').trim() || null };
        busy(btn, true, 'Saving…');
        try { await ctx.update(r.id, next); Object.assign(r, next); level = r.level; toast('Room saved.'); draw(); ctx.changed(); } catch (ex) { ctx.fail(ex); busy(btn, false); }
      } },
    },
      field('Name', input('name', r.name, { maxlength: 60 })),
      h('div', { class: 'pair' }, field('Width (ft)', input('w', r.w, { inputmode: 'decimal' })), field('Depth (ft)', input('d', r.d, { inputmode: 'decimal' }))),
      h('div', { class: 'pair' }, field('Room', select('kind', ROOM_KINDS, r.kind)), field('Floor', select('level', LEVELS.map((l) => ({ value: String(l.v), label: l.label })), String(r.level)))),
      h('fieldset', null, h('legend', null, 'What’s wrong with it?'), h('div', { class: 'hm-issues' }, ISSUES.map((i) => h('label', { class: 'pchip' }, h('input', { type: 'checkbox', name: 'issues', value: i.value, checked: r.issues?.includes(i.value) }), h('span', null, i.label))))),
      field('Windows', input('windows', r.windows, { inputmode: 'numeric', placeholder: 'How many' })),
      field('Notes', textarea('notes', r.notes, { maxlength: 1000, rows: 2 })),
      h('div', { class: 'row-actions' }, btn, h('button', { type: 'button', class: 'linkish danger', on: { click: async () => {
        if (!confirm(`Delete ${r.name}?`)) return;
        try { await ctx.remove(r.id); ctx.rooms.splice(ctx.rooms.indexOf(r), 1); picked = null; draw(); ctx.changed(); } catch (ex) { ctx.fail(ex); }
      } } }, 'Delete room')),
    );
  }

  function draw() {
    const area = mappedArea(ctx.rooms);
    mount(root,
      h('div', { class: 'hm-bar', role: 'group', 'aria-label': 'Floors' }, LEVELS.filter((l) => !ctx.readonly || ctx.rooms.some((r) => r.level === l.v)).map((l) => { const n = ctx.rooms.filter((r) => r.level === l.v).length; return h('button', { type: 'button', class: `hm-tab${l.v === level ? ' is-on' : ''}`, 'aria-pressed': l.v === level ? 'true' : 'false', on: { click: () => { level = l.v; picked = null; draw(); } } }, l.label, n ? ` (${n})` : ''); })),
      ctx.readonly ? null : h('div', { class: 'hm-add', role: 'group', 'aria-label': 'Add a room' }, ROOM_KINDS.map((k) => h('button', { type: 'button', class: 'hm-chip', on: { click: () => void addRoom(k.value) } }, `+ ${k.label}`))),
      h('div', { class: 'hm-grid2' }, svgBox, ctx.readonly ? null : side),
      h('p', { class: 'meta' }, `${ctx.rooms.length} ${ctx.rooms.length === 1 ? 'room' : 'rooms'}, ${area.toLocaleString('en-CA')} sq ft without the garage.`, ctx.readonly ? '' : ' With a keyboard: Tab to a room, arrows move it, Shift and arrows resize it.'),
    );
    mount(svgBox, plan()); if (!ctx.readonly) mount(side, details());
  }
  draw();
  return root;
}
