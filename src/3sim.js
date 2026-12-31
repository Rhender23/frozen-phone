// ===================== SIMULATION: fixed 20 Hz, plain-JSON state, no rendering code =====================
const N = MAP, dst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const b64 = a => { let s = ''; for (let i = 0; i < a.length;) { let v = a[i], n = 1; while (i + n < a.length && a[i + n] === v && n < 999) n++; s += (s ? ',' : '') + v + (n > 1 ? 'x' + n : ''); i += n; } return s; };
const unb64 = (s, a) => { let i = 0; if (s) for (const p of s.split(',')) { const [v, n] = p.split('x'); a.fill(+v, i, i += +(n || 1)); } return a; };

class Game {
  constructor(world, cfg) {
    this.w = world; this.cfg = cfg; this.t = 0; this.tick = 0; this.rs = (world.seed * 7919 + 13) | 0; this.nid = 1; this.ev = []; this.over = null;
    this.units = []; this.blds = []; this.items = []; this.pr = []; this.zn = []; this.id = new Map(); this.flares = [];
    this.block = new Uint8Array(N * N); this.occ = new Int32Array(N * N); this.treeHp = new Map(); this.bver = 1; this.treeVer = 1;
    for (let i = 0; i < N * N; i++) this.block[i] = world.walk[i] ? 0 : 1;
    for (const i of world.trees) { this.block[i] = 2; this.treeHp.set(i, 60); }
    this.blight = new Uint8Array(N * N); this.vis = new Uint8Array(N * N); this.expl = new Uint8Array(N * N); this.fogVer = 0; this.blightVer = 0;
    this.me = 0; this.gA = new Float32Array(N * N); this.gen = new Int32Array(N * N); this.par = new Int32Array(N * N); this.closed = new Int32Array(N * N); this.gn = 0; this.fields = new Map(); this.pathBudget = 0;
    this.hash = new Map(); this.camps = [];
    this.pl = cfg.players.map((p, i) => ({ i, f: p.f, ai: p.ai, diff: p.diff ?? 1, g: 500, l: 150, food: 0, cap: 0, up: { weapon: 0, armor: 0, packs: 0 }, dead: [], out: false, st: { kills: 0, lost: 0, mined: 0, chopped: 0, camps: 0 }, mem: {}, start: p.start, used: {} }));
    if (!cfg.blank) this.setup();
  }
  rnd() { let t = this.rs = this.rs + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  setup() {
    const S = this.w.sites;
    for (const m of S.mines) { const b = this.addB('mine', PASS, m[0] - 1.5 | 0, m[1] - 1.5 | 0, 1); b.gold = m[2]; b.busy = 0; }
    for (const p of S.shops) this.addB('shop', PASS, p[0] - 1.5 | 0, p[1] - 1.5 | 0, 1);
    this.addB('inn', PASS, S.inn[0] - 1.5 | 0, S.inn[1] - 1.5 | 0, 1);
    for (const p of this.pl) {
      const [x, z] = S.starts[p.start], hall = this.addB(p.f + '_hall', p.i, Math.round(x) - 2, Math.round(z) - 2, 1), m = this.near(this.blds.filter(b => b.t == 'mine'), hall);
      hall.rx = m.x; hall.rz = m.z; hall.rid = m.id;
      for (let k = 0; k < 5; k++) { const a = Math.atan2(m.z - hall.z, m.x - hall.x) + (k - 2) * .35, w = this.addU(p.f + '_worker', p.i, hall.x + Math.cos(a) * 3.6, hall.z + Math.sin(a) * 3.6); w.ord = { k: 'gather', id: m.id }; }
      if (p.f == 'undead') this.spreadBlight(hall, 13, 255);
    }
    const PACK = [null, ['boar', 'boar', 'wolf'], ['wolf', 'wolf', 'shard', 'yeti'], ['shard', 'shard', 'yeti', 'brute'], ['brute', 'shard', 'shard', 'elder']];
    S.camps.forEach((c, i) => { this.camps.push({ x: c[0], z: c[1], lv: c[2], n: PACK[c[2]].length, done: 0 }); PACK[c[2]].forEach((t, k) => { const a = k * 1.7 + i, un = this.addU(t, NEUT, c[0] + Math.cos(a) * 1.7, c[1] + Math.sin(a) * 1.7); un.camp = i; un.hx = un.x; un.hz = un.z; un.a = a; }); });
    this.recount(); this.fog(true);
  }
  // ---------- helpers ----------
  ci(x, z) { return (z | 0) * N + (x | 0); }
  free(x, z) { return x >= 0 && z >= 0 && x < N && z < N && !this.block[(z | 0) * N + (x | 0)]; }
  ht(x, z) { x = clamp(x, 0, N - .001); z = clamp(z, 0, N - .001); const X = x | 0, Z = z | 0, u = x - X, v = z - Z, h = this.w.h, C = N + 1, a = h[Z * C + X], b = h[Z * C + X + 1], c = h[Z * C + C + X], d = h[Z * C + C + X + 1]; return lerp(lerp(a, b, u), lerp(c, d, u), v); }
  near(list, p, f) { let b = null, bd = 1e9; for (const e of list) { if (f && !f(e)) continue; const d = dst(e, p); if (d < bd) { bd = d; b = e; } } return b; }
  get(id) { const e = this.id.get(id); return e && !e.dead ? e : null; }
  def(e) { return U[e.t] || B[e.t] || IT[e.t]; }
  foe(a, b) { return a != b && a != PASS && b != PASS; }
  night() { return ((this.t + 40) % DAYLEN) / DAYLEN > .55; }
  tier(o) { let t = 0; for (const b of this.blds) if (b.o == o && b.bp >= 1 && b.t.endsWith('_hall')) t = Math.max(t, b.tier); return t; }
  emit(k, o) { if (this.ev.length < 400) this.ev.push(Object.assign({ k }, o)); }
  isB(e) { return e.k == 'b'; }
  addU(t, o, x, z) {
    const d = U[t], e = { id: this.nid++, k: 'u', t, o, x, z, px: x, pz: z, a: this.rnd() * 6.28, hp: d.hp, mhp: d.hp, mp: d.mana ? d.mana * .6 | 0 : 0, mmp: d.mana || 0, ord: { k: 'idle' }, oq: [], cd: 0, bf: [], stun: 0, still: 0, ac: this.nid % 8, mv: 0, atkT: -9 };
    if (d.hero) Object.assign(e, { hero: 1, lvl: 1, xp: 0, sp: 1, al: [0, 0, 0, 0], acd: [0, 0, 0, 0], inv: [null, null, null, null, null, null], mp: d.mana });
    this.units.push(e); this.id.set(e.id, e); if (!d.fly) this.unstick(e); return e;
  }
  addB(t, o, cx, cz, bp) {
    const d = B[t], s = d.s, e = { id: this.nid++, k: 'b', t, o, cx, cz, s, x: cx + s / 2, z: cz + s / 2, hp: bp >= 1 ? d.hp : d.hp * .1, mhp: d.hp, bp, q: [], tier: 1, cd: 0, bl: 0 };
    this.blds.push(e); this.id.set(e.id, e);
    for (let z = cz; z < cz + s; z++) for (let x = cx; x < cx + s; x++) { this.block[z * N + x] = 3; this.occ[z * N + x] = e.id; }
    this.bver++; for (const un of this.units) if (Math.abs(un.x - e.x) < s / 2 + .3 && Math.abs(un.z - e.z) < s / 2 + .3) this.unstick(un);
    return e;
  }
  addItem(t, x, z, ch) { const e = { id: this.nid++, k: 'i', t, x, z, ch: ch ?? IT[t].ch }; this.items.push(e); this.id.set(e.id, e); return e; }
  unstick(e) { if (U[e.t].fly || this.free(e.x, e.z)) return; for (let r = 1; r < 9; r++) { let best = null, bd = 99; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) != r) continue; const x = (e.x | 0) + dx + .5, z = (e.z | 0) + dz + .5; if (this.free(x, z)) { const d = Math.hypot(x - e.x, z - e.z); if (d < bd) { bd = d; best = [x, z]; } } } if (best) { e.x = best[0]; e.z = best[1]; e.path = null; return; } } }
  recount() {
    for (const p of this.pl) { p.food = 0; p.cap = 0; }
    for (const e of this.units) if (e.o < 4 && !e.dead) this.pl[e.o].food += U[e.t].food;
    for (const b of this.blds) if (b.o < 4) { const d = B[b.t]; if (b.bp >= 1 && d.food) this.pl[b.o].cap += d.food; if (b.q[0] && b.q[0].paid) this.pl[b.o].food += b.q[0].food || 0; }
    for (const p of this.pl) p.cap = Math.min(FOODMAX, p.cap);
  }
  rebuildHash() { const h = this.hash; h.clear(); for (const e of this.units) { if (e.dead || e.hid) continue; const k = (e.z >> 2) * 64 + (e.x >> 2); const a = h.get(k); a ? a.push(e) : h.set(k, [e]); } }
  around(x, z, r, f) { const a = Math.max(0, x - r >> 2), b = Math.min(31, x + r >> 2), c = Math.max(0, z - r >> 2), d = Math.min(31, z + r >> 2), r2 = r * r; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const l = this.hash.get(j * 64 + i); if (l) for (const e of l) if (!e.dead && (e.x - x) ** 2 + (e.z - z) ** 2 <= r2) f(e); } }
  buff(e, s, a, t, id) { if (e.k != 'u') return; const o = e.bf.find(b => b.id == id && b.s == s); if (o) { o.t = Math.max(o.t, this.t + t); o.a = a; } else e.bf.push({ s, a, t: this.t + t, id }); }
  st(e, s) { let v = 0; if (s == 'slow') { for (const b of e.bf) if (b.s == s) v = Math.max(v, b.a); return v; } for (const b of e.bf) if (b.s == s) v += b.a; if (e.inv) for (const i of e.inv) if (i && IT[i.t].st && IT[i.t].st[s]) v += IT[i.t].st[s]; return v; }
  armor(e) { const d = this.def(e); let a = d.ar || 0; if (e.k == 'u') { a += this.st(e, 'ar'); if (e.o < 4 && !e.hero) a += this.pl[e.o].up.armor * 1.5; if (e.hero) a += (e.lvl - 1) * .4; } else if (e.tier > 1) a += e.tier; return a; }
  dmgOf(e) { const d = this.def(e); let v = d.dmg; if (e.k == 'u') { if (e.hero) v += (e.lvl - 1) * 2.6; else if (e.o < 4) v *= 1 + this.pl[e.o].up.weapon * .12; v = (v + (e.inv ? this.st(e, 'dmg') - this.auraPct(e) : 0)) * (1 + this.auraPct(e)); } return v; }
  auraPct(e) { let v = 0; for (const b of e.bf) if (b.s == 'dmg') v += b.a; return v; }
  speed(e) { const d = U[e.t]; let v = d.spd; if (e.inv) for (const i of e.inv) if (i && IT[i.t].st?.spd) { v += IT[i.t].st.spd; break; } let p = 0; for (const b of e.bf) if (b.s == 'spd') p += b.a; return v * (1 + p) * (1 - this.st(e, 'slow')); }
  rate(e) { let p = 1; for (const b of e.bf) { if (b.s == 'as' || b.s == 'spd') p += b.a; } return p * (1 - this.st(e, 'slow') * .5); }
  // enemies can only see veiled elves up close
  veiled(e) { return e.k == 'u' && e.o < 4 && U[e.t].f == 'elf' && !e.summ && this.t - e.still > 2 && e.still > 0 && this.night(); }
  canSee(o, e) { if (!this.veiled(e) || e.o == o) return true; let s = false; this.around(e.x, e.z, 3.5, q => { if (q.o == o) s = true; }); return s; }
  // ---------- pathfinding ----------
  los(x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d * 3), dx = (x1 - x0) / n, dz = (z1 - z0) / n, ox = -dz / (d / n || 1) * .28, oz = dx / (d / n || 1) * .28;
    for (let i = 1; i <= n; i++) { const x = x0 + dx * i, z = z0 + dz * i; if (!this.free(x + ox, z + oz) || !this.free(x - ox, z - oz)) return false; } return true;
  }
  // A* over the cell grid. Ends on any cell within `reach` of the goal, else goes to the closest cell found.
  astar(sx, sz, tx, tz, reach, cap = 7000) {
    const g = this.gA, gen = this.gen, par = this.par, cl = this.closed, G = ++this.gn, blk = this.block, s = this.ci(sx, sz), heap = [], hk = [];
    const hf = (x, z) => { const dx = Math.abs(x + .5 - tx), dz = Math.abs(z + .5 - tz); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
    const push = (i, f) => { let p = heap.length; heap.push(i); hk.push(f); while (p) { const q = p - 1 >> 1; if (hk[q] <= f) break; heap[p] = heap[q]; hk[p] = hk[q]; p = q; } heap[p] = i; hk[p] = f; };
    const pop = () => { const r = heap[0], i = heap.pop(), f = hk.pop(), n = heap.length; if (n) { let p = 0; for (; ;) { let l = p * 2 + 1; if (l >= n) break; if (l + 1 < n && hk[l + 1] < hk[l]) l++; if (hk[l] >= f) break; heap[p] = heap[l]; hk[p] = hk[l]; p = l; } heap[p] = i; hk[p] = f; } return r; };
    g[s] = 0; gen[s] = G; par[s] = -1; push(s, hf(s % N, s / N | 0)); let best = s, bh = 1e9, n = 0;
    while (heap.length && n++ < cap) {
      const i = pop(); if (cl[i] == G) continue; cl[i] = G; const x = i % N, z = i / N | 0, d = Math.hypot(x + .5 - tx, z + .5 - tz);
      if (d < bh) { bh = d; best = i; } if (d <= Math.max(reach, .72)) { best = i; bh = -1; break; }
      for (let k = 0; k < 8; k++) {
        const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k], X = x + dx, Z = z + dz, j = Z * N + X;
        if (X < 0 || Z < 0 || X >= N || Z >= N || blk[j] || cl[j] == G || k > 3 && (blk[z * N + X] || blk[Z * N + x])) continue;
        const c = g[i] + (k > 3 ? 1.414 : 1); if (gen[j] != G || c < g[j]) { g[j] = c; gen[j] = G; par[j] = i; push(j, c + hf(X, Z) * 1.02); }
      }
    }
    const pts = []; for (let i = best; i >= 0 && i != s; i = par[i]) pts.push(i); pts.reverse();
    // string-pull into a few straight legs
    const out = []; let cx = sx, cz = sz;
    for (let i = 0; i < pts.length;) { let j = Math.min(pts.length - 1, i + 24); while (j > i && !this.los(cx, cz, pts[j] % N + .5, (pts[j] / N | 0) + .5)) j = i + (j - i >> 1); cx = pts[j] % N + .5; cz = (pts[j] / N | 0) + .5; out.push(cx, cz); i = j + 1; }
    out.ok = bh < 0; return out;
  }
  // flow field shared by every unit in a group order
  field(tx, tz) {
    const k = this.ci(tx, tz); let f = this.fields.get(k); if (f && (f.v == this.bver || this.t - f.t < 4)) { f.u = this.t; return f; }
    const D = new Uint16Array(N * N).fill(65535), B0 = [], blk = this.block; let start = [k];
    if (blk[k]) { start = []; for (let r = 1; r < 6 && !start.length; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const x = (tx | 0) + dx, z = (tz | 0) + dz; if (this.free(x, z)) start.push(z * N + x); } }
    for (const i of start) { D[i] = 0; } B0[0] = start;
    for (let c = 0; c < B0.length; c++) { const l = B0[c]; if (!l) continue; for (const i of l) { if (D[i] != c) continue; const x = i % N, z = i / N | 0; for (let q = 0; q < 8; q++) { const dx = [1, -1, 0, 0, 1, 1, -1, -1][q], dz = [0, 0, 1, -1, 1, -1, 1, -1][q], X = x + dx, Z = z + dz, j = Z * N + X; if (X < 0 || Z < 0 || X >= N || Z >= N || blk[j] || q > 3 && (blk[z * N + X] || blk[Z * N + x])) continue; const e = c + (q > 3 ? 7 : 5); if (e < D[j]) { D[j] = e; (B0[e] ||= []).push(j); } } } B0[c] = null; }
    f = { D, v: this.bver, t: this.t, u: this.t }; this.fields.set(k, f); if (this.fields.size > 24) { let o = null, ot = 1e9; for (const [q, v] of this.fields) if (v.u < ot) { ot = v.u; o = q; } this.fields.delete(o); } return f;
  }
  // walk toward a point; true once within reach
  go(e, x, z, reach, ff) {
    const d = Math.hypot(x - e.x, z - e.z), df = U[e.t]; if (d <= reach) return true; if (!df.spd || this.t < e.stun) return false;
    let gx = x, gz = z;
    if (!df.fly) {
      if ((this.tick + e.id) % 6 == 0 || e.ds === undefined || e.dgx != x || e.dgz != z) { if (e.dgx != x || e.dgz != z) { if (e.dgx === undefined || Math.hypot(e.dgx - x, e.dgz - z) > 1) e.path = null; e.dgx = x; e.dgz = z; } const k = Math.max(0, (d - Math.max(0, reach - .5)) / d); e.ds = d < 26 && this.los(e.x, e.z, e.x + (x - e.x) * k, e.z + (z - e.z) * k); }
      if (!e.ds) {
        if (ff && d > 5) {
          const D = this.field(x, z).D, X = e.x | 0, Z = e.z | 0; let bd = D[Z * N + X], bx = X, bz = Z;
          for (let q = 0; q < 8; q++) { const dx = [1, -1, 0, 0, 1, 1, -1, -1][q], dz = [0, 0, 1, -1, 1, -1, 1, -1][q], nx = X + dx, nz = Z + dz; if (!this.free(nx, nz) || q > 3 && (!this.free(X + dx, Z) || !this.free(X, Z + dz))) continue; const v = D[nz * N + nx]; if (v < bd) { bd = v; bx = nx; bz = nz; } }
          if (bx == X && bz == Z) return bd == 65535 ? this.stuck(e, 1) : d < 8; gx = bx + .5; gz = bz + .5;
        } else {
          if (!e.path || e.stk > 24) { if (this.pathBudget <= 0) return false; this.pathBudget--; e.path = this.astar(e.x, e.z, x, z, reach); e.pi = 0; e.stk = 0; if (!e.path.length) { e.path = null; return this.stuck(e, 1); } }
          const p = e.path; while (e.pi < p.length && Math.hypot(p[e.pi] - e.x, p[e.pi + 1] - e.z) < .35) e.pi += 2;
          if (e.pi >= p.length) { const ok = p.ok; e.path = null; return !ok ? this.stuck(e, 1) : false; } gx = p[e.pi]; gz = p[e.pi + 1];
        }
      }
    }
    const L = Math.hypot(gx - e.x, gz - e.z) || 1, v = Math.min(this.speed(e) * TICK, L); let vx = (gx - e.x) / L, vz = (gz - e.z) / L;
    // steer around a friend who is standing still right in front
    if (!df.fly && !e.ghost) { let sx = 0, sz = 0; this.around(e.x + vx * .7, e.z + vz * .7, .75, q => { if (q != e && !q.ghost && !U[q.t].fly && !q.mv) { const s = (q.x - e.x) * vz - (q.z - e.z) * vx > 0 ? -1 : 1; sx += vz * s; sz += -vx * s; } }); if (sx || sz) { vx += sx * .8; vz += sz * .8; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l; } }
    const ox = e.x, oz = e.z; this.shift(e, vx * v, vz * v); e.mv = 2; e.still = 0; const want = Math.atan2(vx, vz); let da = want - e.a; da = Math.atan2(Math.sin(da), Math.cos(da)); e.a += da * .35;
    e.stk = Math.hypot(e.x - ox, e.z - oz) < v * .3 ? (e.stk || 0) + 1 : Math.max(0, (e.stk || 0) - .5); return false;
  }
  stuck(e) { e.bad = (e.bad || 0) + 1; return e.bad > 3 ? (e.bad = 0, true) : false; }
  shift(e, dx, dz) { if (U[e.t].fly) { e.x = clamp(e.x + dx, 2, N - 2); e.z = clamp(e.z + dz, 2, N - 2); return; } if (this.free(e.x + dx, e.z + dz)) { e.x += dx; e.z += dz; } else if (this.free(e.x + dx, e.z)) e.x += dx; else if (this.free(e.x, e.z + dz)) e.z += dz; }
  separate() {
    for (const e of this.units) {
      if (e.dead || e.hid || e.ghost) continue; const d = U[e.t], fl = !!d.fly; let px = 0, pz = 0;
      this.around(e.x, e.z, d.r + 1, q => { if (q == e || q.ghost || !!U[q.t].fly != fl) return; const m = (d.r + U[q.t].r) * .95, dx = e.x - q.x, dz = e.z - q.z, l = Math.hypot(dx, dz); if (l >= m) return; const w = q.mv && !e.mv && q.o == e.o ? .5 : e.mv && !q.mv ? .2 : .32, s = (m - l) * w; if (l < .01) { px += (e.id % 2 - .5) * .1; pz += (e.id % 3 - 1) * .1; } else { px += dx / l * s; pz += dz / l * s; } });
      if (px || pz) { const l = Math.hypot(px, pz), k = l > .14 ? .14 / l : 1; if (U[e.t].spd) this.shift(e, px * k, pz * k); }
    }
  }
  // ---------- combat ----------
  reachOf(e, t) { const r = U[e.t]?.rng ?? B[e.t].rng; return r + (U[e.t]?.r || 1) + (t.k == 'b' ? t.s * .5 + (r < 1.5 ? .35 : 0) : U[t.t].r); }
  edist(e, t) { if (t.k != 'b') return dst(e, t); const h = t.s / 2, dx = Math.max(0, Math.abs(e.x - t.x) - h), dz = Math.max(0, Math.abs(e.z - t.z) - h); return Math.hypot(dx, dz) + h; }
  canHit(e, t) { const d = this.def(e); return !(t.k == 'u' && U[t.t].fly && ((d.rng || 0) < 1.5 || d.noAir)); }
  acquire(e, r) {
    let best = null, bs = 1e9; const d = this.def(e);
    this.around(e.x, e.z, r, q => { if (!this.foe(e.o, q.o) || q.hid || !this.canHit(e, q) || !this.canSee(e.o, q)) return; if (e.o != NEUT && q.o == NEUT && !q.aggro) return; let s = dst(e, q); if (d.minr && s < d.minr) return; s += U[q.t].worker ? 3 : 0; s += q.hp / q.mhp * 1.2; if (s < bs) { bs = s; best = q; } });
    if (!best || d.at == 'siege') for (const b of this.blds) { if (!this.foe(e.o, b.o) || b.dead) continue; const s = this.edist(e, b) - b.s / 2 + (B[b.t].dmg ? 0 : d.at == 'siege' ? 1 : 4); if (s < r && s < bs) { bs = s; best = b; } }
    return best;
  }
  strike(e, t) {
    const d = this.def(e); e.cd = d.cd / (e.k == 'u' ? this.rate(e) : 1); e.atkT = this.t; e.still = 0; if (e.k == 'u') e.a = Math.atan2(t.x - e.x, t.z - e.z);
    let v = this.dmgOf(e) * (.9 + this.rnd() * .2), crit = 0;
    if (e.hero) d.abl.forEach((a, i) => { const q = A[a]; if (q.k == 'crit' && e.al[i] && this.rnd() < q.ch) { v *= q.mul[e.al[i] - 1]; crit = 1; } });
    const rng = d.rng || 0;
    if (rng < 1.5) { this.hurt(t, v, d.at, e, crit); this.emit('hit', { x: t.x, z: t.z, y: 1, w: 1, o: e.o, crit }); }
    else {
      if (t.k == 'u' && !U[t.t].fly && e.k == 'u' && !d.fly && this.ht(t.x, t.z) - this.ht(e.x, e.z) > 1.4 && this.rnd() < .25) v = 0;   // high ground
      const y = this.yOf(e) + (d.h || 1) * .7; this.pr.push({ x: e.x, y, z: e.z, sx: e.x, sz: e.z, sy: y, t: t.id, tx: t.x, tz: t.z, s: e.id, o: e.o, d: v, at: d.at, k: d.proj || 'arrow', sp: d.proj == 'rock' ? 11 : 15, spl: d.splash || 0, slow: d.slow || 0, crit });
      this.emit('shoot', { x: e.x, z: e.z, p: d.proj || 'arrow' });
    }
  }
  yOf(e) { const d = U[e.t]; return this.ht(e.x, e.z) + (d && d.fly ? 2.6 : 0); }
  hurt(t, v, at, src, crit) {
    if (!t || t.dead || t.o == PASS || !v) return; const d = this.def(t), am = d.am || 'medium'; let m = v * (DMG[at] || DMG.blade)[am];
    const ar = this.armor(t); m *= ar >= 0 ? 1 - ar * .06 / (1 + ar * .06) : 1; t.hp -= m; t.hurtT = this.t; t.hurtBy = src ? src.id : 0;
    if (crit) this.emit('text', { x: t.x, z: t.z, y: 2, s: Math.round(m) + '!', c: 'fire' });
    if (src && !src.dead) { const th = t.k == 'u' ? this.st(t, 'thorns') : 0; if (th && (this.def(src).rng || 0) < 1.5) { src.hp -= m * th; if (src.hp <= 0) this.kill(src, t); } }
    if (t.o == NEUT && src && t.camp != null) this.wake(t.camp, src);
    else if (t.k == 'u' && src && t.ord.k == 'idle' && !t.tg && this.foe(t.o, src.o)) { if (this.canHit(t, src) && !U[t.t].worker) t.tg = src.id; }
    if (t.o < 4 && src && src.o != t.o) { const p = this.pl[t.o]; if (!(this.t - (p.alarm || -99) < 14)) { p.alarm = this.t; this.emit('alarm', { x: t.x, z: t.z, o: t.o, b: t.k == 'b' }); } p.lastHit = { x: t.x, z: t.z, t: this.t, by: src.o, b: t.k == 'b' || !!U[t.t]?.worker }; }
    if (t.hp <= 0) this.kill(t, src);
  }
  wake(c, src) { for (const q of this.units) if (q.camp === c && !q.dead) { q.aggro = 1; if (!q.tg) q.tg = src.id; } }
  kill(t, src) {
    if (t.dead) return; t.dead = 1; t.hp = 0; const so = src ? src.o : NEUT; this.emit(t.k == 'b' ? 'ruin' : 'die', { x: t.x, z: t.z, y: this.yOf(t), t: t.t, o: t.o, a: t.a || 0, s: t.s || 0 });
    if (t.k == 'b') { this.clearB(t); for (const u2 of this.units) if (u2.hid == t.id) u2.hid = 0; if (src && so < 4) this.pl[so].st.kills++; this.checkOut(); return; }
    if (t.o < 4 && !t.summ) this.pl[t.o].st.lost++; if (so < 4) this.pl[so].st.kills++;
    if (t.hero) { this.pl[t.o].dead.push({ t: t.t, lvl: t.lvl, xp: t.xp, sp: t.sp, al: t.al, inv: t.inv, mhp: t.mhp, mmp: t.mmp }); this.emit('herodie', { o: t.o, n: U[t.t].n }); }
    if (so < 4 && !t.summ) this.giveXp(so, t.x, t.z, t.hero ? 80 + t.lvl * 40 : U[t.t].xp || 20, t.o == NEUT);
    if (t.camp != null) { const c = this.camps[t.camp]; c.n--; if (so < 4) { const g = 12 + U[t.t].lvl * 9 + (this.rnd() * 8 | 0); this.pl[so].g += g; this.emit('coin', { x: t.x, z: t.z, o: so, n: g }); } if (c.n <= 0) { c.done = 1; const D = DROPS[c.lv]; this.addItem(D[this.rnd() * D.length | 0], t.x, t.z); if (c.lv > 2) { const D2 = DROPS[c.lv - 1]; this.addItem(D2[this.rnd() * D2.length | 0], t.x + .8, t.z + .5); } if (so < 4) this.pl[so].st.camps++; this.emit('campclear', { x: t.x, z: t.z, o: so }); } }
  }
  clearB(b) { for (let z = b.cz; z < b.cz + b.s; z++) for (let x = b.cx; x < b.cx + b.s; x++) { const i = z * N + x; if (this.occ[i] == b.id) { this.occ[i] = 0; this.block[i] = this.w.walk[i] ? 0 : 1; } } this.bver++; }
  checkOut() { for (const p of this.pl) if (!p.out && !this.blds.some(b => b.o == p.i && !b.dead)) { p.out = true; this.emit('out', { o: p.i }); for (const e of this.units) if (e.o == p.i && !e.dead) this.kill(e, null); } const L = this.pl.filter(p => !p.out); if (this.over == null && this.pl.length > 1 && (L.length <= 1 || this.pl[this.me].out && !this.pl[this.me].ai)) { this.over = { win: L.length ? L[0].i : -1 }; this.emit('over', this.over); } }
  giveXp(o, x, z, v, creep) { const hs = this.units.filter(h => h.hero && h.o == o && !h.dead && Math.hypot(h.x - x, h.z - z) < 15); for (const h of hs) { let g = v / hs.length; if (creep) g *= h.lvl >= 7 ? .25 : h.lvl >= 5 ? .5 : 1; this.addXp(h, g); } }
  addXp(h, g) { if (h.lvl >= 10) return; h.xp += g; while (h.lvl < 10 && h.xp >= xpFor(h.lvl)) { h.lvl++; h.sp++; const a = U[h.t].attr, dh = a == 'str' ? 72 : a == 'agi' ? 52 : 45, dm = a == 'int' ? 38 : 22; h.mhp += dh; h.hp += dh; h.mmp += dm; h.mp += dm; this.emit('level', { x: h.x, z: h.z, o: h.o, n: U[h.t].n, l: h.lvl, id: h.id }); } }
  splash(x, z, r, v, at, src, o, slow, skip, fly) { this.around(x, z, r + .4, q => { if (q.id != skip && this.foe(o, q.o) && !(fly === 0 && U[q.t].fly)) { this.hurt(q, v, at, src); if (slow) this.buff(q, 'slow', slow, 3, 'chill'); } }); for (const b of this.blds) if (b.id != skip && !b.dead && this.foe(o, b.o) && Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) < r + b.s / 2 - .3) this.hurt(b, v, at, src); }
  // ---------- abilities ----------
  learn(h, i) { const a = A[U[h.t].abl[i]]; if (h.sp <= 0) return 'No skill points'; if (a.ult) { if (h.lvl < 6) return 'Needs hero level 6'; if (h.al[i]) return 'Already learned'; } else { if (h.al[i] >= 3) return 'Fully learned'; if (h.lvl < h.al[i] * 2 + 1) return 'Needs hero level ' + (h.al[i] * 2 + 1); } h.sp--; h.al[i]++; return ''; }
  canCast(h, i) { const a = A[U[h.t].abl[i]]; if (!h.al[i]) return 'Not learned yet'; if (a.k == 'aura' || a.k == 'crit') return 'Always active'; if (h.acd[i] > this.t) return 'Still recharging'; if (h.mp < a.mana) return 'Not enough mana'; if (this.t < h.stun) return 'Stunned'; return ''; }
  targeted(a) { return a.k == 'bolt' || a.k == 'chain' ? 'foe' : a.k == 'buff' ? 'ally' : a.k == 'burst' || a.k == 'dash' || a.k == 'zone' && !a.follow ? 'point' : ''; }
  cast(h, i, x, z, tid) {
    const a = A[U[h.t].abl[i]], l = h.al[i] - 1, t = this.get(tid), v = q => q ? q[Math.min(l, q.length - 1)] : 0; h.mp -= a.mana; h.acd[i] = this.t + a.cd; h.atkT = this.t; h.still = 0; h.cd = Math.max(h.cd, .4);
    if (t) { x = t.x; z = t.z; } if (x != null) h.a = Math.atan2(x - h.x, z - h.z);
    this.emit('cast', { a: a.id, k: a.k, c: a.c, x: x ?? h.x, z: z ?? h.z, sx: h.x, sz: h.z, r: a.r || 1, id: h.id, tid, o: h.o, ult: a.ult });
    const hit = (q, d) => { this.hurt(q, q.k == 'b' ? d * (a.bld || .4) : d, 'spell', h); if (q.dead) return; if (a.stun) q.stun = Math.max(q.stun || 0, this.t + (v(a.stun) * (q.hero ? .55 : 1))); if (a.slow) this.buff(q, 'slow', a.slow, 4, a.id); };
    const each = (x, z, r, f) => { this.around(x, z, r, q => { if (this.foe(h.o, q.o)) f(q); }); for (const b of this.blds) if (!b.dead && this.foe(h.o, b.o) && this.edist({ x, z }, b) < r + b.s / 2) f(b); };
    const friends = (x, z, r, f) => this.around(x, z, r, q => { if (q.o == h.o) f(q); });
    if (a.k == 'bolt') t && hit(t, v(a.dmg));
    if (a.k == 'chain') { let c = t, seen = new Set(), n = v(a.jumps), d = v(a.dmg), f = h; while (c && n--) { seen.add(c.id); this.emit('zap', { x0: f.x, z0: f.z, x1: c.x, z1: c.z }); f = { x: c.x, z: c.z }; hit(c, d); d *= .82; let b = null, bd = 5; this.around(f.x, f.z, 5, q => { const e = dst(q, f); if (!seen.has(q.id) && this.foe(h.o, q.o) && e < bd) { bd = e; b = q; } }); c = b; } }
    if (a.k == 'nova') { each(h.x, h.z, a.r, q => { if (a.pull && q.k == 'u' && U[q.t].spd) { const d = dst(h, q) || 1, m = Math.min(a.pull, d - .8); if (m > 0) this.shift(q, (h.x - q.x) / d * m, (h.z - q.z) / d * m); } hit(q, v(a.dmg)); }); if (a.heal) friends(h.x, h.z, a.r, q => this.heal(q, v(a.heal))); }
    if (a.k == 'burst') each(x, z, a.r, q => hit(q, v(a.dmg)));
    if (a.k == 'heal') friends(h.x, h.z, a.r, q => this.heal(q, v(a.amt)));
    if (a.k == 'buff' && t) { this.buff(t, a.stat, v(a.amt), a.dur, a.id); }
    if (a.k == 'dash') { const L = Math.hypot(x - h.x, z - h.z), m = Math.min(1, a.rng / L); let nx = h.x, nz = h.z; for (let k = 1; k <= 20; k++) { const X = h.x + (x - h.x) * m * k / 20, Z = h.z + (z - h.z) * m * k / 20; if (this.free(X, Z)) { nx = X; nz = Z; } } h.x = nx; h.z = nz; h.path = null; each(nx, nz, a.r, q => hit(q, v(a.dmg))); }
    if (a.k == 'zone') this.zn.push({ x: a.follow ? h.x : x, z: a.follow ? h.z : z, r: a.r, d: v(a.dps), t: this.t + a.dur, n: this.t + .4, o: h.o, s: h.id, f: a.follow ? h.id : 0, slow: a.slow || 0, bld: a.bld || .5, c: a.c, id: a.id });
    if (a.k == 'summon') for (let k = 0; k < v(a.count); k++) { const g = h.a + (k - v(a.count) / 2) * .7, s = this.addU(a.unit, h.o, h.x + Math.sin(g) * 1.8, h.z + Math.cos(g) * 1.8); s.summ = 1; s.exp = this.t + a.dur; s.mhp = s.hp = Math.round(s.mhp * (1 + l * .25)); this.emit('summon', { x: s.x, z: s.z, c: a.c }); }
  }
  heal(q, v) { if (q.dead || q.hp >= q.mhp) return; q.hp = Math.min(q.mhp, q.hp + v); if (v > 5) this.emit('heal', { x: q.x, z: q.z }); }
  useItem(h, s, x, z) {
    const it = h.inv[s]; if (!it) return 'Empty slot'; const d = IT[it.t]; if (!d.use) return 'Works while carried'; if (h.icd > this.t) return 'Still recharging';
    if (d.use == 'hp') { if (h.hp >= h.mhp) return 'Already at full health'; this.heal(h, d.amt); } if (d.use == 'mp') { if (h.mp >= h.mmp) return 'Already at full mana'; h.mp = Math.min(h.mmp, h.mp + d.amt); this.emit('heal', { x: h.x, z: h.z }); } if (d.use == 'xp') this.addXp(h, d.amt);
    if (d.use == 'flare') { this.flares.push({ x, z, r: 14, t: this.t + 20, o: h.o }); this.emit('cast', { a: 'flare', k: 'burst', c: 'gold', x, z, sx: h.x, sz: h.z, r: 2, o: h.o }); }
    if (d.use == 'cast') { if (Math.hypot(x - h.x, z - h.z) > 10) return 'Out of range'; this.emit('cast', { a: 'snap', k: 'burst', c: 'ice', x, z, sx: h.x, sz: h.z, r: 2.5, o: h.o }); this.splash(x, z, 2.5, 130, 'spell', h, h.o, .4); }
    if (d.use == 'drum') this.around(h.x, h.z, 8, q => { if (q.o == h.o) this.buff(q, 'as', .3, 15, 'drum'); });
    if (d.use == 'tp') { const b = this.near(this.blds, h, b => b.o == h.o && b.bp >= 1 && b.t.endsWith('_hall')); if (!b) return 'No hall to return to'; const g = []; this.around(h.x, h.z, 9, q => { if (q.o == h.o && !U[q.t].worker && U[q.t].spd) g.push(q); }); g.forEach((q, i) => { this.emit('summon', { x: q.x, z: q.z, c: 'gold' }); const an = i * 2.4, r = 3.5 + Math.sqrt(i) * .7; q.x = b.x + Math.cos(an) * r; q.z = b.z + Math.sin(an) * r; q.px = q.x; q.pz = q.z; q.path = null; q.tg = 0; q.ord = { k: 'idle' }; q.oq = []; this.unstick(q); }); this.emit('summon', { x: b.x, z: b.z, c: 'gold' }); }
    h.icd = this.t + 1.5; this.emit('item', { o: h.o }); if (d.one || it.ch && --it.ch <= 0) h.inv[s] = null; return '';
  }
  give(h, t, ch) { const i = h.inv.indexOf(null); if (i < 0) return false; h.inv[i] = { t, ch: ch ?? IT[t].ch }; const s = IT[t].st; if (s?.hp) { h.mhp += s.hp; h.hp += s.hp; } if (s?.mana) { h.mmp += s.mana; } return true; }
  dropItem(h, i) { const it = h.inv[i]; if (!it) return; h.inv[i] = null; const s = IT[it.t].st; if (s?.hp) { h.mhp -= s.hp; h.hp = Math.min(h.hp, h.mhp); } if (s?.mana) { h.mmp -= s.mana; h.mp = Math.min(h.mp, h.mmp); } const e = this.addItem(it.t, h.x + Math.sin(h.a) * 1.6, h.z + Math.cos(h.a) * 1.6, it.ch); e.nt = this.t + 4; }
  buyItem(o, shop, t) { const h = this.near(this.units, shop, q => q.hero && q.o == o && !q.dead); if (!h || dst(h, shop) > 7) return 'Bring a hero to the shop'; const p = this.pl[o]; if (p.g < IT[t].g) return 'Not enough gold'; if (!this.give(h, t)) return 'Inventory is full'; p.g -= IT[t].g; this.emit('item', { o }); return ''; }
  // ---------- economy ----------
  canPlace(t, cx, cz, o) {
    const d = B[t], s = d.s; let lo = 99, hi = -99, wet = 0, ramp = 0, blk = 0, dark = 0, bl = 0; if (cx < 2 || cz < 2 || cx + s > N - 2 || cz + s > N - 2) return 'Off the map';
    for (let z = cz; z < cz + s; z++) for (let x = cx; x < cx + s; x++) { const i = z * N + x, m = this.w.mat[i]; if (m == 4 || m == 5) wet = 1; if (m == 6) ramp = 1; if (this.block[i]) blk = this.block[i]; if (o == this.me && !this.pl[o].ai && !this.expl[i]) dark = 1; if (this.blight[i] < 100) bl = 1; }
    for (let z = cz; z <= cz + s; z++) for (let x = cx; x <= cx + s; x++) { const h = this.w.h[z * (N + 1) + x]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (dark) return 'Unexplored ground'; if (blk == 1) return 'Cliffs in the way'; if (blk == 2) return 'Trees in the way'; if (blk) return 'Another building is here'; if (wet) return 'Cannot build on water'; if (ramp) return 'Cannot build on a ramp'; if (hi - lo > 1.15) return 'Ground is too steep';
    if (d.role == 'hall') for (const m of this.blds) if (m.t == 'mine' && Math.max(Math.abs(m.x - cx - s / 2), Math.abs(m.z - cz - s / 2)) < 5) return 'Too close to a gold mine';
    if (d.f == 'undead' && d.role != 'hall' && bl) return 'Needs blighted ground'; return '';
  }
  need(t, o) { const d = U[t] || B[t]; const T = this.tier(o); if (d.tier > T) return 'Needs ' + B[this.pl[o].f + '_hall'].names[d.tier - 1]; return ''; }
  afford(o, g, l) { const p = this.pl[o]; return p.g < g ? 'Not enough gold' : p.l < l ? 'Not enough lumber' : ''; }
  // queue something in a building. kinds: u unit, h hero, rev revive, up upgrade, tier
  queue(b, kind, t) {
    const p = this.pl[b.o]; if (b.bp < 1) return 'Still being built'; if (b.q.length >= 5) return 'Queue is full'; let g, l, tot, food = 0;
    if (kind == 'u') { const d = U[t], n = this.need(t, b.o); if (n) return n; g = d.g; l = d.l; tot = d.t; food = d.food; }
    if (kind == 'h') { const n = this.heroCount(b.o); if (n >= this.tier(b.o)) return n >= 3 ? 'Three heroes at most' : 'Upgrade your hall for another hero'; if (this.hasHero(b.o, t)) return 'Already in your service'; g = n || p.used.hero ? U[t].g : 0; l = n || p.used.hero ? U[t].l : 0; tot = U[t].t; food = 5; }
    if (kind == 'rev') { const d = p.dead.find(d => d.t == t); if (!d || this.blds.some(q => q.o == b.o && q.q.some(j => j.k == 'rev' && j.t == t))) return 'Already returning'; g = 150 + d.lvl * 40; l = 0; tot = 16 + d.lvl * 5; food = 5; }
    if (kind == 'up') { const L = p.up[t]; if (L >= 3) return 'Fully researched'; if (L >= this.tier(b.o)) return 'Upgrade your hall first'; if (this.blds.some(q => q.o == b.o && q.q.some(j => j.k == 'up' && j.t == t))) return 'Already researching'; g = UPG[t].g * (1 + L * .6) | 0; l = UPG[t].l * (1 + L * .8) | 0; tot = UPG[t].t * (1 + L * .3); }
    if (kind == 'tier') { if (b.tier >= 3 || b.q.length) return b.tier >= 3 ? 'Fully upgraded' : 'Hall is busy'; const T = TIERCOST[b.tier]; g = T.g; l = T.l; tot = T.t; if (b.tier == 1 && !this.blds.some(q => q.o == b.o && q.bp >= 1 && B[q.t].role == 'altar')) return 'Needs ' + B[p.f + '_altar'].n; if (b.tier == 2 && !this.blds.some(q => q.o == b.o && q.bp >= 1 && B[q.t].role == 'smithy')) return 'Needs ' + B[p.f + '_smithy'].n; }
    const c = this.afford(b.o, g, l); if (c) return c; if (food && p.food + food > p.cap) return p.cap >= FOODMAX ? 'Army is at its largest' : 'Build more ' + B[p.f + '_farm'].n + 's'; p.g -= g; p.l -= l; b.q.push({ k: kind, t, left: tot, tot, food, g, l }); if (kind == 'h') p.used.hero = 1; return '';
  }
  heroCount(o) { return this.units.filter(q => q.hero && q.o == o && !q.dead).length + this.pl[o].dead.length + this.blds.reduce((s, b) => s + (b.o == o ? b.q.filter(j => j.k == 'h').length : 0), 0); }
  hasHero(o, t) { return this.units.some(q => q.t == t && q.o == o && !q.dead) || this.pl[o].dead.some(d => d.t == t) || this.blds.some(b => b.o == o && b.q.some(j => j.t == t)); }
  hire(o, inn, t) { const p = this.pl[o]; const n = this.heroCount(o); if (n >= this.tier(o)) return n >= 3 ? 'Three heroes at most' : 'Upgrade your hall for another hero'; if (this.hasHero(o, t)) return 'Already in your service'; const u0 = this.near(this.units, inn, q => q.o == o && !q.dead); if (!u0 || dst(u0, inn) > 8) return 'Send a unit to the inn first'; const c = this.afford(o, U[t].g, U[t].l); if (c) return c; if (p.food + 5 > p.cap) return 'Need more food'; p.g -= U[t].g; p.l -= U[t].l; const h = this.addU(t, o, inn.x + 2.5, inn.z + 2.5); this.emit('trained', { o, t, x: h.x, z: h.z, id: h.id }); return ''; }
  cancel(b, i) { const j = b.q[i]; if (!j) return; b.q.splice(i, 1); const p = this.pl[b.o]; p.g += j.g; p.l += j.l; }
  finishJob(b, j) {
    const p = this.pl[b.o]; const spawn = t => { const an = b.rx != null ? Math.atan2(b.rz - b.z, b.rx - b.x) : .8, r = b.s / 2 + .7; const e = this.addU(t, b.o, b.x + clamp(Math.cos(an) * 9, -r, r), b.z + clamp(Math.sin(an) * 9, -r, r)); if (b.rx != null) { const m = this.get(b.rid); if (U[t].worker && m && m.t == 'mine') this.setOrd(e, { k: 'gather', id: m.id }); else if (U[t].worker && b.rt != null) this.setOrd(e, { k: 'lumber', c: b.rt }); else e.ord = { k: 'move', x: b.rx, z: b.rz }; } this.emit('trained', { o: b.o, t, x: e.x, z: e.z, id: e.id }); return e; };
    if (j.k == 'u') spawn(j.t); if (j.k == 'h') spawn(j.t);
    if (j.k == 'rev') { const i = p.dead.findIndex(d => d.t == j.t), d = p.dead.splice(i, 1)[0], e = spawn(j.t); Object.assign(e, d); e.hp = e.mhp; e.mp = e.mmp * .6; }
    if (j.k == 'up') { p.up[j.t]++; this.emit('research', { o: b.o, n: UPG[j.t].n + ' ' + p.up[j.t] }); }
    if (j.k == 'tier') { b.tier++; const m = 1 + .25 * (b.tier - 1); b.hp += B[b.t].hp * m - b.mhp; b.mhp = B[b.t].hp * m; this.emit('research', { o: b.o, n: B[b.t].names[b.tier - 1] }); this.emit('level', { x: b.x, z: b.z, o: -1 }); }
  }
  spreadBlight(b, r, amt) { let ch = 0; for (let z = Math.max(0, b.z - r | 0); z < Math.min(N, b.z + r + 1); z++) for (let x = Math.max(0, b.x - r | 0); x < Math.min(N, b.x + r + 1); x++) { const i = z * N + x, d = Math.hypot(x + .5 - b.x, z + .5 - b.z); if (d < r && this.w.mat[i] != 3 && this.w.mat[i] != 5 && this.blight[i] < 255) { this.blight[i] = Math.min(255, this.blight[i] + amt * (1.15 - d / r)); ch = 1; } } if (ch) this.blightVer++; }
  chopTree(c, e) { const h = this.treeHp.get(c); if (h === undefined) return 0; const n = Math.min(h, 2 + (e.o < 4 ? this.pl[e.o].up.packs * .8 : 0)); if (h - n <= 0) { this.treeHp.delete(c); this.block[c] = 0; this.bver++; this.treeVer++; this.emit('treefall', { x: c % N + .5, z: (c / N | 0) + .5, c }); } else this.treeHp.set(c, h - n); return n; }
  // connected walkable areas, so workers are only sent to trees they can walk to
  regions() {
    if (this.regV == this.bver) return this.reg; this.regV = this.bver; const R = this.reg = new Int16Array(N * N), st = []; let n = 0;
    for (let s = 0; s < N * N; s++) { if (R[s] || this.block[s]) continue; R[s] = ++n; st.push(s); while (st.length) { const c = st.pop(), x = c % N; for (const j of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (j >= 0 && j < N * N && !R[j] && !this.block[j]) { R[j] = n; st.push(j); } } }
    return R;
  }
  // can worker e stand next to tree c? without e: is any side of it open
  canCut(c, e) { if (!this.treeHp.has(c)) return false; const S = [c - 1, c + 1, c - N, c + N], k = e ? this.regions()[this.ci(e.x, e.z)] : 0; return k ? S.some(j => this.reg[j] == k) : S.some(j => !this.block[j]); }
  // nearest tree to a spot. sp varies the pick so a crew spreads out; -1 takes the closest
  findTree(x, z, r = 16, sp, e) { let b = -1, bd = 1e9; const X = x | 0, Z = z | 0; for (let q = 0; q <= r; q++) { for (let dz = -q; dz <= q; dz++) for (let dx = -q; dx <= q; dx += Math.abs(dz) == q ? 1 : 2 * q) { const c = (Z + dz) * N + X + dx; if (X + dx < 1 || Z + dz < 1 || X + dx > N - 2 || Z + dz > N - 2 || !this.canCut(c, e)) continue; const d = Math.hypot(dx, dz) + (sp == -1 ? 0 : ((c * 7 + (sp || 0) * 13) % 5) * .3); if (d < bd) { bd = d; b = c; } } if (b >= 0 && q > bd) break; } return b; }
  dropoff(e, wood) { return this.near(this.blds, e, b => b.o == e.o && !b.dead && b.bp >= 1 && (B[b.t].role == 'hall' || wood && B[b.t].role == 'smithy')); }
  // ---------- orders ----------
  order(o, ids, c) {
    const us = ids.map(i => this.get(i)).filter(e => e && e.k == 'u' && e.o == o); if (!us.length) return; const pt = c.x != null, n = us.length;
    // spread a group into rows around the destination, slow heavy units behind
    let slots = null; if (pt && n > 1 && (c.k == 'move' || c.k == 'amove' || c.k == 'patrol')) { const mx = us.reduce((s, e) => s + e.x, 0) / n, mz = us.reduce((s, e) => s + e.z, 0) / n, a = Math.atan2(c.x - mx, c.z - mz), w = Math.ceil(Math.sqrt(n * 1.6)), rk = e => U[e.t].rng > 1.5 ? U[e.t].rng : 0; us.sort((a, b) => rk(a) - rk(b)); slots = us.map((e, i) => { const r = i / w | 0, cN = Math.min(w, n - r * w), cx = (i % w - (cN - 1) / 2) * 1.15, cz = -r * 1.15; let x = c.x + Math.cos(a) * cx + Math.sin(a) * cz, z = c.z - Math.sin(a) * cx + Math.cos(a) * cz; if (!this.free(x, z)) { x = c.x; z = c.z; } return [x, z]; }); }
    us.forEach((e, i) => { const q = Object.assign({}, c); delete q.q; if (slots) { q.x = slots[i][0]; q.z = slots[i][1]; q.gx = c.x; q.gz = c.z; if (n > 5) q.ff = 1; } if (c.k == 'patrol') { q.x0 = e.x; q.z0 = e.z; } if (c.q && e.ord.k != 'idle') e.oq.push(q); else { e.oq = []; this.setOrd(e, q); } });
  }
  setOrd(e, q) { if (e.bld) e.bld = 0; e.ord = q; if (q.k == 'lumber' || q.k == 'gather') e.job = q; e.tg = 0; e.path = null; e.stk = 0; e.bad = 0; e.chop = 0; e.gs = 0; e.dgx = undefined; if (e.hid && this.get(e.hid)?.t != 'mine') { e.hid = 0; this.unstick(e); } }
  done(e) { e.path = null; e.tg = 0; if (e.oq.length) this.setOrd(e, e.oq.shift()); else { e.ord = { k: 'idle' }; e.hx = e.o == NEUT ? e.hx : e.x; e.hz = e.o == NEUT ? e.hz : e.z; } }
  build(o, ids, t, cx, cz, q) { const r = this.canPlace(t, cx, cz, o) || this.need(t, o) || this.afford(o, B[t].g, B[t].l); if (r) return r; const w = this.near(ids.map(i => this.get(i)).filter(e => e && U[e.t]?.worker), { x: cx, z: cz }); if (!w) return 'Select a worker'; const p = this.pl[o]; p.g -= B[t].g; p.l -= B[t].l; const c = { k: 'build', t, cx, cz, x: cx + B[t].s / 2, z: cz + B[t].s / 2 }; if (q && w.ord.k == 'build') w.oq.push(c); else { this.refund(w); w.oq = []; this.setOrd(w, c); } return ''; }
  refund(w) { for (const c of [w.ord, ...w.oq]) if (c.k == 'build' && !c.placed) { const p = this.pl[w.o]; p.g += B[c.t].g; p.l += B[c.t].l; c.placed = 1; } }
  // ---------- per-unit brain ----------
  fight(e, t, chase) {
    const d = U[e.t], D = this.edist(e, t), R = this.reachOf(e, t); if (D <= R && !(d.minr && D < d.minr)) { if (e.cd <= 0 && this.t >= e.stun) this.strike(e, t); else { let da = Math.atan2(t.x - e.x, t.z - e.z) - e.a; e.a += Math.atan2(Math.sin(da), Math.cos(da)) * .3; } e.still = 0; return true; }
    if (chase && d.spd) { if (this.go(e, t.x, t.z, t.k == 'b' ? Math.max(.3, (d.rng < 1.5 ? t.s / 2 + 1.1 : R)) : Math.max(.2, R - .1))) if (d.rng < 1.5 && D > R + .8) return false; return true; } return false;
  }
  think(e) {
    const d = U[e.t], o = e.ord; if (e.cd > 0) e.cd -= TICK; if (e.mv) e.mv--; if (this.t < e.stun) return; if (e.summ && this.t > e.exp) { e.dead = 1; this.emit('summon', { x: e.x, z: e.z, c: 'ice' }); return; }
    e.ghost = d.worker && (o.k == 'gather' || o.k == 'lumber') ? 1 : 0;
    if (!e.mv && !e.still) e.still = this.t;
    if (e.o == NEUT && e.camp != null) return this.creep(e);
    const scan = (this.tick + e.id) % 8 == 0;
    if (d.spell && scan && !(e.scd > this.t)) this.autocast(e, SPELL[d.spell]);
    if (e.hero && scan) for (const it of this.items) if (!it.dead && !(it.nt > this.t) && dst(it, e) < 1.1 && this.give(e, it.t, it.ch)) { it.dead = 1; this.emit('pick', { x: it.x, z: it.z, o: e.o, n: IT[it.t].n }); }
    let t = this.get(e.tg); if (t && (t.hid || !this.foe(e.o, t.o) && !(o.k == 'atk') || !this.canSee(e.o, t))) { t = null; e.tg = 0; }
    switch (o.k) {
      case 'idle': case 'hold': {
        if (d.worker && !e.tg) { if (e.o < 4 && scan && B[this.pl[e.o].f + '_hall']) { for (const b of this.blds) if (b.o == e.o && !b.dead && b.bp >= 1 && b.hp < b.mhp * .98 && dst(b, e) < 9 && (d.f == 'human' || d.f == 'orc')) { this.setOrd(e, { k: 'repair', id: b.id }); return; } } return; }
        if (!t && scan && d.dmg) { t = this.acquire(e, o.k == 'hold' ? this.reachOf(e, { k: 'u', t: 'human_melee' }) : Math.max(8, d.rng + 2)); e.tg = t ? t.id : 0; if (t) { e.gx = e.x; e.gz = e.z; } }
        if (t) { if (o.k == 'hold') { if (!this.fight(e, t, false)) e.tg = 0; } else if (Math.hypot(e.x - (e.hx ?? e.x), e.z - (e.hz ?? e.z)) > 13 || !this.fight(e, t, true)) { e.tg = 0; if (e.hx != null) this.setOrd(e, { k: 'move', x: e.hx, z: e.hz }); } }
        break;
      }
      case 'move': { if (this.go(e, o.x, o.z, .25, o.ff) || e.stk > 40 && Math.hypot(e.x - o.x, e.z - o.z) < 4 || e.stk > 100) this.done(e); break; }
      case 'amove': case 'patrol': {
        if (!t && scan) { t = this.acquire(e, Math.max(8, d.rng + 2)); e.tg = t ? t.id : 0; }
        if (t && this.fight(e, t, true)) { if (t.k == 'b' && scan) { const n = this.acquire(e, 8); if (n && n.k == 'u') e.tg = n.id; } break; } e.tg = 0;
        if (this.go(e, o.x, o.z, .4, o.ff) || e.stk > 50 && Math.hypot(e.x - o.x, e.z - o.z) < 5 || e.stk > 120) { if (o.k == 'patrol') { const x = o.x, z = o.z; o.x = o.x0; o.z = o.z0; o.x0 = x; o.z0 = z; e.stk = 0; } else this.done(e); } break;
      }
      case 'atk': { const q = this.get(o.id); if (!q || !this.canHit(e, q) || !this.canSee(e.o, q)) { this.done(e); break; } e.tg = q.id; if (!this.fight(e, q, true) && e.stk > 60) this.done(e); break; }
      case 'follow': { const q = this.get(o.id); if (!q) { this.done(e); break; } this.go(e, q.x, q.z, 2); break; }
      case 'pick': { const q = this.id.get(o.id); if (!q || q.dead) { this.done(e); break; } q.nt = 0; if (this.go(e, q.x, q.z, .9)) { if (e.hero) { if (e.inv.indexOf(null) < 0) this.emit('msg', { o: e.o, s: 'Inventory is full' }); else if (this.give(e, q.t, q.ch)) { q.dead = 1; this.emit('pick', { x: q.x, z: q.z, o: e.o, n: IT[q.t].n }); } } this.done(e); } break; }
      case 'cast': {
        const a = A[d.abl[o.i]], q = o.id ? this.get(o.id) : null; if (o.id && !q || this.canCast(e, o.i)) { this.done(e); break; } const x = q ? q.x : o.x, z = q ? q.z : o.z;
        if (a.k == 'dash' || this.go(e, x, z, a.rng + (q && q.k == 'b' ? q.s / 2 : .3))) { this.cast(e, o.i, x, z, o.id); if (e.ord == o) this.done(e); } break;
      }
      case 'gather': this.gather(e, o); break;
      case 'lumber': this.lumber(e, o); break;
      case 'build': {
        const bd = B[o.t]; if (!this.go(e, o.x, o.z, bd.s / 2 + 1)) break; const r = this.canPlaceNow(o); if (r) { this.refund(e); this.emit('msg', { o: e.o, s: r }); this.done(e); break; }
        o.placed = 1; const b = this.addB(o.t, e.o, o.cx, o.cz, .01); this.emit('place', { x: b.x, z: b.z, o: e.o }); if (d.f == 'human' || d.f == 'orc') { e.ord = { k: 'repair', id: b.id }; e.path = null; if (d.f == 'orc') e.hid = b.id; } else { b.auto = 1; this.done(e); if (e.ord.k == 'idle') this.backToWork(e); } break;
      }
      case 'repair': {
        const b = this.get(o.id); if (!b || b.bp >= 1 && b.hp >= b.mhp) { e.hid = 0; this.unstick(e); this.done(e); if (e.ord.k == 'idle') this.backToWork(e); break; }
        if (e.hid || this.go(e, b.x, b.z, b.s / 2 + 1.1)) { e.atkT = this.t - (this.t % .8); e.still = 0; e.a = Math.atan2(b.x - e.x, b.z - e.z); if (b.bp < 1) b.wk = (b.wk || 0) + 1; else { const p = this.pl[e.o], h = Math.min(b.mhp - b.hp, b.mhp * TICK / 45); if (p.g >= 1) { b.hp += h; p.g = Math.max(0, p.g - h / b.mhp * B[b.t].g * .35); } } if ((this.tick + e.id) % 16 == 0) this.emit('hammer', { x: b.x + (e.x - b.x) * .7, z: b.z + (e.z - b.z) * .7 }); } break;
      }
    }
  }
  canPlaceNow(o) { for (let z = o.cz; z < o.cz + B[o.t].s; z++) for (let x = o.cx; x < o.cx + B[o.t].s; x++) if (this.block[z * N + x]) return 'Something is in the way'; return ''; }
  // after building or mending, go back to the job the worker had before
  backToWork(e) {
    const h = this.dropoff(e); if (!h) return; const j = e.job; if (j && j.k == 'lumber') { const near = j.c >= 0, c = this.findTree(near ? j.c % N : e.x, near ? j.c / N | 0 : e.z, 20, e.id, e); if (c >= 0) return this.setOrd(e, { k: 'lumber', c }); }
    const old = j && j.k == 'gather' && this.get(j.id), m = old && !old.dead ? old : this.near(this.blds, e, b => b.t == 'mine' && b.gold > 0 && dst(b, h) < 13), n = m ? this.units.filter(q => q.o == e.o && !q.dead && q.ord.k == 'gather' && q.ord.id == m.id).length : 9; if (m && n < 5) this.setOrd(e, { k: 'gather', id: m.id }); else { const c = this.findTree(e.x, e.z, 20, e.id, e); if (c >= 0) this.setOrd(e, { k: 'lumber', c }); }
  }
  // drop off what the worker carries, then carry on with that kind of work
  returnLoad(e) { if (!e.carry) return; const wood = e.carry.k == 'l', o = e.ord; if (!(o.k == 'lumber' && wood || o.k == 'gather' && !wood)) { const m = wood ? null : this.near(this.blds, e, b => b.t == 'mine' && !b.dead); this.setOrd(e, wood ? { k: 'lumber', c: this.findTree(e.x, e.z, 24, e.id, e) } : { k: 'gather', id: m ? m.id : 0 }); } e.oq = []; e.gs = 2; e.path = null; }
  deliver(e, wood) { const h = this.dropoff(e, wood); if (!h) return -1; if (!this.go(e, h.x, h.z, h.s / 2 + .9)) return 0; const p = this.pl[e.o], c = e.carry; let n = c.n; if (c.k == 'g') { n = Math.round(n * UPKEEP[upkeepOf(p.food)][1] * (p.ai && p.diff == 2 ? 1.15 : 1)); p.g += n; p.st.mined += n; } else { p.l += Math.round(n); p.st.chopped += n; } this.emit('deliver', { x: e.x, z: e.z, o: e.o, n: Math.round(n), w: c.k }); e.carry = null; return 1; }
  gather(e, o) {
    const m = this.get(o.id); if (e.hid) { if (!m) { e.hid = 0; return; } if (this.t >= e.wt) { e.hid = 0; m.busy = 0; this.unstick(e); const n = Math.min(10, m.gold); m.gold -= n; e.carry = { k: 'g', n }; if (m.gold <= 0) { m.dead = 1; this.clearB(m); this.emit('ruin', { x: m.x, z: m.z, y: 0, t: 'mine', o: PASS, s: 3 }); } } return; }
    if (e.carry) { if (e.carry.k == 'g' || this.dropoff(e)) { const r = this.deliver(e, false); if (r < 0) return this.done(e); e.gs = 2; } return; }
    if (!m) { const n = this.near(this.blds, e, b => b.t == 'mine' && !b.dead && dst(b, e) < 14); if (n) this.setOrd(e, { k: 'gather', id: n.id }); else { const c = this.findTree(e.x, e.z, 20, e.id, e); if (c >= 0) this.setOrd(e, { k: 'lumber', c }); else this.done(e); } return; }
    if (this.go(e, m.x, m.z, m.s / 2 + .9)) { const bz = this.get(m.busy); if (!bz || !bz.hid) { m.busy = e.id; e.hid = m.id; e.wt = this.t + 1; this.emit('mine', { x: m.x, z: m.z, o: e.o }); } }
  }
  lumber(e, o) {
    const cap = 10 + (e.o < 4 ? this.pl[e.o].up.packs * 4 : 0);
    if (e.carry && (e.carry.k == 'g' || e.carry.n >= cap - .01 || e.gs == 2)) { e.gs = 2; const r = this.deliver(e, e.carry.k == 'l'); if (r < 0) return this.done(e); if (r) { e.gs = 0; e.path = null; } return; }
    if (!this.treeHp.has(o.c) || !o.ok && !this.canCut(o.c, e)) { const n = o.c >= 0, c = this.findTree(n ? o.c % N : e.x, n ? o.c / N | 0 : e.z, 14, this.treeHp.has(o.c) ? -1 : e.id, e); if (c < 0) { if (e.carry) e.gs = 2; else this.done(e); return; } o.c = c; e.path = null; }
    o.ok = 1; const x = o.c % N + .5, z = (o.c / N | 0) + .5; if (this.go(e, x, z, 1.25)) { if (dst(e, { x, z }) > 2.2) { o.c = -1; const c = this.findTree(e.x, e.z, 14, e.id + (this.tick & 15), e); if (c < 0) return this.done(e); o.c = c; return; } e.a = Math.atan2(x - e.x, z - e.z); e.still = 0; if (!(e.chop > this.t)) { if (e.chop) { const n = this.chopTree(o.c, e); e.carry = { k: 'l', n: Math.min(cap, (e.carry?.n || 0) + n) }; this.emit('chop', { x, z, o: e.o }); } e.chop = this.t + 1; e.atkT = this.t + .55; } }
  }
  creep(e) {
    const nt = this.night(), scan = (this.tick + e.id) % 10 == 0; let t = this.get(e.tg); e.slp = nt && !e.aggro ? 1 : 0;
    if (!e.aggro && scan) { this.around(e.x, e.z, nt ? 2.2 : 5.5, q => { if (q.o < 4 && !q.hid && this.canSee(NEUT, q) && !(U[q.t].worker && dst(q, e) > 4)) t = t || q; }); if (t) this.wake(e.camp, t); }
    if (e.aggro) { const far = Math.hypot(e.x - e.hx, e.z - e.hz); if (far > 13) { e.aggro = 0; e.tg = 0; e.ret = 1; } else { if (!t || scan && dst(t, e) > 5) { t = this.acquire(e, 9) || t; e.tg = t ? t.id : 0; } if (t) { if (!this.canHit(e, t)) e.tg = 0; else this.fight(e, t, true); return; } e.aggro = 0; e.ret = 1; } }
    if (e.ret) { if (this.go(e, e.hx, e.hz, .5) || e.stk > 60) e.ret = 0; e.hp = Math.min(e.mhp, e.hp + e.mhp * .04 * TICK); }
  }
  autocast(e, s) {
    if (e.mp < s.mana) return; let b = null, bs = 0; this.around(e.x, e.z, s.rng, q => { const f = q.o == e.o, U1 = U[q.t]; let v = 0; if (s.heal) { if (f) v = 1 - q.hp / q.mhp - .15; } else if (s.buff) { if (f && !q.bf.some(z => z.id == s.n) && !U1.worker) v = s.buff[0] == 'regen' ? 1 - q.hp / q.mhp - .2 : this.t - q.atkT < 2 ? 1 + U1.dmg / 50 : 0; } else if (this.foe(e.o, q.o) && !(q.o == NEUT && !q.aggro) && !q.bf.some(z => z.id == s.n)) v = 1 + (U1.dmg || 1) / 40; if (v > bs) { bs = v; b = q; } });
    if (!b) return; e.mp -= s.mana; e.scd = this.t + s.cd; e.atkT = this.t; if (s.heal) this.heal(b, s.heal); if (s.buff) this.buff(b, s.buff[0], s.buff[1], s.buff[2], s.n); if (s.slow) { this.buff(b, 'slow', s.slow, s.dur, s.n); this.buff(b, 'ar', -2, s.dur, s.n + '2'); } this.emit('spell', { x: b.x, z: b.z, sx: e.x, sz: e.z, c: s.c });
  }
  // ---------- main step ----------
  step() {
    this.tick++; this.t += TICK; this.pathBudget = 14; this.rebuildHash();
    for (const e of this.units) { e.px = e.x; e.pz = e.z; }
    for (let i = 0; i < this.units.length; i++) { const e = this.units[i]; if (!e.dead) this.think(e); }
    this.separate(); const s1 = this.tick % 20 == 0;
    for (const b of this.blds) {
      if (b.dead || b.o == PASS) continue; const d = B[b.t];
      if (b.bp < 1) { const wk = b.auto ? (d.f == 'elf' ? .87 : 1) : b.wk ? 1 + (b.wk - 1) * .6 : 0; b.wk = 0; if (wk) { const k = Math.min(1 - b.bp, TICK / d.t * wk); b.bp += k; b.hp = Math.min(b.mhp, b.hp + b.mhp * .9 * k); if (b.bp >= .9999) { b.bp = 1; this.emit('built', { o: b.o, t: b.t, x: b.x, z: b.z }); this.recount(); } } continue; }
      if (b.q.length) { const j = b.q[0], p = this.pl[b.o]; if (!j.paid) { if (!j.food || p.food + j.food <= p.cap || j.k == 'rev' && p.food + j.food <= FOODMAX) { j.paid = 1; p.food += j.food; } } if (j.paid) { j.left -= TICK; if (j.left <= 0) { b.q.shift(); this.finishJob(b, j); this.recount(); } } }
      if (d.dmg) { if (b.cd > 0) b.cd -= TICK; else { let t = this.get(b.tg); if (!t || this.edist(b, t) > d.rng + 1.5 || !this.canSee(b.o, t)) t = (this.tick + b.id) % 6 == 0 ? this.acquire(b, d.rng + 1) : null; b.tg = t ? t.id : 0; if (t) this.strike(b, t); } }
      if (s1) { if (d.f == 'undead' && b.bl < 1) { b.bl += .07; this.spreadBlight(b, (d.role == 'hall' ? 13 : 9) * Math.min(1, b.bl + .2), 90); } if (d.f == 'elf' && d.role == 'farm') this.around(b.x, b.z, 7, q => { if (q.o == b.o) { q.hp = Math.min(q.mhp, q.hp + (this.night() ? 5 : 2.5)); } }); }
    }
    // projectiles
    for (const p of this.pr) { const t = this.get(p.t); if (t) { p.tx = t.x; p.tz = t.z; } const ty = (t ? this.yOf(t) + (this.def(t).h || 1) * .5 : this.ht(p.tx, p.tz) + .4), dx = p.tx - p.x, dz = p.tz - p.z, L = Math.hypot(dx, dz), v = p.sp * TICK; if (L <= v + (t && t.k == 'b' ? .8 : .15)) { p.dead = 1; const s = this.id.get(p.s); if (t && p.d) { this.hurt(t, p.d, p.at, s, p.crit); if (p.slow && t.k == 'u') this.buff(t, 'slow', p.slow, 3, 'chill'); } if (p.spl && p.d) this.splash(p.tx, p.tz, p.spl, p.d * .5, p.at, s, p.o, p.slow, p.t); this.emit('hit', { x: p.tx, z: p.tz, y: ty - this.ht(p.tx, p.tz), p: p.k, o: p.o, miss: !p.d }); } else { p.x += dx / L * v; p.z += dz / L * v; const T = Math.hypot(p.tx - p.sx, p.tz - p.sz) || 1, q = clamp(1 - (L - v) / T, 0, 1); p.y = lerp(p.sy, ty, q) + Math.sin(q * Math.PI) * T * (p.k == 'rock' || p.sp < 12 ? .3 : .07); } }
    this.pr = this.pr.filter(p => !p.dead);
    // lingering spell zones
    for (const z of this.zn) { if (z.f) { const h = this.get(z.f); if (!h) { z.t = 0; continue; } z.x = h.x; z.z = h.z; } if (this.t >= z.n) { z.n += .5; const s = this.id.get(z.s); this.around(z.x, z.z, z.r, q => { if (this.foe(z.o, q.o)) { this.hurt(q, z.d * .5, 'spell', s); if (z.slow) this.buff(q, 'slow', z.slow, 1, z.id); } }); for (const b of this.blds) if (!b.dead && this.foe(z.o, b.o) && dst(b, z) < z.r + b.s / 2 - .4) this.hurt(b, z.d * .5 * z.bld, 'spell', s); this.emit('zone', { x: z.x, z: z.z, r: z.r, c: z.c, id: z.id }); } }
    this.zn = this.zn.filter(z => z.t > this.t);
    if (s1) this.second();
    if (this.tick % 5 == 0) this.fog();
    if (this.tick % 10 == 0) { const L = e => { if (e.dead) this.id.delete(e.id); return !e.dead; }; this.units = this.units.filter(L); this.blds = this.blds.filter(L); this.items = this.items.filter(L); }
  }
  second() {
    this.recount(); this.flares = this.flares.filter(f => f.t > this.t);
    for (const e of this.units) { if (e.dead) continue; const d = U[e.t]; e.bf = e.bf.filter(b => b.t > this.t); let r = e.hero ? 1 + e.lvl * .25 : .35; if (this.t - (e.hurtT ?? -99) > 12) r += e.mhp * .008; if (d.f == 'undead' && this.blight[this.ci(e.x, e.z)] > 100) r += 2; r += this.st(e, 'regen'); e.hp = Math.min(e.mhp, e.hp + r); if (e.mmp) e.mp = Math.min(e.mmp, e.mp + (e.hero ? .9 + e.lvl * .12 : .8) + this.st(e, 'mreg')); }
    for (const h of this.units) if (h.hero && !h.dead) U[h.t].abl.forEach((a, i) => { const q = A[a]; if (q.k == 'aura' && h.al[i]) this.around(h.x, h.z, 9, f => { if (f.o == h.o) this.buff(f, q.stat, q.amt[h.al[i] - 1], 2.2, 'aura_' + a); }); });
    for (const p of this.pl) if (p.ai && !p.out) aiThink(this, p);
  }
  fog(all) {
    const v = this.vis, m = this.me, nt = this.night() ? .62 : 1; v.fill(this.cfg.reveal ? 1 : 0); const see = (x, z, r, l) => { const R = Math.ceil(r), X = x | 0, Z = z | 0, r2 = r * r; for (let dz = -R; dz <= R; dz++) { const zz = Z + dz; if (zz < 0 || zz >= N) continue; for (let dx = -R; dx <= R; dx++) { const xx = X + dx; if (xx < 0 || xx >= N || dx * dx + dz * dz > r2) continue; const i = zz * N + xx; if (this.w.lvl[i] <= l || dx * dx + dz * dz < 6) { v[i] = 1; this.expl[i] = 1; } } } };
    for (const e of this.units) if (e.o == m && !e.dead) { const d = U[e.t]; see(e.x, e.z, d.vis * nt, d.fly ? 9 : this.w.lvl[this.ci(e.x, e.z)]); } for (const b of this.blds) if (b.o == m && !b.dead) see(b.x, b.z, (b.bp >= 1 ? B[b.t].vis : 4) * (nt < 1 ? .8 : 1), this.w.lvl[this.ci(b.x, b.z)]); for (const f of this.flares) if (f.o == m) see(f.x, f.z, f.r, 9);
    if (this.cfg.reveal) this.expl.fill(1);
    for (const b of this.blds) if (b.o != m && !b.dead && v[this.ci(b.x, b.z)]) b.seen = 1; this.fogVer++;
  }
  shown(e) { if (e.o == this.me || this.cfg.reveal) return true; if (e.k == 'b') return !!(e.seen || this.vis[this.ci(e.x, e.z)] || e.o == PASS && this.expl[this.ci(e.x, e.z)]); return !!this.vis[this.ci(e.x, e.z)] && this.canSee(this.me, e); }
  // ---------- save / load ----------
  save() {
    const gone = []; for (const i of this.w.trees) { const h = this.treeHp.get(i); if (h === undefined) gone.push(i); else if (h < 60) gone.push(-i, +h.toFixed(1)); } const slim = e => { const o = Object.assign({}, e); delete o.path; delete o.ds; delete o.dgx; o.x = +e.x.toFixed(3); o.z = +e.z.toFixed(3); return o; };
    return JSON.stringify({ v: 1, seed: this.w.seed, cfg: this.cfg, t: this.t, tick: this.tick, rs: this.rs, nid: this.nid, me: this.me, over: this.over, pl: this.pl, camps: this.camps, units: this.units.filter(e => !e.dead).map(slim), blds: this.blds.filter(e => !e.dead), items: this.items.filter(e => !e.dead), pr: this.pr, zn: this.zn, flares: this.flares, gone, blight: b64(this.blight), expl: b64(this.expl) });
  }
  static load(world, str) {
    const s = typeof str == 'string' ? JSON.parse(str) : str, g = new Game(world, Object.assign({}, s.cfg, { blank: 1 })); g.cfg = s.cfg; for (const k of ['t', 'tick', 'rs', 'nid', 'me', 'over', 'pl', 'camps', 'units', 'blds', 'items', 'pr', 'zn', 'flares']) g[k] = s[k];
    for (let i = 0; i < s.gone.length; i++) if (s.gone[i] < 0 || Object.is(s.gone[i], -0)) { g.treeHp.set(-s.gone[i], s.gone[++i]); } else { g.treeHp.delete(s.gone[i]); g.block[s.gone[i]] = 0; }
    unb64(s.blight, g.blight); unb64(s.expl, g.expl); for (const l of [g.units, g.blds, g.items]) for (const e of l) g.id.set(e.id, e); for (const b of g.blds) for (let z = b.cz; z < b.cz + b.s; z++) for (let x = b.cx; x < b.cx + b.s; x++) { g.block[z * N + x] = 3; g.occ[z * N + x] = b.id; } g.bver++; g.recount(); g.rebuildHash(); g.fog(); return g;
  }
}
