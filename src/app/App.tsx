import { useState, useCallback, useRef, useEffect } from 'react';
import { Camera, CameraOff, AlertCircle, User, Dumbbell, Target, Heart, ChevronRight, ArrowLeft, List, Settings } from 'lucide-react';
import { PoseEstimation } from './components/PoseEstimation';
import { ErrorExplainer } from './components/ErrorExplainer';
import type { Angles } from './components/PoseEstimation';
import { GHOST_SKELETONS } from './data/ghostSkeletons';

type Page = 'home' | 'shooting' | 'fitness' | 'elderly' | 'logs';

const MENU_ITEMS: { page: Page; icon: React.ReactNode; title: string; desc: string; available: boolean }[] = [
  {
    page: 'fitness',
    icon: <Dumbbell className="w-14 h-14" />,
    title: '基礎體能訓練',
    desc: '核心肌群、柔軟度、耐力訓練即時姿態分析',
    available: true,
  },
  {
    page: 'shooting',
    icon: <Target className="w-14 h-14" />,
    title: '射擊姿勢訓練',
    desc: '立射、跪射、臥射即時關節角度監測與分析',
    available: true,
  },
  {
    page: 'elderly',
    icon: <Heart className="w-14 h-14" />,
    title: '長照／銀髮訓練',
    desc: '銀髮族平衡感、步態、復健運動即時評估',
    available: true,
  },
];

// ── Fitness Modes ─────────────────────────────────────────────
type FitnessMode = {
  id: string;
  downCheck?: (l: Angles, r: Angles) => boolean;
  upCheck?: (l: Angles, r: Angles) => boolean;
  /** Instruction shown when in the DOWN / start position */
  downCue: string;
  /** Instruction shown when in the UP / end position */
  upCue: string;
  /** Instruction shown while transitioning */
  moveCue: string;
  /** Key joint to watch (displayed to user) */
  keyJoint: string;
  /** Whether this mode counts reps (false = hold timer) */
  isHold?: boolean;
};

const FITNESS_MODES: FitnessMode[] = [
  {
    id: '側平舉',
    downCheck: (l, r) => l.shoulder < 40  && r.shoulder < 40,
    upCheck:   (l, r) => l.shoulder > 70  && r.shoulder > 70,
    downCue: '雙臂自然下垂，準備上舉',
    upCue:   '雙臂平舉與肩同高，保持肘微彎',
    moveCue: '緩慢舉起雙臂',
    keyJoint: '肩角',
  },
  {
    id: '肩推',
    downCheck: (l, r) => l.elbow < 110 && r.elbow < 110,
    upCheck:   (l, r) => l.elbow > 160 && r.elbow > 160,
    downCue: '雙手置於肩部，肘部彎曲約 90°',
    upCue:   '雙臂完全向上伸直',
    moveCue: '用力向上推起',
    keyJoint: '肘角',
  },
  {
    id: '深蹲',
    downCheck: (l, r) => l.knee < 100 && r.knee < 100,
    upCheck:   (l, r) => l.knee > 160 && r.knee > 160,
    downCue: '屈膝下蹲，大腿與地面平行，背部挺直',
    upCue:   '站直，膝蓋微彎勿鎖死',
    moveCue: '保持背部挺直，緩慢下蹲',
    keyJoint: '膝角',
  },
  {
    id: '二頭彎舉',
    downCheck: (l, r) => l.elbow > 150 && r.elbow > 150,
    upCheck:   (l, r) => l.elbow < 60  && r.elbow < 60,
    downCue: '手臂自然伸直，掌心向前',
    upCue:   '彎舉至最高點，擠壓二頭肌',
    moveCue: '上臂固定，前臂向上彎舉',
    keyJoint: '肘角',
  },
  {
    id: '伏地挺身',
    downCheck: (l, r) => l.elbow < 100 && r.elbow < 100,
    upCheck:   (l, r) => l.elbow > 155 && r.elbow > 155,
    downCue: '下壓至胸部接近地面，核心收緊',
    upCue:   '推起至雙臂完全伸直',
    moveCue: '身體保持一直線，均速推起',
    keyJoint: '肘角',
  },
  {
    id: '壺鈴平舉',
    downCheck: (l, r) => l.elbow < 50  && r.elbow < 50,
    upCheck:   (l, r) => l.elbow > 100 && r.elbow > 100,
    downCue: '手臂放下至身體兩側',
    upCue:   '雙臂抬高至與肩同高，控制速度',
    moveCue: '保持肘微彎，側向提起',
    keyJoint: '肘角',
  },
  {
    id: '平板撐高',
    downCue: '前臂撐地，身體成一直線',
    upCue:   '核心收緊，保持姿勢',
    moveCue: '保持核心收緊，背部平直',
    keyJoint: '髖角',
    isHold: true,
  },
  {
    id: '握力訓練',
    downCue: '手握器材，放鬆握力',
    upCue:   '全力握緊，維持3秒',
    moveCue: '交替握放，保持穩定',
    keyJoint: '肘角',
    isHold: true,
  },
  {
    id: '仰臥彎腹',
    downCheck: (l, r) => l.hip > 155 && r.hip > 155,
    upCheck:   (l, r) => l.hip < 120 && r.hip < 120,
    downCue: '仰臥，雙手交叉胸前，腰部貼地',
    upCue:   '捲腹至上身約 45°，感受腹肌收縮',
    moveCue: '腰部不要完全離地，控制速度',
    keyJoint: '髖角',
  },
];

