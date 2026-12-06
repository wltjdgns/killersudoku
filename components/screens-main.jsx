const sizeLabel = n => `${n}×${n}`;
const comboLabel = (size, level) => `${sizeLabel(size)} · ${Killer.LEVEL_LABELS[level]}`;
const roomLabel = config => { const c = RoomRules.roomConfig(config); return comboLabel(c.size, c.difficulty); };

function PrimaryButton({ children, variant = 'primary', disabled = false, onClick }) {
  const styles = {
    primary: { bg: 'var(--accent)', color: 'var(--paper)', border: 'var(--accent)' },
    secondary: { bg: 'var(--paper)', color: 'var(--ink)', border: 'var(--hairline)' },
    ghost: { bg: 'transparent', color: 'var(--ink-soft)', border: 'var(--hairline)' },
  };
  const s = styles[variant] || styles.primary;
  return (
    <button disabled={disabled} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      padding: '12px 14px', fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 12, cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1, minHeight: 48, width: '100%', boxSizing: 'border-box',
    }}>
      {children}
    </button>
  );
}

function ScreenPage({ width = 360, children }) {
  return (
    <div style={{
      minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 16, boxSizing: 'border-box',
      background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
    }}>
      <div style={{ margin: 'auto', width: `min(${width}px, 100%)`, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>
    </div>
  );
}

const MS_input = {
  padding: 12, minHeight: 48, borderRadius: 12, border: '1px solid var(--hairline)', fontSize: 16,
  fontFamily: 'inherit', textAlign: 'center', background: 'var(--paper)', color: 'var(--ink)', boxSizing: 'border-box', width: '100%',
};
const MS_note = { fontSize: 14, color: 'var(--ink-mute)', textAlign: 'center', margin: 0 };

function useCoins() {
  const [coins, setCoins] = React.useState(Coins.balance());
  React.useEffect(() => Coins.subscribe(setCoins), []);
  return coins;
}

function CoinPill({ short = false }) {
  const coins = useCoins();
  return (
    <span data-coins aria-label={`코인 ${coins}`} style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, padding: '3px 8px', borderRadius: 999,
      border: '1px solid var(--hairline)', background: 'var(--paper)', color: 'var(--ink)',
      fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 14, lineHeight: '20px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
    }}>
      <span style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--coin)', flexShrink: 0 }} />
      {short ? coins : `코인 ${coins}`}
    </span>
  );
}

// Coins.lastError() belongs to the operation whose promise just resolved, so read it in the first then
const coinStatus = p => p.then(value => ({ value, ok: !Coins.lastError() }));
const CN_grants = {};
function grantCoins(key, label, run) {
  const g = CN_grants[key] || (CN_grants[key] = { lines: [], error: false, seen: {}, chain: Promise.resolve() });
  if (label && !g.seen[label]) {
    g.seen[label] = true;
    g.chain = g.chain.then(async () => {
      const { value, ok } = await run();
      if (!ok) g.error = true;
      else if (value > 0) g.lines.push([label, value]);
    });
  }
  return g.chain.then(() => ({ lines: [...g.lines], error: g.error }));
}
const earnCoins = (amount, reason) => () => coinStatus(Coins.earn(amount, reason)).then(r => ({ ok: r.ok, value: amount }));
const claimDailyCoins = () => coinStatus(Coins.claimDaily());

function MS_Title() {
  return (
    <div style={{ textAlign: 'center', marginBottom: 8 }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0 }}>킬러 스도쿠</h1>
      <p style={{ ...MS_note, marginTop: 6 }}>중간 광고 없이 혼자 풀고, 친구랑 겨뤄요</p>
    </div>
  );
}

