// ===================== WORLD GENERATION (runs inside a Web Worker) =====================
function genWorld(seed) {
  const N = 128, C = N + 1, HL = 2.1;
  let s = seed >>> 0 || 1;
  const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const P = new Uint8Array(512); for (let i = 0; i < 256; i++) P[i] = i;
  for (let i = 255; i > 0; i--) { const j = rnd() * (i + 1) | 0; [P[i], P[j]] = [P[j], P[i]]; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const hsh = (x, y) => P[P[x & 255] + (y & 255)] / 255, sm = t => t * t * (3 - 2 * t), lp = (a, b, t) => a + (b - a) * t;
  const vn = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = sm(x - X), v = sm(y - Y); return lp(lp(hsh(X, Y), hsh(X + 1, Y), u), lp(hsh(X, Y + 1), hsh(X + 1, Y + 1), u), v); };
  const fbm = (x, y) => (vn(x, y) * .55 + vn(x * 2.1 + 9, y * 2.1 + 4) * .3 + vn(x * 4.3 + 2, y * 4.3 + 7) * .15);
  // four-fold rotational symmetry: every start position plays the same
  const rot = (x, z, k) => { for (let i = 0; i < k; i++) [x, z] = [N - z, x]; return [x, z]; };
  const symN = (x, z, f, o) => { let t = 0; for (let k = 0; k < 4; k++) { const [a, b] = rot(x, z, k); t += fbm(a * f + o, b * f + o * 1.7); } return t / 4; };
  const dist = (x, z, a, b) => Math.hypot(x - a, z - b);
  const jig = () => (rnd() - .5) * 3;
  // key sites for the first quadrant; the others are rotations
  const start = [21, 21], main = [13, 26.5], nat = [54 + jig() | 0, 13], third = [44, 44], shop = [32 + jig() | 0, 60], lake = [66, 33];
  const ramp1 = [[33, 23], [42, 25]], ramp2 = [[52, 52], [57.5, 57.5]];
  const lev = new Float32Array(C * C), h = new Float32Array(C * C), rampM = new Uint8Array(C * C);
  for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) {
    const n = (symN(x, z, .09, 3) - .5) * 14, n2 = symN(x, z, .05, 40);
    let l = 1;
    for (let k = 0; k < 4; k++) {
      const [a, b] = rot(x, z, k);
      if (Math.max(Math.abs(a - 19), Math.abs(b - 19)) + n * .35 < 15.5 && dist(a, b, 17, 17) + n * .4 < 20.5) l = 2;
      const dl = dist(a, b, lake[0], lake[1]) + n * .6;
      if (dl < 4.2) l = -1; else if (dl < 7.5) l = 0;
    }
    const dc = dist(x, z, 64, 64);
    if (dc + n * .4 < 11.5) l = 2; else if (dc + n * .7 > 19 && dc + n * .7 < 23.5 && l == 1) l = 0;
    if (l == 1 && n2 > .585 && dc > 26) l = 2;
    const e = Math.min(x, z, N - x, N - z);
    if (e < 3.2 + n * .12) l = 3;
    lev[z * C + x] = l;
  }
  // flatten work sites
  const flat = (cx, cz, r, l) => { for (let k = 0; k < 4; k++) for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) { const [a, b] = rot(x, z, k); if (dist(a, b, cx, cz) < r) lev[z * C + x] = l; } };
  flat(nat[0], nat[1] + 3, 8.5, 1); flat(third[0], third[1], 6.5, 1); flat(shop[0], shop[1], 5.5, 1); flat(start[0], start[1], 11, 2); flat(main[0], main[1], 4.5, 2); flat(64, 64, 8, 2); flat(64, 15, 5, 1); flat(15, 64, 5, 1);
  // drop one-corner spikes and pits
  for (let p = 0; p < 2; p++) for (let z = 1; z < N; z++) for (let x = 1; x < N; x++) { const i = z * C + x, q = [lev[i - 1], lev[i + 1], lev[i - C], lev[i + C]], n = q.filter(v => v == lev[i]).length; if (n < 2) { const o = q.find(v => v != lev[i]); if (q.filter(v => v == o).length >= 2) lev[i] = o; } }
  for (let i = 0; i < C * C; i++) h[i] = lev[i] < 0 ? -1.7 : lev[i] * HL;
  // ramps
  const carve = (A, Bp, w, ha, hb) => {
    const dx = Bp[0] - A[0], dz = Bp[1] - A[1], L = Math.hypot(dx, dz);
    for (let k = 0; k < 4; k++) for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) {
      const [a, b] = rot(x, z, k), t = ((a - A[0]) * dx + (b - A[1]) * dz) / L, d = Math.abs((a - A[0]) * dz - (b - A[1]) * dx) / L;
      if (d <= w && t > -2.5 && t < L + 2.5) { const q = Math.max(0, Math.min(1, t / L)); h[z * C + x] = lp(ha, hb, q); rampM[z * C + x] = 1; }
    }
  };
  carve(ramp1[0], ramp1[1], 3, 2 * HL, HL); carve([55, 35], [60, 41], 2.2, HL, .2); carve([47, 47], [51, 51], 2.6, HL, HL); carve(ramp2[0], ramp2[1], 3, HL, 2 * HL);
  // surface wobble, kept off ramps
  for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) { const i = z * C + x; if (!rampM[i]) h[i] += (symN(x, z, .33, 80) - .5) * (h[i] < .1 ? .3 : 1.1) + (hsh(x * 7, z * 13) - .5) * .13; }
  // per-cell data
  const walk = new Uint8Array(N * N), mat = new Uint8Array(N * N), lvl = new Int8Array(N * N);
  const H = (x, z) => h[z * C + x];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const a = H(x, z), b = H(x + 1, z), c = H(x, z + 1), d = H(x + 1, z + 1), mx = Math.max(a, b, c, d), mn = Math.min(a, b, c, d), i = z * N + x, av = (a + b + c + d) / 4;
    const e = Math.min(x, z, N - 1 - x, N - 1 - z), cliff = mx - mn > 1.05;
    walk[i] = !cliff && av > -.75 && e > 2 ? 1 : 0;
    lvl[i] = Math.round(av / HL);
    const n = symN(x + .5, z + .5, .11, 20);
    // 0 snow 1 tundra 2 dirt 3 rock 4 ice/riverbed 5 deep bed 6 ramp
    mat[i] = cliff ? 3 : av < -.75 ? 5 : av < .55 ? 4 : rampM[z * C + x] ? 6 : n > .53 ? 1 : n < .455 ? 2 : 0;
  }
  // sites
  const sites = { starts: [], mines: [], shops: [], camps: [], inn: [64, 64] };
  for (let k = 0; k < 4; k++) {
    const R = p => rot(p[0], p[1], k);
    sites.starts.push(R(start));
    sites.mines.push([...R(main), 9000, 'main'], [...R([nat[0], nat[1] - 1]), 8000, 'nat'], [...R(third), 7000, 'third']);
    sites.shops.push(R(shop));
    sites.camps.push([...R([nat[0] + 1, nat[1] + 4]), 1], [...R([third[0] + 2, third[1] - 4]), 2], [...R([shop[0] + 4, shop[1] + 1]), 2], [...R([39, 33]), 1]);
  }
  sites.camps.push([59.5, 64, 3], [69, 64, 3]);
  // two elder dens north and south, two yeti dens west and east
  sites.camps.push([64, 15, 4], [64, 113, 4], [15, 64, 3], [113, 64, 3]);
  const clear = new Uint8Array(N * N);
  const keep = (cx, cz, r) => { for (let z = Math.max(0, cz - r | 0); z < Math.min(N, cz + r + 1); z++) for (let x = Math.max(0, cx - r | 0); x < Math.min(N, cx + r + 1); x++) if (dist(x + .5, z + .5, cx, cz) < r) clear[z * N + x] = 1; };
  sites.starts.forEach(p => keep(p[0], p[1], 10.5)); sites.mines.forEach(p => keep(p[0], p[1], p[3] == 'nat' ? 7.5 : 5)); sites.shops.forEach(p => keep(p[0], p[1], 4));
  sites.camps.forEach(p => keep(p[0], p[1], 3.5)); keep(64, 64, 7);
  // forests
  const trees = [], tm = new Uint8Array(N * N);
  for (let z = 0; z < N / 2; z++) for (let x = 0; x < N / 2; x++) {
    const i = z * N + x; if (clear[i] || rampM[z * C + x] || mat[i] >= 3 && mat[i] != 3) continue;
    const e = Math.min(x, z), n = symN(x + .5, z + .5, .13, 60), ds = dist(x, z, start[0], start[1]);
    const dens = e < 3 ? .75 : (ds < 17 && ds > 10 ? .62 : 0) + (n > .54 ? .85 : n > .515 ? .35 : 0);
    if (mat[i] == 3 && e > 4) continue;
    if (rnd() < dens) for (let k = 0; k < 4; k++) { const [a, b] = rot(x + .5, z + .5, k), j = (b | 0) * N + (a | 0); if (!clear[j] && !tm[j]) { tm[j] = 1; } }
  }
  // make sure everything can be reached: cheapest route from start 0, felling trees on the way
  const cost = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), st = sites.starts[0], q = [[0, (st[1] | 0) * N + (st[0] | 0)]]; cost[q[0][1]] = 0;
  while (q.length) {
    let bi = 0; if (q.length > 1) { bi = 0; } const [d, i] = q[bi]; const last = q.pop(); if (q.length) { q[0] = last; let p = 0; for (; ;) { let l = p * 2 + 1; if (l >= q.length) break; if (l + 1 < q.length && q[l + 1][0] < q[l][0]) l++; if (q[l][0] >= q[p][0]) break; [q[l], q[p]] = [q[p], q[l]]; p = l; } }
    if (d > cost[i]) continue; const x = i % N, z = i / N | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Z = z + dz, j = Z * N + X; if (X < 0 || Z < 0 || X >= N || Z >= N || !walk[j]) continue; const c = d + (tm[j] ? 12 : 1); if (c < cost[j]) { cost[j] = c; from[j] = i; q.push([c, j]); let p = q.length - 1; while (p) { const u = p - 1 >> 1; if (q[u][0] <= q[p][0]) break; [q[u], q[p]] = [q[p], q[u]]; p = u; } } }
  }
  const unreached = [], goals = [...sites.starts, ...sites.mines.map(m => [m[0], m[1]]), ...sites.shops, [64, 67]]; let reach = 0;
  for (const g of goals) { let i = (g[1] | 0) * N + (g[0] | 0); if (cost[i] < 1e9) reach++; else unreached.push(g); while (i >= 0) { const x = i % N, z = i / N | 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const j = (z + b) * N + x + a; if (j >= 0 && j < N * N) tm[j] = 0; } i = from[i]; } }
  if (reach < goals.length) return genWorld(seed + 1);          // rare bad roll: take the next seed
  for (let i = 0; i < N * N; i++) if (tm[i]) trees.push(i);
  // rocks, grass tufts, bones: pure decoration
  const deco = [];
  for (let i = 0; i < 900; i++) { const x = 3 + rnd() * (N - 6), z = 3 + rnd() * (N - 6), j = (z | 0) * N + (x | 0); if (walk[j] && !tm[j] && mat[j] != 4) deco.push(+x.toFixed(2), +z.toFixed(2), rnd() * 4 | 0); }
  // terrain mesh: flat triangles, 16x16-cell chunks. x y z nx ny nz mat shade
  const verts = new Float32Array(N * N * 6 * 8); let o = 0;
  const chunks = [];
  for (let cz = 0; cz < 8; cz++) for (let cx = 0; cx < 8; cx++) {
    const f0 = o / 8; let lo = 99, hi = -99;
    for (let z = cz * 16; z < cz * 16 + 16; z++) for (let x = cx * 16; x < cx * 16 + 16; x++) {
      const p = [[x, H(x, z), z], [x + 1, H(x + 1, z), z], [x, H(x, z + 1), z + 1], [x + 1, H(x + 1, z + 1), z + 1]], m = mat[z * N + x];
      const alt = Math.abs(p[0][1] - p[3][1]) > Math.abs(p[1][1] - p[2][1]);
      for (const t of alt ? [[0, 2, 1], [1, 2, 3]] : [[0, 2, 3], [0, 3, 1]]) {
        const [a, b, c] = t.map(q => p[q]), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
        const mm = ny < .62 ? 3 : m == 3 ? 0 : m, sh = hsh(x * 3 + t[1], z * 5 + t[2]);
        for (const v of [a, b, c]) { verts[o++] = v[0]; verts[o++] = v[1]; verts[o++] = v[2]; verts[o++] = nx; verts[o++] = ny; verts[o++] = nz; verts[o++] = mm; verts[o++] = sh; lo = Math.min(lo, v[1]); hi = Math.max(hi, v[1]); }
      }
    }
    chunks.push([cx * 16, cz * 16, lo, hi, f0, o / 8 - f0]);
  }
  return { seed, h, walk, mat, lvl, trees, deco, sites, verts, chunks, reach, goals: goals.length, unreached };
}