// ── Elderly / Silver-Hair Modes ───────────────────────────────
const ELDERLY_MODES: FitnessMode[] = [
  {
    id: '坐站訓練',
    downCheck: (l, r) => l.knee < 110 && r.knee < 110,
    upCheck:   (l, r) => l.knee > 165 && r.knee > 165,
    downCue: '坐正，雙手扶膝或扶椅扶手，準備起身',
    upCue:   '完全站直，膝蓋勿鎖死，保持平衡',
    moveCue: '緩慢起身，背部挺直，重心前移',
    keyJoint: '膝角',
  },
  {
    id: '手臂上舉',
    downCheck: (l, r) => l.shoulder < 30  && r.shoulder < 30,
    upCheck:   (l, r) => l.shoulder > 130 && r.shoulder > 130,
    downCue: '雙臂自然下垂，肩膀放鬆',
    upCue:   '雙臂舉過頭頂，維持 2 秒',
    moveCue: '緩慢舉起，感受肩膀伸展',
    keyJoint: '肩角',
  },
  {
    id: '手臂側平舉',
    downCheck: (l, r) => l.shoulder < 25  && r.shoulder < 25,
    upCheck:   (l, r) => l.shoulder > 55  && r.shoulder > 55,
    downCue: '雙臂輕鬆下垂，掌心朝內',
    upCue:   '雙臂平舉至肩高，保持肘微彎',
    moveCue: '緩慢向兩側舉起',
    keyJoint: '肩角',
  },
  {
    id: '原地踏步',
    downCheck: (l, r) => l.knee > 160 && r.knee > 160,
    upCheck:   (l, r) => l.knee < 125 || r.knee < 125,
    downCue: '雙腳站穩，可扶椅背保持平衡',
    upCue:   '膝蓋抬至髖部高度，維持 1 秒再換腳',
    moveCue: '左右交替抬膝，節奏穩定',
    keyJoint: '膝角',
  },
  {
    id: '椅前微蹲',
    downCheck: (l, r) => l.knee < 148 && r.knee < 148,
    upCheck:   (l, r) => l.knee > 168 && r.knee > 168,
    downCue: '屈膝微蹲，臀部向後，如欲坐下的動作',
    upCue:   '緩慢站直，核心收緊',
    moveCue: '背部挺直，膝蓋不超過腳尖',
    keyJoint: '膝角',
  },
  {
    id: '前彎伸展',
    downCheck: (l, r) => l.hip < 95  && r.hip < 95,
    upCheck:   (l, r) => l.hip > 155 && r.hip > 155,
    downCue: '緩慢前彎，感受下背與大腿後側伸展',
    upCue:   '站直，背部伸展放鬆',
    moveCue: '量力而為，若頭暈請立刻停止',
    keyJoint: '髖角',
  },
  {
    id: '踝關節活動',
    downCheck: (l, r) => l.ankle < 82 && r.ankle < 82,
    upCheck:   (l, r) => l.ankle > 98 && r.ankle > 98,
    downCue: '腳跟著地，腳尖翹起（背屈）',
    upCue:   '踮起腳尖，腳跟離地（蹠屈）',
    moveCue: '坐姿或扶物站立，緩慢交替',
    keyJoint: '踝角',
  },
  {
    id: '平衡站立',
    downCue: '雙腳與肩同寬，視線平視前方',
    upCue:   '保持靜止站立，核心輕收',
    moveCue: '可從雙腳撐地 → 漸進至單腳，旁有椅背輔助',
    keyJoint: '膝角',
    isHold: true,
  },
];

// ── Exercise Guidance Overlay ────────────────────────────────
function ExerciseGuide({ mode, leftAngles, rightAngles, repCount }: {
  mode: FitnessMode | undefined;
  leftAngles: Angles | null;
  rightAngles: Angles | null;
  repCount: number;
}) {
  if (!mode) return null;

  // Determine current phase
  let phase: 'down' | 'up' | 'move' = 'move';
  let cue = mode.moveCue;

  if (!mode.isHold && leftAngles && rightAngles) {
    if (mode.downCheck?.(leftAngles, rightAngles)) { phase = 'down'; cue = mode.downCue; }
    else if (mode.upCheck?.(leftAngles, rightAngles)) { phase = 'up'; cue = mode.upCue; }
  } else if (mode.isHold) {
    cue = leftAngles ? mode.upCue : mode.downCue;
    phase = 'up';
  }

  const phaseConfig = {
    down:  { icon: '↓', label: '起始姿勢', color: 'text-sky-600',    ring: 'border-sky-400',    bg: 'bg-sky-50'    },
    up:    { icon: '✓', label: '完成姿勢', color: 'text-emerald-600', ring: 'border-emerald-400', bg: 'bg-emerald-50' },
    move:  { icon: '↕', label: '動作中',   color: 'text-amber-600',   ring: 'border-amber-400',  bg: 'bg-amber-50'  },
  }[phase];

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-stretch gap-3 pointer-events-none select-none"
         style={{ maxWidth: '90%' }}>
      {/* Phase indicator */}
      <div className={`flex flex-col items-center justify-center w-20 rounded-2xl border-2 ${phaseConfig.ring} ${phaseConfig.bg} shadow-lg px-2 py-3`}>
        <span className={`text-4xl font-bold leading-none ${phaseConfig.color}`}>{phaseConfig.icon}</span>
        <span className={`text-xs font-semibold mt-1 ${phaseConfig.color}`}>{phaseConfig.label}</span>
      </div>
      {/* Cue text */}
      <div className="flex-1 flex items-center rounded-2xl bg-stone-900/80 backdrop-blur-sm border border-stone-700 shadow-lg px-5 py-3">
        <div>
          <p className="text-amber-300 font-bold text-base leading-tight">{mode.id}</p>
          <p className="text-white text-sm mt-1 leading-snug">{cue}</p>
          <p className="text-stone-400 text-xs mt-1">監測關節：{mode.keyJoint}</p>
        </div>
      </div>
      {/* Rep count bubble */}
      {!mode.isHold && (
        <div className="flex flex-col items-center justify-center w-20 rounded-2xl bg-amber-600 shadow-lg px-2 py-3 border-2 border-amber-500">
          <span className="text-white font-mono text-3xl font-bold leading-none">{repCount}</span>
          <span className="text-amber-200 text-xs font-semibold mt-1">次</span>
        </div>
      )}
    </div>
  );
}

