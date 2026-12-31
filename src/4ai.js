// ===================== COMPUTER PLAYER: runs once a second, uses the same orders a person has =====================
function aiSpot(G, p, t, near, r0 = 5) {
  const s = B[t].s, ang = G.rnd() * 6.28; let tries = 0;
  for (let r = r0; r < 17; r += 1) for (let k = 0; k < 14; k++) {
    if (tries++ > 170) return null; const a = ang + k * .449 + r, cx = Math.round(near.x + Math.cos(a) * r - s / 2), cz = Math.round(near.z + Math.sin(a) * r - s / 2);
    if (G.canPlace(t, cx, cz, p.i)) continue; let ok = 1;            // keep a walkable lane around every building
    for (let z = cz - 1; z <= cz + s && ok; z++) for (let x = cx - 1; x <= cx + s; x++) if (G.block[z * N + x] == 3) { ok = 0; break; }
    const m = G.near(G.blds, { x: cx + s / 2, z: cz + s / 2 }, b => b.t == 'mine'); if (ok && m && dst(m, near) < 14) { const vx = m.x - near.x, vz = m.z - near.z, L = Math.hypot(vx, vz), q = ((cx + s / 2 - near.x) * vx + (cz + s / 2 - near.z) * vz) / L, d = Math.abs((cx + s / 2 - near.x) * vz - (cz + s / 2 - near.z) * vx) / L; if (q > 0 && q < L + 2 && d < s / 2 + 1.6) ok = 0; }
    if (ok) return [cx, cz];
  }
  return null;
}
const power = (G, l) => l.reduce((s, e) => { const d = G.def(e); return s + (d.dmg ? Math.sqrt(e.hp * d.dmg / (d.cd || 1.5)) * (e.hero ? 1.5 : 1) * (d.role == 'siege' ? .6 : 1) : 0); }, 0) / 50;
function aiThink(G, p) {
  const o = p.i, m = p.mem, f = p.f, my = G.units.filter(e => e.o == o && !e.dead), bs = G.blds.filter(b => b.o == o && !b.dead), hall = bs.find(b => B[b.t].role == 'hall' && b.bp >= 1) || bs[0]; if (!hall) return;
  const hard = p.diff, count = r => bs.filter(b => B[b.t].role == r).length + my.filter(e => e.ord.k == 'build' && B[e.ord.t].role == r).length, done = r => bs.find(b => B[b.t].role == r && b.bp >= 1);
  const wk = my.filter(e => U[e.t].worker), army = my.filter(e => !U[e.t].worker && U[e.t].spd), heroes = my.filter(e => e.hero), tier = G.tier(o), halls = bs.filter(b => B[b.t].role == 'hall');
  // ---- workers ----
  const mines = G.blds.filter(b => b.t == 'mine' && !b.dead && b.gold > 0 && halls.some(h => h.bp >= 1 && dst(h, b) < 13)), load = new Map(mines.map(b => [b.id, 0]));
  for (const w of wk) if (w.ord.k == 'gather' && load.has(w.ord.id)) load.set(w.ord.id, load.get(w.ord.id) + 1);
  const wood = wk.filter(w => w.ord.k == 'lumber'); let short = mines.find(b => load.get(b.id) < 5);
  for (const w of wk) if (w.ord.k == 'idle' || w.ord.k == 'move') { if (short && load.get(short.id) < 5) { G.setOrd(w, { k: 'gather', id: short.id }); load.set(short.id, load.get(short.id) + 1); } else { const c = G.findTree(w.x, w.z, 24, w.id, w); if (c >= 0) G.setOrd(w, { k: 'lumber', c }); } }
  if (short && load.get(short.id) < 5 && wood.length > 3) G.setOrd(wood[0], { k: 'gather', id: short.id });
  if (!wood.length && p.l < 120) { const w = wk.find(w => w.ord.k == 'gather' && !w.hid && !w.carry); if (w && wk.length > 5) { const c = G.findTree(w.x, w.z, 24, w.id, w); if (c >= 0) G.setOrd(w, { k: 'lumber', c }); } }
  // unfinished buildings that lost their builder
  if (f == 'human' || f == 'orc') for (const b of bs) if (b.bp < 1 && !my.some(e => e.ord.k == 'repair' && e.ord.id == b.id)) { const w = G.near(wk, b, w => !w.hid); if (w) G.setOrd(w, { k: 'repair', id: b.id }); }
  // ---- what to build next ----
  let want = null; const pendFarm = bs.some(b => B[b.t].role == 'farm' && b.bp < 1) || my.some(e => e.ord.k == 'build' && B[e.ord.t].role == 'farm');
  if (!halls.length) want = 'hall';
  else if (p.cap - p.food < (p.food > 40 ? 9 : 5) && p.cap < FOODMAX && !pendFarm) want = 'farm';
  else if (!count('altar')) want = 'altar'; else if (!count('barracks')) want = 'barracks';
  else if (!count('smithy') && p.food > 18) want = 'smithy';
  else if (G.t > 170 && !count('tower') && hard > 0) want = 'tower';
  else if (tier >= 2 && !count('workshop')) want = 'workshop';
  else if (tier >= 3 && !count('roost')) want = 'roost';
  else if (tier >= 2 && count('barracks') < 2 && p.g > 500) want = 'barracks';
  else if (tier >= 2 && count('tower') < 1 + hard * 2 && p.g > 500 && p.l > 200) want = 'tower';
  let spot = null, base = hall;
  if (!want || p.g > 900) { const e = halls.length < (hall.bp >= 1 && mines.reduce((s, b) => s + b.gold, 0) < 2500 ? 3 : 2) + (G.t > 700 ? 1 : 0) && G.t > 200 && heroes.length && army.length > 5 ? G.near(G.blds, hall, b => b.t == 'mine' && !b.dead && b.gold > 1000 && !G.blds.some(h => !h.dead && h.o < 4 && B[h.t].role == 'hall' && dst(h, b) < 13) && !G.units.some(u2 => u2.o != o && !u2.dead && dst(u2, b) < 10)) : null; if (e && !my.some(q => q.ord.k == 'build' && B[q.ord.t].role == 'hall')) { let best = null, bd = 99; for (let x = -9; x <= 5; x++) for (let z = -9; z <= 5; z++) { const cx = Math.round(e.x) + x, cz = Math.round(e.z) + z; if (!G.canPlace(f + '_hall', cx, cz, o)) { const d = Math.hypot(cx + 2 - e.x, cz + 2 - e.z); if (d < bd) { bd = d; best = [cx, cz]; } } } if (best) { want = 'hall'; spot = best; } } }
  let save = 0, saveL = 0;
  if (want) { const t = f + '_' + want, d = B[t]; if (p.g >= d.g && p.l >= d.l) { if (!(m.bt > G.t)) { spot ||= aiSpot(G, p, t, base, want == 'tower' ? 7 : want == 'farm' ? 6 : 5.5); m.bt = G.t + 2; if (spot) { const w = G.near(wk, { x: spot[0], z: spot[1] }, w => !w.hid && w.ord.k != 'build' && w.ord.k != 'repair'); if (w) G.build(o, [w.id], t, spot[0], spot[1]); } } } else { save = d.g; saveL = d.l; } }
  // ---- tier, research, heroes ----
  if (hall.tier < 3 && done('altar') && army.length > 3 && G.t > (hall.tier == 1 ? 130 : 330) && !hall.q.length) { const r = G.queue(hall, 'tier'); if (r.startsWith('Not enough')) { save = Math.max(save, TIERCOST[hall.tier].g); saveL = Math.max(saveL, TIERCOST[hall.tier].l); } }
  const al = done('altar'); if (al && !al.q.length) { if (p.dead.length) { if (G.queue(al, 'rev', p.dead[0].t)) save = Math.max(save, 350); } else { const h = F[f].heroes[(o + (p.start || 0) + heroes.length) % 2]; if (heroes.length < Math.min(2, tier)) G.queue(al, 'h', h); } }
  const sm = done('smithy'); if (sm && !sm.q.length && p.g > save + 150) G.queue(sm, 'up', p.up.weapon <= p.up.armor ? 'weapon' : 'armor');
  for (const h of heroes) { while (h.sp > 0) { const ord = [3, 0, 2, 1]; let i = ord.find(i => { const q = h.sp, l = h.al[i], a = A[U[h.t].abl[i]]; return a.ult ? h.lvl >= 6 && !l : l < 3 && h.lvl >= l * 2 + 1; }); if (i === undefined) break; if (G.learn(h, i)) break; } }
  // ---- train ----
  const nw = wk.length + bs.reduce((s, b) => s + b.q.filter(j => j.k == 'u' && U[j.t].worker).length, 0), wantW = Math.min(20, 6 + mines.length * 5);
  if (nw < wantW) for (const h of halls) if (h.bp >= 1 && h.q.length < 1) { G.queue(h, 'u', f + '_worker'); break; }
  const cnt = r => army.filter(e => U[e.t].role == r).length, limit = hard == 0 ? 34 : 88;
  if (p.food < limit && p.g > save) for (const b of bs) { if (b.bp < 1 || b.q.length > (p.g > 600 ? 1 : 0)) continue; const r = B[b.t].role; let t = null; if (r == 'barracks') t = cnt('melee') <= cnt('ranged') ? 'melee' : 'ranged'; if (r == 'workshop') t = cnt('caster') < 3 ? 'caster' : cnt('siege') < 3 ? 'siege' : null; if (r == 'roost') t = 'elite'; if (t && p.g - U[f + '_' + t].g >= save * (want == 'farm' ? .4 : .7) && p.l - U[f + '_' + t].l >= Math.min(saveL, 200) * .5) G.queue(b, 'u', f + '_' + t); }
  // ---- army ----
  const c0 = G.w.sites.starts[p.start], rally = { x: hall.x + (64 - hall.x) * .16, z: hall.z + (64 - hall.z) * .16 }; m.st ||= 'home'; const pw = power(G, army), ids = army.map(e => e.id), c = army.length ? { x: army.reduce((s, e) => s + e.x, 0) / army.length, z: army.reduce((s, e) => s + e.z, 0) / army.length } : rally;
  for (const h of heroes) aiHero(G, h, hard);
  if (!army.length) { m.st = 'home'; return; }
  const near = []; G.around(c.x, c.z, 13, q => { if (G.foe(o, q.o) && (q.o < 4 || q.aggro)) near.push(q); }); const ep = power(G, near) + G.blds.filter(b => b.o < 4 && b.o != o && !b.dead && B[b.t].dmg && b.bp >= 1 && dst(b, c) < 12).length * 1.2;
  const hit = p.lastHit, underAttack = hit && G.t - hit.t < 6 && bs.some(b => Math.hypot(b.x - hit.x, b.z - hit.z) < 18);
  const go = (x, z, k = 'amove') => { if (m.gx !== undefined && Math.hypot(m.gx - x, m.gz - z) < 2 && G.t - m.gt < 9 && m.gk == k) return; m.gx = x; m.gz = z; m.gt = G.t; m.gk = k; G.order(o, ids, { k, x, z }); };
  if (underAttack && m.st != 'defend') { if (m.st != 'attack' || dst(c, hall) < 45) { m.st = 'defend'; m.gt = -99; } }
  if (m.st == 'defend') { if (!hit || G.t - hit.t > 9) { m.st = 'home'; } else { go(hit.x, hit.z); return; } }
  if (m.st == 'flee') { go(rally.x, rally.z, 'move'); if (dst(c, rally) < 9 || G.t - m.ft > 30) { m.st = 'home'; m.wait = G.t + 22; } return; }
  if ((m.st == 'attack' || m.st == 'creep') && ep > pw * (m.st == 'attack' ? 1.6 : 1.5) && dst(c, hall) > 20) { m.st = 'flee'; m.ft = G.t; m.gt = -99; return; }
  if (m.st == 'home') {
    const loose = army.filter(e => dst(e, rally) > 8 && e.ord.k == 'idle'); if (loose.length) G.order(o, loose.map(e => e.id), { k: 'amove', x: rally.x, z: rally.z });
    if (m.wait > G.t) return; const need = [15, 11, 8.5][hard] + Math.min(16, G.t / 60);
    if (pw > need || p.food >= 70) { const foes = G.pl.filter(q => !q.out && q.i != o), T = foes.map(q => G.near(G.blds, c, b => b.o == q.i && !b.dead)).filter(Boolean), t = G.near(T, c); if (t) { m.st = 'attack'; m.foe = t.o; m.at = G.t; m.gt = -99; } }
    else if (heroes.length) { let b = null, bd = 1e9; G.camps.forEach((k, i) => { if (k.done || k.lv * k.lv * 1.7 + 1.5 > pw) return; const d = dst(k, hall) + dst(k, c) * .5; if (d < bd && d < 95) { bd = d; b = i; } }); if (b != null) { m.st = 'creep'; m.camp = b; m.ct = G.t; m.gt = -99; } }
    return;
  }
  if (m.st == 'creep') { const k = G.camps[m.camp]; if (!k || k.done || G.t - m.ct > 90) { const it = G.near(G.items, c, i => !i.dead && dst(i, c) < 12), h = heroes.find(h => h.inv.indexOf(null) >= 0); if (it && h && !(m.pk > G.t)) { G.setOrd(h, { k: 'pick', id: it.id }); m.pk = G.t + 6; return; } if (it && h && h.ord.k == 'pick') return; m.st = 'home'; m.wait = G.t + (army.some(e => e.hp < e.mhp * .45) ? 14 : 3); return; } const wt = army.filter(e => dst(e, c) > 11).length > army.length * .35 && dst(c, k) > 14; wt ? go(c.x, c.z) : go(k.x, k.z); return; }
  if (m.st == 'attack') {
    const q = G.pl[m.foe]; if (!q || q.out || G.t - m.at > 260) { m.st = 'home'; return; } const t = G.near(G.blds, c, b => b.o == m.foe && !b.dead && (!near.length || true)); if (!t) { m.st = 'home'; return; }
    const spread = army.filter(e => dst(e, c) > 12).length > army.length * .3; if (spread && dst(c, t) > 26) go(c.x, c.z); else go(t.x, t.z); if (pw < 3) { m.st = 'flee'; m.ft = G.t; m.gt = -99; }
  }
}
// hero spell choices: hit clusters, heal hurt friends, summon when a fight is on
function aiHero(G, h, hard) {
  if (h.ord.k == 'cast' || G.t < h.stun) return; const foes = [], fr = []; G.around(h.x, h.z, 10, q => { if (G.foe(h.o, q.o) && (q.o < 4 || q.aggro) && G.canSee(h.o, q)) foes.push(q); else if (q.o == h.o && !U[q.t].worker) fr.push(q); }); const hp = h.hp / h.mhp;
  h.inv.forEach((it, i) => { if (!it) return; const d = IT[it.t]; if (d.use == 'hp' && hp < .4 || d.use == 'mp' && h.mp < 60 || d.use == 'xp') G.useItem(h, i); if (d.use == 'drum' && foes.length > 3) G.useItem(h, i); if (d.use == 'cast' && foes.length > 2) G.useItem(h, i, foes[0].x, foes[0].z); });
  if (hp < .22 && foes.length && G.pl[h.o].mem.st != 'defend') { const b = G.near(G.blds, h, b => b.o == h.o && B[b.t].role == 'hall'); if (b) { G.setOrd(h, { k: 'move', x: b.x, z: b.z + 3 }); return; } }
  if (!foes.length && !fr.some(q => q.hp < q.mhp * .5)) return; if (hard == 0 && G.rnd() < .6) return;
  for (const i of [3, 0, 1, 2]) {
    if (G.canCast(h, i)) continue; const a = A[U[h.t].abl[i]]; const strong = foes.reduce((b, q) => !b || q.hp > b.hp || q.hero && !b.hero ? q : b, null);
    let best = null, bn = 0; for (const q of foes) { let n = 0; for (const z of foes) if (dst(q, z) < (a.r || 2)) n++; if (n > bn) { bn = n; best = q; } } const hurt = fr.filter(q => q.hp < q.mhp * .65 && dst(q, h) < (a.r || 5)).length;
    const nr = foes.filter(q => dst(q, h) < (a.r || 3) * .9).length, big = foes.length >= 4 || foes.some(q => q.hero || U[q.t].lvl > 5);
    if ((a.k == 'bolt' || a.k == 'chain') && strong && foes.length) { if (strong.hp > 120) return G.setOrd(h, { k: 'cast', i, id: strong.id }); }
    if (a.k == 'heal' && hurt >= (a.ult ? 4 : 2)) return G.cast(h, i); if (a.k == 'nova' && nr >= (a.ult ? 4 : 2)) return G.cast(h, i); if (a.k == 'summon' && foes.length && (!a.ult || big)) return G.cast(h, i);
    if (a.k == 'zone' && a.follow && nr >= 3 && big) return G.cast(h, i); if ((a.k == 'burst' || a.k == 'zone' && !a.follow || a.k == 'dash') && bn >= (a.ult ? 4 : 2)) return G.setOrd(h, { k: 'cast', i, x: best.x, z: best.z });
    if (a.k == 'buff' && foes.length > 1) { const t = fr.filter(q => !q.bf.some(b => b.id == a.id)).sort((x, y) => y.hp - x.hp)[0]; if (t) return G.cast(h, i, t.x, t.z, t.id); }
  }
}
