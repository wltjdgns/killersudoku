(function (root) {
  const DONE = { finished: true, gaveup: true };
  const real = players => Object.entries(players || {}).filter(([, p]) => p && p.displayName);

  function shouldFinishRoom(players, deadlineAt, serverNow) {
    const list = real(players).map(([, p]) => p);
    if (list.length > 0 && list.every(p => DONE[p.status])) return true;
    return deadlineAt != null && serverNow >= deadlineAt;
  }

  function remainingSeconds(deadlineAt, offset, localNow) {
    if (deadlineAt == null) return null;
    return Math.max(0, Math.ceil((deadlineAt - (localNow + offset)) / 1000));
  }

  function rankPlayers(players) {
    const list = real(players).map(([uid, p]) => ({
      uid, displayName: p.displayName, status: p.status, finishTime: p.finishTime ?? null,
      progress: p.progress || 0, mistakes: p.mistakes || 0,
    }));
    const done = p => p.status === 'finished';
    list.sort((a, b) => {
      if (done(a) !== done(b)) return done(a) ? -1 : 1;
      if (done(a)) return a.finishTime - b.finishTime;
      return b.progress - a.progress || a.mistakes - b.mistakes;
    });
    return list.map((p, i) => ({ ...p, rank: i + 1 }));
  }

  const Killer = typeof module !== 'undefined' && module.exports ? require('./killer.js') : root.Killer;

  function roomConfig(config) {
    const c = config || {};
    if (Killer.SIZES.includes(c.size) && Killer.LEVELS.includes(c.difficulty)) return { size: c.size, difficulty: c.difficulty };
    return { size: 9, difficulty: 3 };
  }

  // 방에 올라온 판: 모양이 맞고, 답이 규칙에 맞고, 주어진 숫자가 답과 같아야 한다
  function boardOk(data) {
    const b = Killer.decode(data);
    if (!b || !b.solution || !b.solution.every(v => v > 0) || !Killer.check(b, b.solution).solved) return false;
    return b.givens.every((v, i) => !v || v === b.solution[i]);
  }

  const api = { shouldFinishRoom, remainingSeconds, rankPlayers, roomConfig, boardOk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RoomRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
