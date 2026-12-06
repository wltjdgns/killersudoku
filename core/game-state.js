(function (root) {
  const Killer = typeof module !== 'undefined' && module.exports ? require('./killer.js') : root.Killer;

  // data: Killer 저장 모양 판({ size, cages, sums, puzzle, solution })
  function create(data, startedAt) {
    const board = Killer.decode(data);
    if (!board || !board.solution) throw new Error('bad board');
    const N = board.size * board.size;
    return {
      size: board.size, data, board, answer: board.solution,
      values: board.givens.slice(), notes: new Array(N).fill(0), wrong: new Array(N).fill(false),
      fixed: board.givens.map(v => v > 0), history: [],
      startedAt, finishedAt: null, helped: false, checks: 0,
    };
  }

  const blocked = s => s.finishedAt !== null;
  const isFixed = (s, i) => s.fixed[i];
  const isComplete = s => Killer.check(s.board, s.values).solved;

  // 대결 진행도: 주어진 칸을 뺀 칸 중 답과 같은 칸의 비율
  function progress(s) {
    let total = 0, correct = 0;
    for (let i = 0; i < s.values.length; i++) {
      if (s.board.givens[i]) continue;
      total++;
      if (s.values[i] === s.answer[i]) correct++;
    }
    return total === 0 ? 100 : Math.floor((100 * correct) / total);
  }

  // 숫자판에 보이는 남은 개수: 판에 쓴 개수만 센다(맞는지는 알려 주지 않는다)
  function remainingCount(s, digit) {
    let placed = 0;
    for (const v of s.values) if (v === digit) placed++;
    return Math.max(0, s.size - placed);
  }

  const elapsedSeconds = (s, now) => Math.max(0, Math.floor(((s.finishedAt ?? now) - s.startedAt) / 1000));

  const snapshot = s => ({ values: s.values, notes: s.notes, wrong: s.wrong });

  function withChange(s, values, notes, wrong, extra, now) {
    const next = { ...s, ...extra, values, notes, wrong, history: [...s.history, snapshot(s)] };
    return isComplete(next) ? { ...next, finishedAt: now } : next;
  }

  function peersOf(s, idx) {
    const G = Killer.geometry(s.size);
    return [...G.peers[idx], ...s.board.cages[s.board.cageOf[idx]].cells];
  }

  function applyInput(s, idx, digit, { memo, now }) {
    if (blocked(s) || isFixed(s, idx) || !(digit >= 1 && digit <= s.size)) return s;
    const values = s.values.slice(), notes = s.notes.slice(), wrong = s.wrong.slice();
    if (memo) {
      if (values[idx]) return s;
      notes[idx] ^= 1 << digit;
      return withChange(s, values, notes, wrong, {}, now);
    }
    if (values[idx] === digit) return s;
    values[idx] = digit;
    notes[idx] = 0;
    wrong[idx] = false;
    for (const j of peersOf(s, idx)) notes[j] &= ~(1 << digit);
    return withChange(s, values, notes, wrong, {}, now);
  }

  function erase(s, idx, now) {
    if (blocked(s) || isFixed(s, idx)) return s;
    if (s.values[idx] === 0 && s.notes[idx] === 0) return s;
    const values = s.values.slice(), notes = s.notes.slice(), wrong = s.wrong.slice();
    values[idx] = 0; notes[idx] = 0; wrong[idx] = false;
    return withChange(s, values, notes, wrong, {}, now);
  }

  function undo(s) {
    if (blocked(s) || s.history.length === 0) return s;
    const last = s.history[s.history.length - 1];
    return { ...s, ...last, history: s.history.slice(0, -1) };
  }

  // 유료 힌트: 고른 칸에 답을 넣고 고정한다. 되돌리기로 지워지지 않게 지난 기록에도 넣는다.
  function revealCell(s, idx, now) {
    if (blocked(s) || isFixed(s, idx)) return s;
    const v = s.answer[idx];
    const values = s.values.slice(), notes = s.notes.slice(), wrong = s.wrong.slice();
    values[idx] = v; notes[idx] = 0; wrong[idx] = false;
    for (const j of peersOf(s, idx)) notes[j] &= ~(1 << v);
    const fixed = s.fixed.slice();
    fixed[idx] = true;
    const keep = (arr, x) => { const a = arr.slice(); a[idx] = x; return a; };
    const history = s.history.map(h => ({ values: keep(h.values, v), notes: keep(h.notes, 0), wrong: keep(h.wrong, false) }));
    const next = { ...s, values, notes, wrong, fixed, history, helped: true };
    return isComplete(next) ? { ...next, finishedAt: now } : next;
  }

  // 유료 확인: 지금 쓴 숫자 중 답과 다른 칸을 표시한다. 틀린 칸이 없어도 새 상태를 돌려준다(값은 늘 받는다).
  function checkEntries(s) {
    if (blocked(s)) return s;
    const wrong = s.values.map((v, i) => v > 0 && !s.fixed[i] && v !== s.answer[i]);
    return { ...s, wrong, helped: true, checks: s.checks + 1 };
  }

  const wrongCount = s => s.wrong.filter(Boolean).length;

  const api = { create, applyInput, erase, undo, revealCell, checkEntries, wrongCount, progress, isComplete, isFixed, remainingCount, elapsedSeconds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KillerGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
