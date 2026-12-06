(function (root) {
  const SIZES = [4, 6, 8, 9];
  const STEP = { 4: 1, 6: 2, 8: 3, 9: 4 };
  const LEVELS = [1, 2, 3, 4, 5];
  const LEVEL_LABELS = { 1: '아주 쉬움', 2: '쉬움', 3: '보통', 4: '어려움', 5: '아주 어려움' };
  const BOX_DIMS = { 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3] };
  const TIER_NAMES = { 1: '기본', 2: '묶음 겹침', 3: '45 규칙', 4: '고급' };

  // 기법과 층. 풀이기는 매번 낮은 층, 앞쪽 기법부터 쓴다.
  const TECHNIQUES = [
    ['nakedSingle', 1], ['hiddenSingle', 1], ['cage', 1],
    ['lockedCandidates', 2], ['nakedPair', 2], ['cageLocked', 2],
    ['innie', 3],
    ['hiddenPair', 4], ['nakedTriple', 4], ['band', 4],
  ];
  const WEIGHT = { nakedSingle: 0, hiddenSingle: 2, cage: 1, lockedCandidates: 5, nakedPair: 5, cageLocked: 5, innie: 8, hiddenPair: 12, nakedTriple: 12, band: 12 };

  // 단계별 생성 조건
  // sizes: 케이지 크기 → 비율, forced: 합이 하나로 정해지는 두 칸 짝을 먼저 고름, givens: 주어진 숫자 목표 비율, tier: 허용 층
  const LEVEL_SPEC = {
    1: { sizes: { 1: 0.2, 2: 0.8 }, forced: true, givens: 0.45, tier: 1 },
    2: { sizes: { 1: 0.04, 2: 0.48, 3: 0.48 }, givens: 0.25, tier: 1 },
    3: { sizes: { 2: 0.35, 3: 0.4, 4: 0.25 }, givens: 0.1, tier: 2 },
    4: { sizes: { 2: 0.25, 3: 0.35, 4: 0.25, 5: 0.15 }, givens: 0, tier: 2 },
    5: { sizes: { 2: 0.15, 3: 0.3, 4: 0.25, 5: 0.2, 6: 0.1 }, givens: 0, tier: 4 },
  };
  // 크기마다 단계 1~5에서 받아들이는 주어진 숫자 상한(개수)과 꼭 필요한 층(그 아래 층으로는 안 풀려야 함).
  // 작은 판은 45 규칙이 필요한 판이 거의 안 나와서 필요한 층을 낮추고 주어진 숫자와 케이지 크기로 단계를 가른다.
  const CAP = { 4: [8, 5, 3, 0, 1], 6: [18, 10, 5, 4, 2], 8: [32, 18, 8, 6, 3], 9: [40, 23, 10, 7, 3] };
  const NEED = { 4: [1, 1, 1, 1, 2], 6: [1, 1, 1, 1, 2], 8: [1, 1, 1, 2, 3], 9: [1, 1, 1, 2, 3] };

  const geoCache = {};
  function geometry(n) {
    if (geoCache[n]) return geoCache[n];
    const [br, bc] = BOX_DIMS[n];
    const N = n * n;
    const row = new Int8Array(N), col = new Int8Array(N), box = new Int8Array(N);
    for (let i = 0; i < N; i++) {
      row[i] = (i / n) | 0; col[i] = i % n;
      box[i] = Math.floor(row[i] / br) * (n / bc) + Math.floor(col[i] / bc);
    }
    const rows = [], cols = [], boxes = [];
    for (let k = 0; k < n; k++) { rows.push([]); cols.push([]); boxes.push([]); }
    for (let i = 0; i < N; i++) { rows[row[i]].push(i); cols[col[i]].push(i); boxes[box[i]].push(i); }
    const units = [...rows, ...cols, ...boxes];
    const peers = [];
    for (let i = 0; i < N; i++) peers.push([...new Set([...rows[row[i]], ...cols[col[i]], ...boxes[box[i]]])].filter(j => j !== i));
    // 이웃한 2~3줄 묶음(45 규칙을 여러 줄에 쓸 때)
    const bands = [];
    for (const lines of [rows, cols]) for (let w = 2; w <= 3; w++) for (let s = 0; s + w <= n; s++) bands.push([].concat(...lines.slice(s, s + w)));
    const neighbors = [];
    for (let i = 0; i < N; i++) {
      const r = row[i], c = col[i], out = [];
      if (r > 0) out.push(i - n);
      if (r < n - 1) out.push(i + n);
      if (c > 0) out.push(i - 1);
      if (c < n - 1) out.push(i + 1);
      neighbors.push(out);
    }
    return (geoCache[n] = { n, N, ALL: (1 << n) - 1, TOTAL: n * (n + 1) / 2, row, col, box, rows, cols, boxes, units, peers, bands, neighbors });
  }

  const bitCount = m => { let k = 0; for (; m; m &= m - 1) k++; return k; };
  const digitOf = m => 32 - Math.clz32(m);
  const lowDigit = m => digitOf(m & -m);

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------- 판 표현 ----------
  // board: { size, cageOf: 칸 → 케이지 번호, cages: [{ sum, cells(오름차순) }], givens: 칸 값(0 빈칸) }
  // 저장 모양: { size, cages: 칸마다 케이지 번호 36진수 두 글자, sums: '10,3,...', puzzle: 주어진 숫자, solution }
  function buildCages(size, cageOf, sums) {
    const cages = sums.map(sum => ({ sum, cells: [] }));
    cageOf.forEach((c, i) => cages[c].cells.push(i));
    return cages;
  }

  function encodeCages(cageOf) { return Array.from(cageOf, c => c.toString(36).padStart(2, '0')).join(''); }

  function decode(data) {
    if (!data || !SIZES.includes(data.size)) return null;
    const n = data.size, N = n * n;
    if (typeof data.cages !== 'string' || data.cages.length !== 2 * N || typeof data.sums !== 'string') return null;
    const cageOf = [];
    for (let i = 0; i < N; i++) {
      const c = parseInt(data.cages.slice(2 * i, 2 * i + 2), 36);
      if (!Number.isInteger(c) || c < 0) return null;
      cageOf.push(c);
    }
    const sums = data.sums.split(',').map(Number);
    if (sums.some(s => !Number.isInteger(s) || s < 1) || cageOf.some(c => c >= sums.length)) return null;
    const cages = buildCages(n, cageOf, sums);
    if (cages.some(c => c.cells.length === 0 || c.cells.length > n)) return null;
    const digits = s => typeof s === 'string' && s.length === N && [...s].every(ch => ch >= '0' && ch <= String(n));
    if (!digits(data.puzzle)) return null;
    return { size: n, cageOf, cages, givens: Array.from(data.puzzle, Number), solution: digits(data.solution) ? Array.from(data.solution, Number) : null };
  }

  function encode(board, solution) {
    return {
      size: board.size, cages: encodeCages(board.cageOf), sums: board.cages.map(c => c.sum).join(','),
      puzzle: board.givens.join(''), solution: solution.join(''),
    };
  }

  // ---------- 규칙 확인(화면 표시, 완료 판정) ----------
  // values: 칸 값 배열(0 빈칸). dup: 같은 줄·묶음·케이지에 겹치는 칸, badCage: 합이 이미 넘었거나 다 찼는데 다른 케이지
  function check(board, values) {
    const G = geometry(board.size);
    const dup = new Array(G.N).fill(false);
    const groups = [...G.units, ...board.cages.map(c => c.cells)];
    for (const u of groups) {
      const seen = {};
      for (const i of u) if (values[i]) (seen[values[i]] = seen[values[i]] || []).push(i);
      for (const list of Object.values(seen)) if (list.length > 1) for (const i of list) dup[i] = true;
    }
    const badCage = board.cages.map(c => {
      let s = 0, full = true;
      for (const i of c.cells) { s += values[i]; if (!values[i]) full = false; }
      return s > c.sum || (full && s !== c.sum);
    });
    const filled = values.every(v => v > 0);
    return { dup, badCage, solved: filled && !dup.some(Boolean) && !badCage.some(Boolean) };
  }

  // 합 sum을 k칸(서로 다른 1..n)으로 만드는 조합들, 각 조합은 비트마스크
  const comboCache = {};
  function combos(sum, k, n) {
    const key = sum + ':' + k + ':' + n;
    if (comboCache[key]) return comboCache[key];
    const out = [];
    const rec = (from, left, rest, m) => {
      if (left === 0) { if (rest === 0) out.push(m); return; }
      for (let d = from; d <= n && d <= rest; d++) rec(d + 1, left - 1, rest - d, m | (1 << (d - 1)));
    };
    rec(1, k, sum, 0);
    return (comboCache[key] = out);
  }
  const maskDigits = m => { const out = []; for (let d = 1; m; d++, m >>= 1) if (m & 1) out.push(d); return out; };

  // ---------- 사람처럼 풀기 ----------
  // 칸 묶음 하나에 대해 합과 후보(같은 줄·묶음·케이지인 칸끼리 서로 다름)로 가능한 배치를 모두 따진다.
  // 돌려줌: poss(자리마다 가능한 숫자), req(모든 배치에 들어가는 숫자, 서로 다른 칸만일 때 뜻이 있음), 가능한 배치가 없으면 null
  function scanGroup(cells, sum, conf, cand) {
    const k = cells.length;
    const poss = new Int32Array(k), pick = new Int32Array(k);
    const minRest = new Int32Array(k + 1), maxRest = new Int32Array(k + 1);
    for (let p = k - 1; p >= 0; p--) {
      const m = cand[cells[p]];
      if (!m) return null;
      minRest[p] = minRest[p + 1] + lowDigit(m);
      maxRest[p] = maxRest[p + 1] + digitOf(m);
    }
    if (sum < minRest[0] || sum > maxRest[0]) return null;
    let req = -1, any = false;
    const rec = (p, rest) => {
      if (p === k) {
        let m = 0;
        for (let q = 0; q < k; q++) { const b = 1 << (pick[q] - 1); poss[q] |= b; m |= b; }
        req &= m; any = true;
        return;
      }
      let mask = cand[cells[p]];
      for (const q of conf[p]) mask &= ~(1 << (pick[q] - 1));
      for (; mask; mask &= mask - 1) {
        const v = lowDigit(mask), r = rest - v;
        if (r < minRest[p + 1]) break;
        if (r > maxRest[p + 1]) continue;
        pick[p] = v;
        rec(p + 1, r);
      }
    };
    rec(0, sum);
    return any ? { poss, req } : null;
  }

  // conf[p]: p보다 앞 자리 중 p와 같은 숫자를 못 쓰는 자리
  function conflicts(cells, isPeer) {
    return cells.map((a, p) => cells.slice(0, p).map((b, q) => (isPeer(a, b) ? q : -1)).filter(q => q >= 0));
  }

  // 케이지 모양으로 정해지는 묶음들: 진짜 케이지, 한 줄·묶음의 innie/outie, 여러 줄 묶음의 innie/outie
  function groupsFor(board) {
    const G = geometry(board.size);
    const { cageOf, cages } = board;
    const isPeer = (a, b) => cageOf[a] === cageOf[b] || G.row[a] === G.row[b] || G.col[a] === G.col[b] || G.box[a] === G.box[b];
    const real = cages.map(c => ({ cells: c.cells, sum: c.sum, conf: conflicts(c.cells, () => true), distinct: true }));
    const seen = new Set(cages.map(c => c.cells.join(',')));
    const virtual = (cells, sum) => {
      const key = cells.join(',');
      if (!cells.length || cells.length > 5 || seen.has(key)) return null;
      seen.add(key);
      const conf = conflicts(cells, isPeer);
      return { cells, sum, conf, distinct: conf.every((c, p) => c.length === p) };
    };
    const rule45 = (unit, total) => {
      const inUnit = new Set(unit), touched = new Set(unit.map(i => cageOf[i]));
      let inside = 0, around = 0;
      const outies = [], innies = [];
      for (const c of touched) {
        around += cages[c].sum;
        if (cages[c].cells.every(i => inUnit.has(i))) inside += cages[c].sum;
        else for (const i of cages[c].cells) if (inUnit.has(i)) innies.push(i); else outies.push(i);
      }
      return [virtual(innies.sort((a, b) => a - b), total - inside), virtual(outies.sort((a, b) => a - b), around - total)].filter(Boolean);
    };
    const innie = [].concat(...G.units.map(u => rule45(u, G.TOTAL)));
    const band = [].concat(...G.bands.map(u => rule45(u, G.TOTAL * u.length / G.n)));
    const peers = [];
    for (let i = 0; i < G.N; i++) peers.push([...new Set([...G.peers[i], ...cages[cageOf[i]].cells])].filter(j => j !== i));
    return { real, innie, band, peers };
  }

  // 사람이 쓰는 기법으로 풀기. 매 단계 가능한 가장 쉬운 기법을 쓴다. maxTier 위 기법은 쓰지 않는다. 못 풀면 null.
  function solveLogically(board, givens, maxTier = 4, groups = groupsFor(board)) {
    const G = geometry(board.size);
    const { N, n, units, row, col, box, rows, cols, boxes } = G;
    const { peers } = groups;
    const val = new Int8Array(N), cand = new Int32Array(N);
    const steps = {};
    for (const [name] of TECHNIQUES) steps[name] = 0;
    cand.fill(G.ALL);
    let left = N, broken = false;
    const set = (i, v) => {
      const m = 1 << (v - 1);
      val[i] = v; cand[i] = m; left--;
      for (const j of peers[i]) if (!val[j] && (cand[j] &= ~m) === 0) broken = true;
    };
    for (let i = 0; i < N; i++) if (givens[i]) {
      if (!(cand[i] & (1 << (givens[i] - 1)))) return null;
      set(i, givens[i]);
    }
    const strip = (cells, m, keep) => {
      let changed = false;
      for (const j of cells) if (!val[j] && !keep(j) && cand[j] & m) { cand[j] &= ~m; changed = true; if (!cand[j]) broken = true; }
      return changed;
    };

    const nakedSingle = () => {
      let k = 0;
      for (let i = 0; i < N; i++) if (!val[i] && cand[i] && !(cand[i] & (cand[i] - 1))) { set(i, digitOf(cand[i])); k++; }
      return k;
    };
    const hiddenSingle = () => {
      for (const u of units) for (let v = 1; v <= n; v++) {
        const m = 1 << (v - 1);
        let at = -1, k = 0;
        for (const i of u) { if (val[i] === v) { k = 2; break; } if (cand[i] & m) { at = i; k++; } }
        if (k === 1) { set(at, v); return true; }
      }
      return false;
    };
    // 묶음 후보가 지난번 본 뒤로 안 바뀌었으면 다시 따지지 않는다
    const seenSig = new Map();
    const sig = cells => { let h = 0; for (const i of cells) h = (Math.imul(h, 31) + cand[i]) | 0; return h; };
    const narrow = g => {
      const r = scanGroup(g.cells, g.sum, g.conf, cand);
      if (!r) { broken = true; return { changed: true, r }; }
      let changed = false;
      g.cells.forEach((i, p) => { if (!val[i] && (cand[i] & ~r.poss[p])) { cand[i] &= r.poss[p]; changed = true; } });
      return { changed, r };
    };
    // 같은 층의 묶음은 한 번에 모두 좁히고 바뀐 묶음 수를 센다
    const narrowAll = list => () => {
      let k = 0;
      for (const g of list) {
        const s = sig(g.cells);
        if (seenSig.get(g) === s) continue;
        const { changed } = narrow(g);
        if (broken) return k + 1;
        if (changed) k++;
        seenSig.set(g, sig(g.cells));
      }
      return k;
    };
    const cageLocked = () => {
      for (const g of groups.real) {
        const r = scanGroup(g.cells, g.sum, g.conf, cand);
        if (!r) { broken = true; return true; }
        for (let req = r.req & G.ALL; req; req &= req - 1) {
          const m = req & -req;
          const at = g.cells.filter(i => !val[i] && cand[i] & m);
          if (!at.length || g.cells.some(i => val[i] && cand[i] & m)) continue;
          const keep = j => g.cells.includes(j);
          for (const [of, lines] of [[row, rows], [col, cols], [box, boxes]]) {
            if (at.every(i => of[i] === of[at[0]]) && strip(lines[of[at[0]]], m, keep)) return true;
          }
        }
      }
      return false;
    };
    const lockedCandidates = () => {
      for (let v = 1; v <= n; v++) {
        const m = 1 << (v - 1);
        for (let b = 0; b < n; b++) {
          const at = boxes[b].filter(i => !val[i] && cand[i] & m);
          if (at.length < 2 || boxes[b].some(i => val[i] === v)) continue;
          if (at.every(i => row[i] === row[at[0]]) && strip(rows[row[at[0]]], m, j => box[j] === b)) return true;
          if (at.every(i => col[i] === col[at[0]]) && strip(cols[col[at[0]]], m, j => box[j] === b)) return true;
        }
        for (const [lines, of] of [[rows, row], [cols, col]]) for (const line of lines) {
          const at = line.filter(i => !val[i] && cand[i] & m);
          if (at.length < 2 || line.some(i => val[i] === v) || !at.every(i => box[i] === box[at[0]])) continue;
          if (strip(boxes[box[at[0]]], m, j => of[j] === of[at[0]])) return true;
        }
      }
      return false;
    };
    const nakedPair = () => {
      for (const u of units) {
        const two = u.filter(i => !val[i] && bitCount(cand[i]) === 2);
        for (let a = 0; a < two.length; a++) for (let b = a + 1; b < two.length; b++) {
          const m = cand[two[a]];
          if (m === cand[two[b]] && strip(u, m, j => j === two[a] || j === two[b])) return true;
        }
      }
      return false;
    };
    const hiddenPair = () => {
      for (const u of units) {
        const where = [];
        for (let v = 1; v <= n; v++) where.push(u.filter(i => !val[i] && cand[i] & (1 << (v - 1))));
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
          const p = where[a], q = where[b];
          if (p.length !== 2 || q.length !== 2 || p[0] !== q[0] || p[1] !== q[1]) continue;
          const m = (1 << a) | (1 << b);
          if (cand[p[0]] !== m || cand[p[1]] !== m) { cand[p[0]] &= m; cand[p[1]] &= m; return true; }
        }
      }
      return false;
    };
    const nakedTriple = () => {
      for (const u of units) {
        const c = u.filter(i => !val[i] && bitCount(cand[i]) <= 3);
        for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) for (let d = b + 1; d < c.length; d++) {
          const m = cand[c[a]] | cand[c[b]] | cand[c[d]];
          if (bitCount(m) === 3 && strip(u, m, j => j === c[a] || j === c[b] || j === c[d])) return true;
        }
      }
      return false;
    };
    const apply = {
      nakedSingle, hiddenSingle, cage: narrowAll(groups.real), lockedCandidates, nakedPair, cageLocked,
      innie: narrowAll(groups.innie), hiddenPair, nakedTriple, band: narrowAll(groups.band),
    };
    const usable = TECHNIQUES.filter(([, tier]) => tier <= maxTier);

    while (left > 0) {
      if (broken) return null;
      let times = 0;
      const used = usable.find(([name]) => (times = +apply[name]()) > 0);
      if (!used) return null;
      steps[used[0]] += times;
    }
    if (broken) return null;
    // 다 찼어도 케이지 합이 맞는지 확인(풀이기가 합을 놓쳤을 때를 막는다)
    if (!check(board, val).solved) return null;
    return { steps, values: Array.from(val) };
  }

  const effort = (steps, empties) => empties + TECHNIQUES.reduce((s, [name]) => s + WEIGHT[name] * steps[name], 0);
  const tierOf = steps => TECHNIQUES.reduce((t, [name, tier]) => (steps[name] > 0 ? Math.max(t, tier) : t), 1);

  function rateBoard(board, givens, maxTier = 4, groups) {
    const r = solveLogically(board, givens, maxTier, groups);
    if (!r) return null;
    const empties = givens.filter(v => !v).length;
    return { steps: r.steps, tier: tierOf(r.steps), effort: effort(r.steps, empties), givens: board.size * board.size - empties, values: r.values };
  }

  function rate(data) {
    const b = decode(data);
    return b ? rateBoard(b, b.givens) : null;
  }

  // ---------- 따로 만든 답 세기(시험용 확인) ----------
  // 되추적: 줄·세로줄·묶음·케이지에 쓴 숫자, 케이지 남은 합과 칸 수로 가지친다.
  function countSolutions(data, limit = 2) {
    const b = decode(data);
    if (!b) return 0;
    const G = geometry(b.size), { N, n, ALL } = G;
    const r = new Int32Array(n), c = new Int32Array(n), x = new Int32Array(n);
    const used = new Int32Array(b.cages.length), rest = b.cages.map(k => k.sum), open = b.cages.map(k => k.cells.length);
    const g = new Int8Array(N);
    const put = (i, v, on) => {
      const m = 1 << (v - 1), k = b.cageOf[i];
      if (on) { g[i] = v; r[G.row[i]] |= m; c[G.col[i]] |= m; x[G.box[i]] |= m; used[k] |= m; rest[k] -= v; open[k]--; }
      else { g[i] = 0; r[G.row[i]] &= ~m; c[G.col[i]] &= ~m; x[G.box[i]] &= ~m; used[k] &= ~m; rest[k] += v; open[k]++; }
    };
    const free = i => ALL & ~(r[G.row[i]] | c[G.col[i]] | x[G.box[i]]);
    // 케이지에 남은 칸에 넣을 수 있는 숫자: 남은 합·칸 수의 조합 중 이미 쓴 숫자와 안 겹치고 남은 칸들의 후보로 덮이는 것들의 합집합
    const cageAllowed = k => {
      let cover = 0;
      for (const i of b.cages[k].cells) if (!g[i]) cover |= free(i);
      let out = 0;
      for (const m of combos(rest[k], open[k], n)) if (!(m & used[k]) && !(m & ~cover)) out |= m;
      return out;
    };
    const options = i => free(i) & cageAllowed(b.cageOf[i]);
    for (let i = 0; i < N; i++) if (b.givens[i]) {
      if (!(options(i) & (1 << (b.givens[i] - 1)))) return 0;
      put(i, b.givens[i], true);
    }
    // 후보가 가장 적은 칸, 또는 한 줄·묶음에서 들어갈 자리가 가장 적은 숫자로 갈라 간다
    const opt = new Int32Array(N);
    const rec = lim => {
      let bestCells = null, bestN = 99;
      for (let i = 0; i < N; i++) {
        if (g[i]) continue;
        const m = (opt[i] = options(i)), k = bitCount(m);
        if (k === 0) return 0;
        if (k < bestN) { bestN = k; bestCells = [[i, m]]; }
      }
      if (!bestCells) return 1;
      for (const u of G.units) {
        if (bestN <= 1) break;
        let placed = 0;
        for (const i of u) if (g[i]) placed |= 1 << (g[i] - 1);
        for (let d = 1; d <= n; d++) {
          const bit = 1 << (d - 1);
          if (placed & bit) continue;
          const at = u.filter(i => !g[i] && opt[i] & bit);
          if (at.length === 0) return 0;
          if (at.length < bestN) { bestN = at.length; bestCells = at.map(i => [i, bit]); }
        }
      }
      let found = 0;
      for (const [i, mask] of bestCells) for (let m = mask; m; m &= m - 1) {
        const v = digitOf(m & -m);
        put(i, v, true);
        found += rec(lim - found);
        put(i, v, false);
        if (found >= lim) return found;
      }
      return found;
    };
    return rec(limit);
  }

  // ---------- 생성 ----------
  function randomSolution(G, rng) {
    for (;;) {
      const g = new Int8Array(G.N), r = new Int32Array(G.n), c = new Int32Array(G.n), x = new Int32Array(G.n);
      let budget = 20 * G.N, out = null;
      const rec = () => {
        if (--budget < 0) return false;
        let best = -1, bestM = 0, bestN = 99;
        for (let i = 0; i < G.N; i++) {
          if (g[i]) continue;
          const m = G.ALL & ~(r[G.row[i]] | c[G.col[i]] | x[G.box[i]]), k = bitCount(m);
          if (k < bestN) { best = i; bestM = m; bestN = k; }
        }
        if (best < 0) { out = Array.from(g); return true; }
        for (const v of shuffle(maskDigits(bestM), rng)) {
          const m = 1 << (v - 1);
          g[best] = v; r[G.row[best]] |= m; c[G.col[best]] |= m; x[G.box[best]] |= m;
          if (rec()) return true;
          g[best] = 0; r[G.row[best]] &= ~m; c[G.col[best]] &= ~m; x[G.box[best]] &= ~m;
        }
        return false;
      };
      if (rec()) return out;
    }
  }

  function pickSize(sizes, rng) {
    let t = rng();
    for (const [k, p] of Object.entries(sizes)) { if ((t -= p) < 0) return +k; }
    return +Object.keys(sizes).pop();
  }

  // 두 칸 합이 한 가지 조합으로만 되는 짝(3, 4, 2n-1, 2n-3 같은 합)
  const forcedPair = (a, b, n) => combos(a + b, 2, n).length === 1;

  // 케이지 나누기: 무작위 칸에서 시작해 이웃을 붙여 키운다. 한 케이지 안에 같은 숫자는 넣지 않는다.
  function makeCages(G, solution, spec, rng) {
    const cageOf = new Array(G.N).fill(-1), list = [];
    for (const start of shuffle(Array.from({ length: G.N }, (_, i) => i), rng)) {
      if (cageOf[start] >= 0) continue;
      const id = list.length, cells = [start];
      let mask = 1 << (solution[start] - 1);
      cageOf[start] = id;
      const want = Math.min(G.n, pickSize(spec.sizes, rng));
      while (cells.length < want) {
        const next = [];
        for (const i of cells) for (const j of G.neighbors[i]) if (cageOf[j] < 0 && !(mask & (1 << (solution[j] - 1))) && !next.includes(j)) next.push(j);
        if (!next.length) break;
        let pool = next;
        if (spec.forced && cells.length === 1) {
          const f = next.filter(j => forcedPair(solution[start], solution[j], G.n));
          if (f.length && rng() < 0.75) pool = f;
        }
        const j = pool[Math.floor(rng() * pool.length)];
        cells.push(j); cageOf[j] = id; mask |= 1 << (solution[j] - 1);
      }
      list.push(cells);
    }
    // 한 칸짜리는 1·2단계에서만 남긴다. 그 밖에는 붙일 수 있는 이웃 케이지에 붙인다.
    if (!spec.sizes[1]) {
      for (let id = 0; id < list.length; id++) {
        if (list[id].length !== 1) continue;
        const i = list[id][0];
        const into = shuffle(G.neighbors[i].map(j => cageOf[j]), rng)
          .find(k => k !== id && list[k].length > 0 && list[k].length < G.n && !list[k].some(j => solution[j] === solution[i]));
        if (into === undefined) continue;
        list[into].push(i); list[id] = []; cageOf[i] = into;
      }
    }
    // 번호를 첫 칸 순서로 다시 매긴다(합 글자는 케이지의 첫 칸, 즉 가장 위·왼쪽 칸에 쓴다)
    const kept = list.filter(c => c.length).map(c => c.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
    const out = new Array(G.N);
    kept.forEach((cells, k) => { for (const i of cells) out[i] = k; });
    return { cageOf: out, cages: kept.map(cells => ({ sum: cells.reduce((s, i) => s + solution[i], 0), cells })) };
  }

  // 한 번 시도. 칸 하나를 볼 때마다 yield 한다(generateAsync가 이 사이에 화면에 차례를 넘긴다).
  function* attempt(size, level, rng) {
    const G = geometry(size), spec = LEVEL_SPEC[level];
    const solution = randomSolution(G, rng);
    const { cageOf, cages } = makeCages(G, solution, spec, rng);
    if (!spec.sizes[1] && cages.some(c => c.cells.length === 1)) return null;
    const board = { size, cageOf, cages, givens: solution.slice() };
    const groups = groupsFor(board);
    const target = Math.round(spec.givens * G.N), cap = CAP[size][level - 1], need = NEED[size][level - 1];
    let givens = solution.slice(), count = G.N;
    yield;
    // 목표가 0이면 먼저 주어진 숫자 없이 되는지 본다(되면 하나씩 지울 필요가 없다)
    if (target === 0 && rateBoard(board, new Array(G.N).fill(0), spec.tier, groups)) { givens = new Array(G.N).fill(0); count = 0; }
    else {
      for (const i of shuffle(Array.from({ length: G.N }, (_, k) => k), rng)) {
        if (count <= target) break;
        const v = givens[i];
        givens[i] = 0;
        if (solveLogically(board, givens, spec.tier, groups)) count--;
        else givens[i] = v;
        yield;
      }
    }
    if (count > cap) return null;
    const rating = rateBoard(board, givens, spec.tier, groups);
    if (!rating || rating.tier < need) return null;
    // 꼭 필요한 층이 있으면 그 아래 층으로는 안 풀려야 한다
    if (need > 1 && solveLogically(board, givens, need - 1, groups)) return null;
    return { size, level, ...encode({ ...board, givens }, solution) };
  }

  function checkArgs(size, level) {
    if (!SIZES.includes(size) || !LEVELS.includes(level)) throw new Error('bad size/level: ' + size + '/' + level);
  }

  const finish = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };

  function generate(size, level, rng = Math.random) {
    checkArgs(size, level);
    for (;;) { const p = finish(attempt(size, level, rng)); if (p) return p; }
  }

  // 화면이 멈추지 않게 30 ms마다 쉬어 간다.
  function generateAsync(size, level, rng = Math.random) {
    checkArgs(size, level);
    return new Promise(resolve => {
      let it = attempt(size, level, rng);
      const step = () => {
        const until = Date.now() + 30;
        for (;;) {
          const r = it.next();
          if (r.done && r.value) return resolve(r.value);
          if (r.done) it = attempt(size, level, rng);
          if (Date.now() >= until) return setTimeout(step, 0);
        }
      };
      setTimeout(step, 0);
    });
  }

  const api = {
    SIZES, STEP, LEVELS, LEVEL_LABELS, BOX_DIMS, LEVEL_SPEC, CAP, NEED, TECHNIQUES, TIER_NAMES,
    geometry, decode, encode, check, combos, maskDigits, solveLogically, rateBoard, rate, countSolutions, generate, generateAsync, groupsFor, attempt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Killer = api;
})(typeof window !== 'undefined' ? window : globalThis);
