(function (root) {
  function merge(prev, time, helped = false) {
    const num = v => (Number.isFinite(v) ? v : 0);
    const p = prev || {};
    const best = Number.isFinite(p.bestTime) ? p.bestTime : null;
    return {
      playCount: num(p.playCount) + 1,
      bestTime: helped ? best : best === null ? time : Math.min(best, time),
      totalTime: num(p.totalTime) + time,
    };
  }

  // 기록 키 "<크기>-<단계>", 예: "9-3"
  const key = (size, level) => size + '-' + level;

  const HISTORY_CAP = 50;
  // 깬 판 하나: 다시 그릴 만큼만(케이지, 합, 채운 숫자). 최근 것이 앞, 사용자 문서가 커지지 않게 50판까지.
  function historyEntry(game, level, time, helped, at) {
    return {
      at, size: game.size, level, time, helped: !!helped,
      cages: game.data.cages, sums: game.data.sums, values: game.values.join(''),
    };
  }
  const addHistory = (list, entry) => [entry, ...(Array.isArray(list) ? list : [])].slice(0, HISTORY_CAP);

  const api = { merge, key, historyEntry, addHistory, HISTORY_CAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KillerRecords = api;
})(typeof window !== 'undefined' ? window : globalThis);