// 하는 법: 두 줄 설명과 작은 그림(합 3 점선 안에 1과 2)
function MS_HowTo() {
  const c = 34, d = 3.5;
  return (
    <div data-howto style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--hairline)' }}>
      <svg width={3 * c + 4} height={c + 4} viewBox={`0 0 ${3 * c + 4} ${c + 4}`} style={{ flexShrink: 0 }} aria-hidden="true">
        <rect width={3 * c + 4} height={c + 4} fill="var(--grid)" />
        {[0, 1, 2].map(k => <rect key={k} x={2 + k * c + (k ? 0.5 : 0)} y={2} width={c - (k ? 0.5 : 0)} height={c} fill="var(--paper)" />)}
        <rect x={2 + d} y={2 + d} width={2 * c - 2 * d} height={c - 2 * d} fill="none" stroke="var(--cage)" strokeWidth={1.4} strokeDasharray="2.5 2" />
        <rect x={2 + d * 0.6} y={2 + d * 0.6} width={9} height={11} fill="var(--paper)" />
        <text x={2 + d * 0.6 + 1} y={2 + d * 0.6 + 9.5} fontSize={10} fontWeight={700} fontFamily="var(--font-num)" fill="var(--cage-ink)">3</text>
        {['1', '2', ''].map((t, k) => <text key={k} x={2 + k * c + c / 2} y={2 + c * 0.75} textAnchor="middle" fontSize={17} fontWeight={600} fontFamily="var(--font-num)" fill="var(--accent)">{t}</text>)}
      </svg>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--ink-soft)', wordBreak: 'keep-all' }}>
        가로줄, 세로줄, 굵은 선 묶음마다 숫자를 한 번씩 써요. 점선 안 숫자를 더하면 귀퉁이 합이 돼요.
      </p>
    </div>
  );
}

function MS_NicknameSetup({ user, onNickname, onLogout }) {
  const [name, setName] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('닉네임을 써 주세요.');
    setBusy(true);
    let saved = false;
    try {
      if (!(await window.checkNicknameAvailable(trimmed, user.uid))) return setError('누가 벌써 쓰는 닉네임이에요.');
      saved = await window.saveGameNickname(user.uid, trimmed);
      if (!saved) setError('닉네임을 저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
    if (saved) onNickname(trimmed);
  };

  return (
    <ScreenPage>
      <MS_Title />
      <p style={MS_note}>대결에서 보일 닉네임을 정해 주세요.</p>
      <input autoFocus value={name} maxLength={12} placeholder="닉네임 (12자까지)"
        onChange={e => { setName(e.target.value); setError(''); }}
        onKeyDown={e => { if (e.key === 'Enter') submit(); }} style={MS_input} />
      {error && <p style={{ ...MS_note, color: 'var(--danger)' }}>{error}</p>}
      <PrimaryButton onClick={submit} disabled={busy}>{busy ? '확인 중' : '저장'}</PrimaryButton>
      <PrimaryButton variant="ghost" onClick={onLogout}>로그아웃</PrimaryButton>
    </ScreenPage>
  );
}

function MainScreen({ user, offline = false, onSolo, onMulti, onRecords, onLogin, onLogout, onGuest, onNickname }) {
  const [askName, setAskName] = React.useState(null);
  const [guestName, setGuestName] = React.useState('');

  if (user && !user.guest && !user.name) return <MS_NicknameSetup user={user} onNickname={onNickname} onLogout={onLogout} />;

  const startGuest = async () => {
    const next = askName;
    await onGuest(guestName);
    setAskName(null);
    if (next === 'multi') onMulti();
  };
  const multi = () => (user ? onMulti() : setAskName('multi'));

  return (
    <ScreenPage>
      <MS_Title />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: -8 }}>
        <CoinPill />
        {!Coins.persistent() && <p style={MS_note}>로그인하면 코인이 남아요</p>}
      </div>
      <MS_HowTo />
      {offline && <p style={{ ...MS_note, color: 'var(--danger)' }}>서버에 연결이 안 돼서 지금은 혼자만 할 수 있어요.</p>}
      <PrimaryButton onClick={onSolo}>싱글플레이</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={multi} disabled={offline}>멀티플레이</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={onRecords} disabled={offline}>기록</PrimaryButton>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
              {user.name}{user.guest && <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--ink-mute)', marginLeft: 6 }}>게스트</span>}
            </span>
            <div style={{ flexShrink: 0 }}>
              <PrimaryButton variant="ghost" onClick={onLogout}>{user.guest ? '나가기' : '로그아웃'}</PrimaryButton>
            </div>
          </div>
        ) : askName ? (
          <>
            {askName === 'multi' && <p style={MS_note}>같이 하려면 닉네임이 있어야 해요.</p>}
            <input autoFocus value={guestName} maxLength={12} placeholder="게스트 닉네임 (비우면 자동)"
              onChange={e => setGuestName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') startGuest(); }} style={MS_input} />
            <PrimaryButton variant="secondary" onClick={startGuest}>이 닉네임으로 시작</PrimaryButton>
            <PrimaryButton variant="ghost" onClick={onLogin}>로그인(구글)</PrimaryButton>
          </>
        ) : (
          <>
            <p style={MS_note}>로그인하면 기록이 남아요.</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <PrimaryButton variant="ghost" onClick={onLogin} disabled={offline}>로그인(구글)</PrimaryButton>
              <PrimaryButton variant="ghost" onClick={() => setAskName('guest')} disabled={offline}>게스트로 시작</PrimaryButton>
            </div>
          </>
        )}
      </div>
      <AdSlot place="main" style={{ marginTop: 16 }} />
    </ScreenPage>
  );
}

