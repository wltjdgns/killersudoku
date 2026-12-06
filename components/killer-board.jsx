const KB_digits = n => Array.from({ length: n }, (_, k) => k + 1);
const KB_NOTE_GRID = { 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3] };
const KB_noSelect = { touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent' };

// 판 배치: 바깥 테두리와 묶음 사이 2px, 칸 사이 1px. 칸 왼쪽 위 좌표와 칸 크기를 돌려준다.
function KB_layout(n, size) {
  const [br, bc] = Killer.BOX_DIMS[n];
  const gaps = (per) => 4 + 2 * (n / per - 1) + (n - n / per);
  const cellW = (size - gaps(bc)) / n, cellH = (size - gaps(br)) / n;
  const at = (k, per, cell) => 2 + k * cell + 2 * Math.floor(k / per) + (k - Math.floor(k / per));
  const xs = KB_digits(n).map(k => at(k - 1, bc, cellW)), ys = KB_digits(n).map(k => at(k - 1, br, cellH));
  return { xs, ys, cellW, cellH, cell: Math.min(cellW, cellH) };
}

// 케이지 점선: 칸 가장자리에서 d만큼 안쪽. 같은 케이지 칸끼리는 이어지고, 오목한 모서리는 d만큼 더 뻗어 만난다.
// label: 합 글자 자리 [폭, 높이]. 첫 칸(케이지의 가장 위·왼쪽 칸)의 위·왼쪽 선은 글자 뒤에서 시작한다.
function KB_cagePath(board, cells, L, d, label = [0, 0]) {
  const n = board.size, cageOf = board.cageOf;
  const same = (r, c, k) => r >= 0 && r < n && c >= 0 && c < n && cageOf[r * n + c] === k;
  let path = '';
  const X0 = c => L.xs[c], X1 = c => L.xs[c] + L.cellW, Y0 = r => L.ys[r], Y1 = r => L.ys[r] + L.cellH;
  for (const i of cells) {
    const r = Math.floor(i / n), c = i % n, k = cageOf[i];
    // 선분 끝: 옆 칸이 다른 케이지면 안쪽(d)에서 멈춤, 같은 케이지면 칸 사이 틈 가운데까지,
    // 바깥 대각선 칸까지 같은 케이지(오목한 모서리)면 그 칸의 안쪽 선까지 뻗는다
    const left = dr => (!same(r, c - 1, k) ? X0(c) + d : same(r + dr, c - 1, k) ? X1(c - 1) - d : (X1(c - 1) + X0(c)) / 2);
    const right = dr => (!same(r, c + 1, k) ? X1(c) - d : same(r + dr, c + 1, k) ? X0(c + 1) + d : (X1(c) + X0(c + 1)) / 2);
    const up = dc => (!same(r - 1, c, k) ? Y0(r) + d : same(r - 1, c + dc, k) ? Y1(r - 1) - d : (Y1(r - 1) + Y0(r)) / 2);
    const down = dc => (!same(r + 1, c, k) ? Y1(r) - d : same(r + 1, c + dc, k) ? Y0(r + 1) + d : (Y1(r) + Y0(r + 1)) / 2);
    const lw = i === cells[0] ? label[0] : 0, lh = i === cells[0] ? label[1] : 0;
    if (!same(r - 1, c, k)) path += `M${left(-1) + lw} ${Y0(r) + d}H${right(-1)}`;
    if (!same(r + 1, c, k)) path += `M${left(1)} ${Y1(r) - d}H${right(1)}`;
    if (!same(r, c - 1, k)) path += `M${X0(c) + d} ${up(-1) + lh}V${down(-1)}`;
    if (!same(r, c + 1, k)) path += `M${X1(c) - d} ${up(1)}V${down(1)}`;
  }
  return path;
}

// 케이지 선과 합 글자. 판(게임)과 기록 그림이 같이 쓴다.
// 합 글자 크기와 자리(칸 왼쪽 위에서 조금 안쪽)
const KB_labelSize = (sum, font) => [String(sum).length * font * 0.6 + 2, font * 0.95];

function KB_cageLayer(board, L) {
  const d = Math.max(2.5, L.cell * 0.09);
  const font = Math.max(9, Math.round(L.cell * 0.26));
  const dash = `${Math.max(2, L.cell * 0.07).toFixed(1)} ${Math.max(2, L.cell * 0.06).toFixed(1)}`;
  const pathOf = c => KB_cagePath(board, c.cells, L, d, KB_labelSize(c.sum, font));
  const at = c => [L.xs[c.cells[0] % board.size] + d * 0.5, L.ys[Math.floor(c.cells[0] / board.size)] + d * 0.4];
  return { d, font, dash, pathOf, at };
}

// 케이지 선과 합 글자(게임 판). 잘못된 케이지(bad)는 합 글자를 빨간 바탕에 밝은 글자로 바꾼다.
function KB_Cages({ board, L, size, active = -1, bad = null }) {
  const { font, dash, pathOf, at } = KB_cageLayer(board, L);
  return (
    <svg width={size} height={size} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
      <path d={board.cages.map(pathOf).join('')} stroke="var(--cage)" strokeWidth={Math.max(1, L.cell * 0.035)} strokeDasharray={dash} fill="none" />
      {active >= 0 && <path data-cage-active d={pathOf(board.cages[active])} stroke="var(--accent)" strokeWidth={Math.max(1.6, L.cell * 0.06)} strokeDasharray={dash} fill="none" />}
      {board.cages.map((c, k) => {
        const [x, y] = at(c), [w, h] = KB_labelSize(c.sum, font);
        const wrong = bad && bad[k];
        return (
          <g key={k} data-sum={c.sum} data-bad={wrong ? '1' : undefined}>
            {wrong && <rect x={x - 1.5} y={y - 0.5} width={w + 1} height={h + 1.5} rx={3} fill="var(--danger)" />}
            <text x={x} y={y + h * 0.86} fontSize={font} fontWeight={700} fontFamily="var(--font-num)" fill={wrong ? 'var(--paper)' : 'var(--cage-ink)'}>{c.sum}</text>
          </g>
        );
      })}
    </svg>
  );
}

function KB_highlight(state, idx, selected) {
  if (selected == null) return 0;
  if (idx === selected) return 0.26;
  const v = state.values[selected];
  if (v !== 0 && state.values[idx] === v) return 0.15;
  const n = state.size, G = Killer.geometry(n);
  const peer = G.row[idx] === G.row[selected] || G.col[idx] === G.col[selected] || G.box[idx] === G.box[selected];
  return peer ? 0.07 : 0;
}

function KB_Cell({ state, idx, selected, onSelect, L, dup }) {
  const n = state.size, value = state.values[idx], notes = state.notes[idx];
  const given = state.board.givens[idx] > 0;
  const wrong = state.wrong[idx];
  const highlight = KB_highlight(state, idx, selected);
  const cell = L.cell, top = cell * 0.24;
  const [nc, nr] = KB_NOTE_GRID[n];
  return (
    <div data-idx={idx} onClick={() => onSelect(idx)} style={{
      position: 'absolute', left: L.xs[idx % n], top: L.ys[Math.floor(idx / n)], width: L.cellW, height: L.cellH,
      background: wrong ? 'var(--danger)' : 'var(--paper)', cursor: 'pointer', overflow: 'hidden',
      color: wrong ? 'var(--paper)' : dup ? 'var(--danger)' : given || state.fixed[idx] ? 'var(--ink)' : 'var(--accent)',
      fontFamily: 'var(--font-num)', fontWeight: given ? 700 : 600, fontSize: Math.floor(cell * 0.52), lineHeight: 1,
    }}>
      {highlight > 0 && <div data-hl={highlight} style={{ position: 'absolute', inset: 0, background: 'var(--mark)', opacity: highlight, pointerEvents: 'none' }} />}
      {value !== 0 ? (
        <span data-dup={dup ? '1' : undefined} style={{
          position: 'absolute', left: 0, right: 0, top: top * 0.6, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          textDecoration: dup ? 'underline' : 'none', textDecorationThickness: 2, textUnderlineOffset: 2,
        }}>{value}</span>
      ) : notes !== 0 && (
        <div style={{ position: 'absolute', left: cell * 0.1, right: cell * 0.08, top, bottom: cell * 0.06, display: 'grid', gridTemplateColumns: `repeat(${nc}, 1fr)`, gridTemplateRows: `repeat(${nr}, 1fr)` }}>
          {KB_digits(n).map(d => (
            <span key={d} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.max(8, Math.floor(cell * 0.21)), lineHeight: 1, fontWeight: 600, color: 'var(--ink-soft)' }}>
              {notes & (1 << d) ? d : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function KillerBoard({ state, selected, onSelect, size, feedback = true }) {
  const n = state.size, [br, bc] = Killer.BOX_DIMS[n];
  const L = KB_layout(n, size);
  const shown = feedback ? Killer.check(state.board, state.values) : null;
  const boxes = [];
  for (let r = 0; r < n; r += br) for (let c = 0; c < n; c += bc) boxes.push([r, c]);
  return (
    <div data-board={n} style={{ ...KB_noSelect, position: 'relative', width: size, height: size, background: 'var(--grid)', flexShrink: 0 }}>
      {boxes.map(([r, c]) => (
        <div key={r + '-' + c} style={{ position: 'absolute', left: L.xs[c], top: L.ys[r], width: L.xs[c + bc - 1] + L.cellW - L.xs[c], height: L.ys[r + br - 1] + L.cellH - L.ys[r], background: 'var(--hairline)' }} />
      ))}
      {state.values.map((_, i) => <KB_Cell key={i} state={state} idx={i} selected={selected} onSelect={onSelect} L={L} dup={!!shown && shown.dup[i]} />)}
      <KB_Cages board={state.board} L={L} size={size} active={selected == null ? -1 : state.board.cageOf[selected]} bad={shown && shown.badCage} />
    </div>
  );
}

// 깬 판 그림(기록 모음): 저장된 케이지·합·숫자로 다시 그린다. 고정 좌표 300에 그려 viewBox로 줄인다.
function SolvedBoard({ entry }) {
  const n = entry.size, S = 300;
  const board = Killer.decode({ size: n, cages: entry.cages, sums: entry.sums, puzzle: '0'.repeat(n * n) });
  if (!board) return null;
  const L = KB_layout(n, S), [br, bc] = Killer.BOX_DIMS[n];
  const values = Array.from(String(entry.values || ''), Number);
  const boxes = [];
  for (let r = 0; r < n; r += br) for (let c = 0; c < n; c += bc) boxes.push([r, c]);
  const { font, dash, pathOf, at } = KB_cageLayer(board, L);
  return (
    <svg data-solved viewBox={`0 0 ${S} ${S}`} style={{ display: 'block', width: '100%', height: 'auto', maxHeight: '70vh', borderRadius: 8 }}>
      <rect width={S} height={S} fill="var(--grid)" />
      {boxes.map(([r, c]) => <rect key={r + '-' + c} x={L.xs[c]} y={L.ys[r]} width={L.xs[c + bc - 1] + L.cellW - L.xs[c]} height={L.ys[r + br - 1] + L.cellH - L.ys[r]} fill="var(--hairline)" />)}
      {values.map((v, i) => <rect key={'c' + i} x={L.xs[i % n]} y={L.ys[Math.floor(i / n)]} width={L.cellW} height={L.cellH} fill="var(--paper)" />)}
      <path d={board.cages.map(pathOf).join('')} stroke="var(--cage)" strokeWidth={L.cell * 0.035} strokeDasharray={dash} fill="none" />
      {board.cages.map((c, k) => {
        const [x, y] = at(c);
        return <text key={'s' + k} x={x} y={y + font * 0.82} fontSize={font} fontWeight={700} fontFamily="var(--font-num)" fill="var(--cage-ink)">{c.sum}</text>;
      })}
      {values.map((v, i) => v > 0 && (
        <text key={'v' + i} x={L.xs[i % n] + L.cellW / 2} y={L.ys[Math.floor(i / n)] + L.cellH * 0.74} textAnchor="middle" fontSize={L.cell * 0.5} fontWeight={600} fontFamily="var(--font-num)" fill="var(--ink)">{v}</text>
      ))}
    </svg>
  );
}

// 고른 칸 케이지의 합과 가능한 숫자 조합(이미 쓴 숫자를 모두 품는 조합만)
function KB_comboLine(state, selected) {
  if (selected == null) return null;
  const cage = state.board.cages[state.board.cageOf[selected]];
  let placed = 0;
  for (const i of cage.cells) if (state.values[i]) placed |= 1 << (state.values[i] - 1);
  const list = Killer.combos(cage.sum, cage.cells.length, state.size).filter(m => (m & placed) === placed).map(m => Killer.maskDigits(m).join(''));
  return { sum: cage.sum, count: cage.cells.length, list };
}

const KB_buttonBase = {
  ...KB_noSelect, minHeight: 44, borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--paper-warm)',
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontWeight: 700, cursor: 'pointer', padding: 0,
};

function NumberPad({ helps = [], state, selected, onDigit, onErase, onUndo, memo, onToggleMemo, feedback, onToggleFeedback, layout = 'row', disabled: off = false }) {
  const grid = layout === 'grid';
  const n = state.size;
  const columns = grid ? (n === 4 ? 2 : n === 8 ? 4 : 3) : n;
  const disabledLook = disabled => disabled ? { opacity: 0.35, cursor: 'default' } : null;
  const combo = KB_comboLine(state, selected);
  const shown = combo && combo.list.slice(0, 7);
  const tools = [
    { label: '메모', onClick: onToggleMemo, active: memo },
    { label: '지우기', onClick: onErase },
    { label: '되돌리기', onClick: onUndo },
    { label: '규칙', onClick: onToggleFeedback, active: feedback, title: '겹친 숫자와 안 맞는 합을 빨갛게 보여 줘요' },
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
      <div data-pad="combos" style={{ minHeight: 22, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, lineHeight: '22px', color: 'var(--ink-soft)', fontFamily: 'var(--font-num)', overflow: 'hidden', whiteSpace: 'nowrap' }}>
        {combo ? (
          <>
            <span style={{ fontFamily: 'var(--font-body)', color: 'var(--ink-mute)', flexShrink: 0 }}>합 {combo.sum} · {combo.count}칸</span>
            <span style={{ fontWeight: 700, letterSpacing: '0.04em', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {combo.list.length === 0 ? '맞는 조합 없음' : shown.join('  ') + (combo.list.length > shown.length ? `  외 ${combo.list.length - shown.length}` : '')}
            </span>
          </>
        ) : <span style={{ fontFamily: 'var(--font-body)', color: 'var(--ink-mute)' }}>칸을 누르면 그 케이지에 들어갈 숫자 조합이 보여요</span>}
      </div>
      <div data-pad="digits" style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: grid ? 8 : 4 }}>
        {KB_digits(n).map(d => {
          const left = KillerGame.remainingCount(state, d);
          return (
            <button key={d} data-digit={d} disabled={off} onClick={() => onDigit(d)}
              style={{ ...KB_buttonBase, ...disabledLook(off), minWidth: 0, height: grid ? 'clamp(52px, 7.2vh, 64px)' : 56, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <span style={{ fontFamily: 'var(--font-num)', fontSize: grid ? 'clamp(22px, 3.4vh, 30px)' : 22, lineHeight: 1, color: left === 0 ? 'var(--ink-mute)' : 'var(--accent)' }}>{d}</span>
              <span style={{ fontSize: 11, lineHeight: 1, fontWeight: 500, color: 'var(--ink-mute)' }}>{left}</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
        {tools.map(t => (
          <button key={t.label} data-tool={t.label} title={t.title} aria-pressed={t.active === undefined ? undefined : !!t.active} disabled={off} onClick={t.onClick}
            style={{ ...KB_buttonBase, ...disabledLook(off), fontSize: 14, ...(t.active ? { background: 'var(--mark)', color: 'var(--paper)', borderColor: 'var(--mark)' } : null) }}>
            {t.label}{t.active === undefined ? '' : t.active ? ' 켬' : ' 끔'}
          </button>
        ))}
      </div>
      {helps.length > 0 && (
        <div data-pad="helps" style={{ display: 'grid', gridTemplateColumns: `repeat(${helps.length}, 1fr)`, gap: 8 }}>
          {helps.map(h => (
            <button key={h.label} data-tool={h.label} disabled={off || h.disabled} onClick={h.onClick}
              style={{ ...KB_buttonBase, ...disabledLook(off || h.disabled), fontSize: 14, padding: '0 6px' }}>
              {h.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

Object.assign(window, { KillerBoard, SolvedBoard, NumberPad });