// ── HomePage ─────────────────────────────────────────────────
function HomePage({ onSelect, users, selectedPerson, onPersonChange, selectedMode, onModeChange, sessionType, onSessionTypeChange }: {
  onSelect: (page: Page) => void;
  users: DbUser[];
  selectedPerson: DbUser | null;
  onPersonChange: (p: DbUser) => void;
  selectedMode: string | null;
  onModeChange: (m: string) => void;
  sessionType: '練習' | '測驗';
  onSessionTypeChange: (t: '練習' | '測驗') => void;
}) {
  const [cardInput, setCardInput] = useState(selectedPerson?.cardNo ?? '');
  const [pickedPage, setPickedPage] = useState<Page | null>(null);
  const [homeStep, setHomeStep] = useState<'select' | 'configure'>('select');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const matched = users.find(p => p.cardNo === cardInput.trim());

  useEffect(() => {
    if (matched) onPersonChange(matched);
  }, [matched]);

  useEffect(() => { setPickedPage(null); setHomeStep('select'); }, [cardInput]);

  const canEnter = !!matched && !!selectedMode;

  const currentModes: { id: string }[] =
    pickedPage === 'fitness' ? FITNESS_MODES :
    pickedPage === 'elderly' ? ELDERLY_MODES :
    SHOOTING_MODES;
  const configTitle =
    pickedPage === 'fitness' ? '基礎體能訓練' :
    pickedPage === 'elderly' ? '長照／銀髮訓練' :
    '射擊姿勢訓練';
  const modeLabel =
    pickedPage === 'fitness' ? '選擇動作模式' :
    pickedPage === 'elderly' ? '選擇訓練動作' :
    '選擇姿勢模式';

  // ── 畫面 A：卡號 + 訓練目錄 ──────────────────────────────
  if (homeStep === 'select') return (
    <div className="w-screen h-screen bg-amber-50 text-stone-900 font-sans flex flex-col overflow-hidden">
      <header className="border-b border-stone-200 bg-gradient-to-r from-amber-50 via-stone-50 to-amber-50 px-10 py-6 shrink-0 flex items-start justify-between">
        <div>
          <h1 className="text-5xl font-bold tracking-tight bg-gradient-to-r from-amber-200 to-orange-300 bg-clip-text text-transparent">MotionTrack</h1>
          <p className="text-stone-700 text-xl mt-1">即時姿態分析訓練系統</p>
        </div>
        <div className="flex gap-3 mt-1">
          <button
            onClick={() => onSelect('logs')}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-700 font-semibold text-lg transition-all"
          >
            <List className="w-5 h-5" />活動紀錄
          </button>
          <a
            href="/MotionTrack-使用者設定.html"
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-700 font-semibold text-lg transition-all no-underline"
          >
            <Settings className="w-5 h-5" />設定
          </a>
        </div>
      </header>

      <div className="flex-1 flex flex-col overflow-y-auto">
        <div className="border-b border-stone-200 bg-stone-100 px-10 py-6 shrink-0">
          <p className="text-stone-700 text-lg mb-4">① 輸入或掃描卡號</p>
          <div className="flex gap-4 items-center">
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              placeholder="請輸入卡號..."
              value={cardInput}
              onChange={e => setCardInput(e.target.value)}
              className="flex-1 bg-stone-200 border-2 border-stone-300 focus:border-amber-500 text-stone-900 text-3xl font-mono rounded-2xl px-8 py-4 outline-none transition-all placeholder:text-stone-600"
            />
            {cardInput && !matched && (
              <span className="text-red-400 text-xl font-medium shrink-0">查無此卡號</span>
            )}
          </div>
          {matched && (
            <div className="mt-4 flex items-center gap-6 px-8 py-4 rounded-2xl bg-amber-600/15 border-2 border-amber-500">
              <User className="w-8 h-8 text-amber-400 shrink-0" />
              <span className="text-2xl font-bold text-stone-900">{matched.name}</span>
              <span className="text-stone-700 text-lg font-mono">{matched.id}</span>
              <span className="text-stone-700 text-lg ml-auto">{matched.instructor}</span>
              <span className="text-amber-400 text-lg font-semibold">✓ 已確認</span>
            </div>
          )}
        </div>

        <main className="flex-1 flex flex-col gap-5 px-10 py-8 justify-center">
          <p className="text-stone-700 text-lg">② 選擇訓練項目</p>
          {MENU_ITEMS.map(({ page, icon, title, desc, available }) => (
            <button
              key={page}
              onClick={() => {
                if (!available || !matched) return;
                onModeChange('');
                setPickedPage(page);
                if (page === 'shooting' || page === 'fitness' || page === 'elderly') setHomeStep('configure');
                else onSelect(page);
              }}
              disabled={!available || !matched}
              className={`w-full flex items-center gap-8 px-10 py-8 rounded-3xl border transition-all duration-200 text-left ${
                available && matched
                  ? 'bg-stone-100 border-stone-300 hover:bg-stone-200 hover:border-amber-500 active:scale-[0.99]'
                  : 'bg-amber-50 border-stone-200 opacity-40 cursor-not-allowed'
              }`}
            >
              <div className={`shrink-0 ${available && matched ? 'text-amber-400' : 'text-stone-600'}`}>{icon}</div>
              <div className="flex-1">
                <div className="flex items-center gap-4">
                  <span className="text-3xl font-bold text-stone-900">{title}</span>
                  {!available && <span className="text-base bg-stone-200 text-stone-700 px-3 py-1 rounded-full">即將推出</span>}
                </div>
                <p className="text-stone-700 text-xl mt-1">{desc}</p>
              </div>
              {available && matched && <ChevronRight className="w-10 h-10 text-stone-700 shrink-0" />}
            </button>
          ))}
        </main>
      </div>

      <div className="px-10 py-4 border-t border-stone-200 bg-amber-50 shrink-0 flex items-center gap-2 text-stone-600 text-base">
        <AlertCircle className="w-5 h-5 shrink-0" />
        <p>所有影像處理均在本機進行，不會上傳至任何伺服器。</p>
      </div>
    </div>
  );

  // ── 畫面 B：模式 + 練習/測驗 ─────────────────────────────
  return (
    <div className="w-screen h-screen bg-amber-50 text-stone-900 font-sans flex flex-col overflow-hidden">
      <header className="border-b border-stone-200 bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 px-10 py-6 shrink-0 flex items-center gap-4">
        <button
          onClick={() => setHomeStep('select')}
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-600 text-lg font-semibold transition-all shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />返回
        </button>
        <div>
          <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-amber-200 to-orange-300 bg-clip-text text-transparent">{configTitle}</h1>
          {matched && <p className="text-stone-700 text-lg mt-0.5">{matched.name}・{matched.instructor}</p>}
        </div>
      </header>

      <div className="flex-1 flex flex-col overflow-y-auto px-10 py-8 gap-8">
        <div>
          <p className="text-stone-700 text-lg mb-4">{modeLabel}</p>
          <div className="flex flex-col gap-3">
            {currentModes.map(({ id }) => (
              <button
                key={id}
                onClick={() => onModeChange(id)}
                className={`w-full flex items-center gap-6 px-8 py-6 rounded-2xl border transition-all text-left ${
                  selectedMode === id
                    ? 'bg-amber-600/20 border-amber-500 ring-2 ring-amber-500'
                    : 'bg-stone-200 border-stone-300 hover:bg-stone-300 hover:border-amber-500'
                }`}
              >
                <span className={`text-2xl font-bold flex-1 ${selectedMode === id ? 'text-stone-900' : 'text-stone-600'}`}>{id}</span>
                {selectedMode === id && <span className="text-amber-400 text-xl font-semibold shrink-0">✓ 已選擇</span>}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-stone-700 text-lg mb-4">選擇訓練類型</p>
          <div className="flex gap-4">
            {(['練習', '測驗'] as const).map(t => (
              <button
                key={t}
                onClick={() => onSessionTypeChange(t)}
                className={`flex-1 py-6 rounded-2xl text-3xl font-bold transition-all border-2 ${
                  sessionType === t
                    ? 'bg-amber-600 text-white border-amber-500 shadow-lg shadow-amber-600/30'
                    : 'bg-stone-200 text-stone-700 border-stone-300 hover:bg-stone-300'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="px-10 py-6 border-t border-stone-200 bg-amber-50 shrink-0 flex justify-end">
        <button
          onClick={() => canEnter && pickedPage && onSelect(pickedPage)}
          disabled={!canEnter}
          className={`flex items-center gap-3 px-14 py-6 rounded-2xl text-2xl font-bold transition-all duration-300 ${
            canEnter
              ? 'bg-amber-600 text-white hover:bg-amber-500 shadow-xl shadow-amber-600/30 active:scale-[0.98]'
              : 'bg-stone-200 text-stone-600 cursor-not-allowed opacity-40'
          }`}
        >
          <Camera className="w-7 h-7" />開始訓練
        </button>
      </div>
    </div>
  );
}

// ── Settings ─────────────────────────────────────────────────
const SETTINGS_DEFAULTS = {
  instructor:   '',
  showPanel:    true,
  mirror:       true,
  visualAlert:  true,
  skeletonColor:'#22c55e',
  linewidth:    2,
  showJoints:   true,
  emaEnabled:   true,
  emaAlpha:     4,
  shoulderMin:  0,   shoulderMax: 180,
  elbowMin:     0,   elbowMax:    180,
  hipMin:       150, hipMax:      180,
  kneeMin:      140, kneeMax:     180,
  ankleMin:     80,  ankleMax:    100,
  apiUrl:       'http://localhost:3001',
  lockEnabled:  true,
  lockTimeout:  10,
};
type Settings = typeof SETTINGS_DEFAULTS;

function readSettings(): Settings {
  try { return { ...SETTINGS_DEFAULTS, ...JSON.parse(localStorage.getItem('motiontrack_settings') || '{}') }; }
  catch { return { ...SETTINGS_DEFAULTS }; }
}

// ── API helpers ──────────────────────────────────────────────
function getApiUrl(): string {
  try { return JSON.parse(localStorage.getItem('motiontrack_settings') || '{}').apiUrl || 'http://localhost:3001'; }
  catch { return 'http://localhost:3001'; }
}

type DbUser = { id: string; name: string; cardNo: string; instructor: string };

type SessionRecord = {
  id: number;
  user_no: string;
  name: string | null;
  training_type: string;
  mode: string;
  session_type: string;
  rep_count: number;
  duration_sec: number;
  recorded_at: string;
};

async function fetchUsers(): Promise<DbUser[]> {
  const res = await fetch(`${getApiUrl()}/api/users`);
  if (!res.ok) throw new Error('API error');
  const rows: Array<{ user_no: string; name: string; card_no: string; note?: string }> = await res.json();
  return rows.map(r => ({
    id:         r.user_no,
    name:       r.name,
    cardNo:     r.card_no,
    instructor: '',
  }));
}

const mockDatabase: DbUser[] = [];

const SHOOTING_MODES = [
  { id: '立射側面', icon: '🎯' },
  { id: '立射正面', icon: '🎯' },
  { id: '跪射側面', icon: '🎯' },
  { id: '跪射正面', icon: '🎯' },
  { id: '臥射',     icon: '🎯' },
];

type AngleRanges = Pick<Settings,
  'shoulderMin'|'shoulderMax'|'elbowMin'|'elbowMax'|
  'hipMin'|'hipMax'|'kneeMin'|'kneeMax'|'ankleMin'|'ankleMax'>;

function AnglePanel({ title, angles, visualAlert, ranges }: {
  title: string;
  angles: Angles | null;
  visualAlert: boolean;
  ranges: AngleRanges;
}) {
  const items = [
    { label: '肩角', value: angles?.shoulder, min: ranges.shoulderMin, max: ranges.shoulderMax },
    { label: '肘角', value: angles?.elbow,    min: ranges.elbowMin,    max: ranges.elbowMax    },
    { label: '髖角', value: angles?.hip,      min: ranges.hipMin,      max: ranges.hipMax      },
    { label: '膝角', value: angles?.knee,     min: ranges.kneeMin,     max: ranges.kneeMax     },
    { label: '踝角', value: angles?.ankle,    min: ranges.ankleMin,    max: ranges.ankleMax    },
  ];

  return (
    <div className="w-36 bg-stone-100 border-2 border-stone-900 rounded-2xl p-4 flex flex-col gap-5 self-stretch justify-center">
      <h3 className="text-stone-600 text-xl font-semibold text-center border-b border-stone-300 pb-3">{title}</h3>
      {items.map(({ label, value, min, max }) => {
        const alert = visualAlert && value != null && (value < min || value > max);
        return (
          <div key={label} className={`flex flex-col items-center gap-1 border-2 rounded-xl py-2 ${alert ? 'border-red-500 bg-red-50' : 'border-stone-900'}`}>
            <span className="text-stone-700 text-base">{label}</span>
            <span className={`font-mono text-3xl font-bold ${alert ? 'text-red-600' : 'text-stone-900'}`}>
              {value != null ? `${value}°` : '--'}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Logs Page ────────────────────────────────────────────────
function LogsPage({ logs, onBack }: { logs: SessionRecord[]; onBack: () => void }) {
  const fmtDur = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const fmtDate = (ts: string) => {
    const d = new Date(ts);
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <div className="w-screen h-screen bg-amber-50 text-stone-900 font-sans flex flex-col overflow-hidden">
      <header className="border-b border-stone-200 bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 px-10 py-6 shrink-0 flex items-center gap-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-600 text-lg font-semibold transition-all shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />返回
        </button>
        <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-amber-200 to-orange-300 bg-clip-text text-transparent">活動紀錄</h1>
        <span className="text-stone-500 text-xl ml-2">{logs.length} 筆</span>
      </header>

      {logs.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-stone-500 text-2xl">
          尚無紀錄
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-8 py-6 flex flex-col gap-3">
          {logs.map(log => (
            <div key={log.id} className="flex items-center gap-5 px-8 py-5 rounded-2xl bg-stone-100 border border-stone-200 flex-wrap">
              <div className="text-stone-500 text-base font-mono shrink-0 w-36">{fmtDate(log.recorded_at)}</div>
              <div className="w-px h-8 bg-stone-300 shrink-0" />
              <span className="text-stone-900 font-bold text-xl shrink-0">{log.name ?? log.user_no}</span>
              <span className={`px-3 py-1 rounded-full text-base font-semibold shrink-0 ${
                log.training_type === 'fitness' ? 'bg-emerald-100 text-emerald-700' :
                log.training_type === 'elderly'  ? 'bg-teal-100 text-teal-700' :
                'bg-blue-100 text-blue-700'
              }`}>
                {log.training_type === 'fitness' ? '體能訓練' :
                 log.training_type === 'elderly'  ? '銀髮訓練' : '射擊訓練'}
              </span>
              <span className="text-stone-700 text-xl flex-1 min-w-0">{log.mode}</span>
              <span className={`px-3 py-1 rounded-full text-base font-semibold shrink-0 ${
                log.session_type === '測驗' ? 'bg-amber-100 text-amber-700' : 'bg-stone-200 text-stone-600'
              }`}>{log.session_type}</span>
              <div className="w-px h-8 bg-stone-300 shrink-0" />
              {(log.training_type === 'fitness' || log.training_type === 'elderly') && (
                <div className="flex items-baseline gap-1 shrink-0 w-20 justify-end">
                  <span className="text-amber-600 font-mono text-3xl font-bold">{log.rep_count}</span>
                  <span className="text-stone-500 text-lg">次</span>
                </div>
              )}
              <div className="text-stone-900 font-mono text-2xl font-bold shrink-0 w-20 text-right">{fmtDur(log.duration_sec)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Shared person info bar ────────────────────────────────────
function PersonBar({ person, settings }: { person: DbUser | null; settings: Settings }) {
  return (
    <div className="border-b border-stone-200 bg-amber-50 px-8 py-4 flex items-center gap-6 shrink-0 flex-wrap">
      <User className="w-7 h-7 text-amber-400 shrink-0" />
      <div className="flex items-center gap-2">
        <span className="text-stone-700 text-lg">姓名</span>
        <span className="text-stone-900 font-bold text-2xl">{person?.name ?? ''}</span>
      </div>
      <div className="w-px h-6 bg-stone-300" />
      <div className="flex items-center gap-2">
        <span className="text-stone-700 text-lg">編號</span>
        <span className="text-amber-400 font-mono font-bold text-2xl">{person?.id ?? ''}</span>
      </div>
      <div className="w-px h-6 bg-stone-300" />
      <div className="flex items-center gap-2">
        <span className="text-stone-700 text-lg">卡號</span>
        <span className="text-emerald-400 font-mono font-bold text-2xl">{person?.cardNo ?? ''}</span>
      </div>
      <div className="w-px h-6 bg-stone-300" />
      <div className="flex items-center gap-2">
        <span className="text-stone-700 text-lg">教官</span>
        <span className="text-amber-400 font-bold text-2xl">{settings.instructor || person?.instructor || '—'}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [isActive, setIsActive] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [users, setUsers] = useState<DbUser[]>(mockDatabase);
  const [selectedPerson, setSelectedPerson] = useState<DbUser | null>(null);
  const [selectedMode, setSelectedMode] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(readSettings);

  useEffect(() => {
    const handler = () => setSettings(readSettings());
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  useEffect(() => {
    if (!settings.lockEnabled || settings.lockTimeout <= 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { setSelectedPerson(null); setIsActive(false); setPage('home'); }, settings.lockTimeout * 60 * 1000);
    };
    reset();
    window.addEventListener('mousemove', reset);
    window.addEventListener('keydown', reset);
    return () => { clearTimeout(timer); window.removeEventListener('mousemove', reset); window.removeEventListener('keydown', reset); };
  }, [settings.lockEnabled, settings.lockTimeout]);

  const [sessionType, setSessionType] = useState<'練習' | '測驗'>('練習');
  const [leftAngles, setLeftAngles] = useState<Angles | null>(null);
  const [rightAngles, setRightAngles] = useState<Angles | null>(null);

  // ── Fitness rep counter & timer ───────────────────────────
  const [repCount, setRepCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const actionStateRef = useRef<0 | 1>(0);
  const fitnessStartRef = useRef<number | null>(null);
  const selectedModeRef = useRef(selectedMode);
  useEffect(() => { selectedModeRef.current = selectedMode; }, [selectedMode]);

  // ── Activity logs ─────────────────────────────────────────
  const [logs, setLogs] = useState<SessionRecord[]>([]);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const shootingStartRef = useRef<number | null>(null);

  // Track shooting session start time
  useEffect(() => {
    if (page === 'shooting') {
      if (isActive) {
        if (shootingStartRef.current === null) shootingStartRef.current = Date.now();
      } else {
        shootingStartRef.current = null;
      }
    }
  }, [page, isActive]);

  // Fetch logs when navigating to logs page
  useEffect(() => {
    if (page !== 'logs') return;
    fetch('/api/sessions?limit=200')
      .then(r => r.json())
      .then(setLogs)
      .catch(() => {});
  }, [page]);

  // Reset save status on page change
  useEffect(() => { setSaveStatus('idle'); }, [page]);

  // Reset counter when switching mode or training type
  useEffect(() => {
    setRepCount(0);
    setElapsedSeconds(0);
    actionStateRef.current = 0;
    fitnessStartRef.current = null;
  }, [selectedMode, page]);

  // Fitness timer — runs while camera is active on fitness page
  useEffect(() => {
    if (page !== 'fitness' || !isActive) {
      if (!isActive) fitnessStartRef.current = null;
      return;
    }
    if (fitnessStartRef.current === null) fitnessStartRef.current = Date.now();
    const id = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - fitnessStartRef.current!) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [page, isActive]);

  useEffect(() => {
    fetchUsers()
      .then(setUsers)
      .catch(() => {});
  }, []);

  const toggleCamera = useCallback(() => {
    if (permissionDenied) setPermissionDenied(false);
    setIsActive(prev => !prev);
  }, [permissionDenied]);

  const handlePermissionDenied = useCallback(() => {
    setPermissionDenied(true);
    setIsActive(false);
  }, []);

  // Shooting: just display angles
  const handleAnglesUpdate = useCallback((left: Angles | null, right: Angles | null) => {
    setLeftAngles(left);
    setRightAngles(right);
  }, []);

  // Fitness: display angles + count reps via state machine
  const handleFitnessAnglesUpdate = useCallback((left: Angles | null, right: Angles | null) => {
    setLeftAngles(left);
    setRightAngles(right);
    if (!left || !right) return;
    const mode = FITNESS_MODES.find(m => m.id === selectedModeRef.current)
             ?? ELDERLY_MODES.find(m => m.id === selectedModeRef.current);
    if (!mode?.downCheck || !mode?.upCheck) return;
    if (mode.downCheck(left, right)) {
      actionStateRef.current = 0;
    } else if (mode.upCheck(left, right)) {
      if (actionStateRef.current === 0) setRepCount(c => c + 1);
      actionStateRef.current = 1;
    }
  }, []);

  const saveSession = useCallback(async (trainingType: 'fitness' | 'shooting' | 'elderly') => {
    if (!selectedPerson) return;
    setSaveStatus('saving');
    const duration = (trainingType === 'fitness' || trainingType === 'elderly')
      ? elapsedSeconds
      : (shootingStartRef.current ? Math.floor((Date.now() - shootingStartRef.current) / 1000) : 0);
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_no: selectedPerson.id,
          training_type: trainingType,
          mode: selectedMode,
          session_type: sessionType,
          rep_count: (trainingType === 'fitness' || trainingType === 'elderly') ? repCount : 0,
          duration_sec: duration,
        }),
      });
      setSaveStatus(res.ok ? 'saved' : 'error');
    } catch {
      setSaveStatus('error');
    }
    setTimeout(() => setSaveStatus('idle'), 3000);
  }, [selectedPerson, selectedMode, sessionType, elapsedSeconds, repCount]);

  const resetFitnessCounter = useCallback(() => {
    setRepCount(0);
    setElapsedSeconds(0);
    actionStateRef.current = 0;
    fitnessStartRef.current = Date.now();
  }, []);

  const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const ss = String(elapsedSeconds % 60).padStart(2, '0');

  if (page === 'home') return (
    <HomePage
      onSelect={setPage}
      users={users}
      selectedPerson={selectedPerson}
      onPersonChange={setSelectedPerson}
      selectedMode={selectedMode}
      onModeChange={setSelectedMode}
      sessionType={sessionType}
      onSessionTypeChange={setSessionType}
    />
  );

  if (page === 'logs') return (
    <LogsPage logs={logs} onBack={() => setPage('home')} />
  );

  // ── Fitness / Elderly Training View ──────────────────────
  if (page === 'fitness' || page === 'elderly') return (
    <div className="w-screen h-screen bg-amber-50 text-stone-900 font-sans flex flex-col overflow-hidden">
      <PersonBar person={selectedPerson} settings={settings} />

      {/* Mode + Session + Rep Counter + Timer */}
      <div className="border-b border-stone-200 bg-stone-100/50 px-8 py-3 flex items-center gap-4 shrink-0">
        <div className="flex items-center gap-3 flex-1 px-6 py-3 rounded-2xl bg-stone-200 border border-stone-300">
          <span className="text-stone-700 text-lg shrink-0">動作模式</span>
          <span className="text-stone-900 text-xl font-bold flex-1">{selectedMode}</span>
        </div>
        <div className={`px-6 py-3 rounded-2xl text-xl font-bold border-2 shrink-0 ${
          sessionType === '測驗'
            ? 'bg-amber-600/20 border-amber-500 text-amber-700'
            : 'bg-stone-200 border-stone-300 text-stone-600'
        }`}>
          {sessionType}
        </div>
        {/* Rep counter */}
        <div className="flex flex-col items-center px-5 py-1 rounded-2xl bg-amber-600/15 border-2 border-amber-500 min-w-[88px]">
          <span className="text-stone-600 text-sm leading-tight">次數</span>
          <span className="text-amber-600 font-mono text-4xl font-bold leading-none py-0.5">{repCount}</span>
        </div>
        {/* Timer */}
        <div className="flex flex-col items-center px-5 py-1 rounded-2xl bg-stone-200 border-2 border-stone-300 min-w-[108px]">
          <span className="text-stone-600 text-sm leading-tight">時間</span>
          <span className="text-stone-900 font-mono text-3xl font-bold leading-none py-0.5">{mm}:{ss}</span>
        </div>
      </div>

      <main className="flex-1 p-4 flex gap-4 min-h-0">
        {settings.showPanel && (
          <AnglePanel title="左側" angles={leftAngles} visualAlert={settings.visualAlert} ranges={settings} />
        )}
        <div className="flex-1 relative">
          {permissionDenied ? (
            <ErrorExplainer />
          ) : (
            <>
              <PoseEstimation
                isActive={isActive}
                onPermissionDenied={handlePermissionDenied}
                onAnglesUpdate={handleFitnessAnglesUpdate}
                mirror={settings.mirror}
                linewidth={settings.linewidth}
                showJoints={settings.showJoints}
                emaEnabled={settings.emaEnabled}
                emaAlpha={settings.emaAlpha}
                skeletonColor={settings.skeletonColor}
              />
              <ExerciseGuide
                mode={FITNESS_MODES.find(m => m.id === selectedMode) ?? ELDERLY_MODES.find(m => m.id === selectedMode)}
                leftAngles={leftAngles}
                rightAngles={rightAngles}
                repCount={repCount}
              />
            </>
          )}
        </div>
        {settings.showPanel && (
          <AnglePanel title="右側" angles={rightAngles} visualAlert={settings.visualAlert} ranges={settings} />
        )}
      </main>

      <div className="px-8 py-4 flex items-center justify-between gap-4 border-t border-stone-200 bg-amber-50 shrink-0">
        <button
          onClick={() => { setIsActive(false); setPage('home'); }}
          className="flex items-center gap-2 px-6 py-4 rounded-xl bg-stone-200 text-stone-800 hover:bg-stone-300 font-semibold text-xl transition-all"
        >
          <ArrowLeft className="w-6 h-6" />返回目錄
        </button>
        <button
          onClick={resetFitnessCounter}
          className="px-6 py-4 rounded-xl bg-stone-200 text-stone-800 hover:bg-stone-300 font-semibold text-xl transition-all"
        >
          歸零
        </button>
        <button
          onClick={() => saveSession(page === 'elderly' ? 'elderly' : 'fitness')}
          disabled={saveStatus === 'saving'}
          className={`px-6 py-4 rounded-xl font-semibold text-xl transition-all ${
            saveStatus === 'saved'  ? 'bg-emerald-500 text-white' :
            saveStatus === 'error'  ? 'bg-red-500/20 text-red-600 border border-red-400' :
            saveStatus === 'saving' ? 'bg-stone-300 text-stone-500 cursor-wait' :
            'bg-amber-600 text-white hover:bg-amber-500'
          }`}
        >
          {saveStatus === 'saving' ? '儲存中...' : saveStatus === 'saved' ? '✓ 已儲存' : saveStatus === 'error' ? '儲存失敗' : '儲存紀錄'}
        </button>
        <div className="flex items-center gap-2 text-stone-700 text-base">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p>所有影像處理均在本機進行，不會上傳至任何伺服器。</p>
        </div>
        <button
          onClick={toggleCamera}
          className={`flex items-center gap-3 px-8 py-4 rounded-xl font-bold text-xl transition-all duration-300 ${
            isActive
              ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20'
              : 'bg-amber-600 text-white hover:bg-amber-700 shadow-lg shadow-amber-500/20'
          }`}
        >
          {isActive ? <><CameraOff className="w-6 h-6" />停止追蹤</> : <><Camera className="w-6 h-6" />開始追蹤</>}
        </button>
      </div>
    </div>
  );

  // ── Shooting Training View ────────────────────────────────
  return (
    <div className="w-screen h-screen bg-amber-50 text-stone-900 font-sans flex flex-col overflow-hidden">
      <PersonBar person={selectedPerson} settings={settings} />

      <div className="border-b border-stone-200 bg-stone-100/50 px-8 py-4 flex items-center gap-6 shrink-0">
        <div className="flex items-center gap-3 flex-1 px-6 py-3 rounded-2xl bg-stone-200 border border-stone-300">
          <span className="text-stone-700 text-lg shrink-0">姿勢模式</span>
          <span className="text-stone-900 text-xl font-bold flex-1">{selectedMode}</span>
        </div>
        <div className={`px-8 py-3 rounded-2xl text-xl font-bold border-2 ${
          sessionType === '測驗'
            ? 'bg-amber-600/20 border-amber-500 text-amber-700'
            : 'bg-stone-200 border-stone-300 text-stone-600'
        }`}>
          {sessionType}
        </div>
      </div>

      <main className="flex-1 p-4 flex gap-4 min-h-0 relative">
        {settings.showPanel && (
          <AnglePanel title="左側" angles={leftAngles} visualAlert={settings.visualAlert} ranges={settings} />
        )}
        <div className="flex-1 relative">
          {permissionDenied ? (
            <ErrorExplainer />
          ) : (
            <PoseEstimation
              isActive={isActive}
              onPermissionDenied={handlePermissionDenied}
              onAnglesUpdate={handleAnglesUpdate}
              mirror={settings.mirror}
              linewidth={settings.linewidth}
              showJoints={settings.showJoints}
              emaEnabled={settings.emaEnabled}
              emaAlpha={settings.emaAlpha}
              skeletonColor={settings.skeletonColor}
              ghostLandmarks={selectedMode ? (GHOST_SKELETONS[selectedMode] ?? null) : null}
            />
          )}
        </div>
        {settings.showPanel && (
          <AnglePanel title="右側" angles={rightAngles} visualAlert={settings.visualAlert} ranges={settings} />
        )}
      </main>

      <div className="px-8 py-4 flex items-center justify-between gap-4 border-t border-stone-200 bg-amber-50 shrink-0">
        <button
          onClick={() => { setIsActive(false); setPage('home'); }}
          className="flex items-center gap-2 px-6 py-4 rounded-xl bg-stone-200 text-stone-800 hover:bg-stone-300 font-semibold text-xl transition-all"
        >
          <ArrowLeft className="w-6 h-6" />返回目錄
        </button>
        <button
          onClick={() => saveSession('shooting')}
          disabled={saveStatus === 'saving'}
          className={`px-6 py-4 rounded-xl font-semibold text-xl transition-all ${
            saveStatus === 'saved'  ? 'bg-emerald-500 text-white' :
            saveStatus === 'error'  ? 'bg-red-500/20 text-red-600 border border-red-400' :
            saveStatus === 'saving' ? 'bg-stone-300 text-stone-500 cursor-wait' :
            'bg-amber-600 text-white hover:bg-amber-500'
          }`}
        >
          {saveStatus === 'saving' ? '儲存中...' : saveStatus === 'saved' ? '✓ 已儲存' : saveStatus === 'error' ? '儲存失敗' : '儲存紀錄'}
        </button>
        <div className="flex items-center gap-2 text-stone-700 text-base">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p>所有影像處理均在本機進行，不會上傳至任何伺服器。</p>
        </div>
        <button
          onClick={toggleCamera}
          className={`flex items-center gap-3 px-8 py-4 rounded-xl font-bold text-xl transition-all duration-300 ${
            isActive
              ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20'
              : 'bg-amber-600 text-white hover:bg-amber-700 shadow-lg shadow-amber-500/20'
          }`}
        >
          {isActive ? (
            <><CameraOff className="w-6 h-6" />停止追蹤</>
          ) : (
            <><Camera className="w-6 h-6" />開始追蹤</>
          )}
        </button>
      </div>
    </div>
  );
}