function ChoiceRow({ label, options, value, onChange, name }) {
  return (
    <div>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-soft)', marginBottom: 6, display: 'block' }}>{label}</span>
      <div style={{ display: 'flex', gap: 6 }}>
        {options.map(([v, text]) => {
          const on = value === v;
          return (
            <button key={String(v)} data-choice={name} data-value={String(v)} aria-pressed={on} onClick={() => onChange(v)} style={{
              flex: '1 1 0', minWidth: 0, minHeight: 44, padding: '4px 4px', borderRadius: 12, cursor: 'pointer',
              fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 14, lineHeight: 1.2, wordBreak: 'keep-all',
              background: on ? 'var(--ink)' : 'var(--paper)', color: on ? 'var(--paper)' : 'var(--ink)', border: `1px solid ${on ? 'var(--ink)' : 'var(--hairline)'}`,
            }}>{text}</button>
          );
        })}
      </div>
    </div>
  );
}

const MS_LEVEL_NOTES = {
  1: '숫자가 많이 채워져 있고 케이지가 작아요. 처음이면 여기부터.',
  2: '채워진 숫자가 줄고 세 칸 케이지가 나와요.',
  3: '채워진 숫자가 거의 없어요. 조합을 따져 봐야 해요.',
  4: '빈 판에 가까워요. 케이지와 줄·묶음을 겹쳐 봐야 해요.',
  5: '가장 어려워요. 줄 하나의 합으로 따지는 수(45 규칙)도 나와요.',
};

function SizeLevelPicker({ size, level, onSize, onLevel }) {
  return (
    <>
      <ChoiceRow label="크기" name="size" options={Killer.SIZES.map(n => [n, sizeLabel(n)])} value={size} onChange={onSize} />
      <ChoiceRow label="난이도" name="level" options={Killer.LEVELS.map(k => [k, Killer.LEVEL_LABELS[k]])} value={level} onChange={onLevel} />
      <p style={MS_note}>{MS_LEVEL_NOTES[level]}</p>
      <p style={MS_note}>다 풀면 코인 {CoinRules.reward('killersudoku', { size: Killer.STEP[size], difficulty: level })}</p>
    </>
  );
}

function StartScreen({ pick, onStart, onBack }) {
  const [size, setSize] = React.useState(pick.size);
  const [level, setLevel] = React.useState(pick.level);
  return (
    <ScreenPage>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--ink)', textAlign: 'center', margin: 0 }}>싱글플레이</h1>
      <SizeLevelPicker size={size} level={level} onSize={setSize} onLevel={setLevel} />
      <PrimaryButton onClick={() => onStart({ size, level })}>시작</PrimaryButton>
      <PrimaryButton variant="ghost" onClick={onBack}>뒤로</PrimaryButton>
    </ScreenPage>
  );
}

Object.assign(window, { PrimaryButton, ScreenPage, MainScreen, CoinPill, useCoins, coinStatus, grantCoins, earnCoins, claimDailyCoins, StartScreen, SizeLevelPicker, ChoiceRow, sizeLabel, comboLabel, roomLabel });
