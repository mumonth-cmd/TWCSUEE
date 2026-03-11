import { useState, useCallback, useRef, useEffect } from 'react';
import { Camera, CameraOff, AlertCircle, User, Dumbbell, Target, Heart, ChevronRight, ArrowLeft } from 'lucide-react';
import { PoseEstimation } from './components/PoseEstimation';
import { ErrorExplainer } from './components/ErrorExplainer';
import type { Angles } from './components/PoseEstimation';

type Page = 'home' | 'shooting' | 'fitness' | 'elderly';

const MENU_ITEMS: { page: Page; icon: React.ReactNode; title: string; desc: string; available: boolean }[] = [
  {
    page: 'fitness',
    icon: <Dumbbell className="w-14 h-14" />,
    title: '基礎體能訓練',
    desc: '核心肌群、柔軟度、耐力訓練即時姿態分析',
    available: false,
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
    available: false,
  },
];

function HomePage({ onSelect, selectedPerson, onPersonChange, selectedMode, onModeChange, sessionType, onSessionTypeChange }: {
  onSelect: (page: Page) => void;
  selectedPerson: typeof mockDatabase[0];
  onPersonChange: (p: typeof mockDatabase[0]) => void;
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

  const matched = mockDatabase.find(p => p.cardNo === cardInput.trim());

  useEffect(() => {
    if (matched) onPersonChange(matched);
  }, [matched]);

  useEffect(() => { setPickedPage(null); setHomeStep('select'); }, [cardInput]);

  const canEnter = !!matched && !!selectedMode;

  // ── 畫面 A：卡號 + 訓練目錄 ──────────────────────────────
  if (homeStep === 'select') return (
    <div className="w-screen h-screen bg-amber-50 text-stone-900 font-sans flex flex-col overflow-hidden">
      <header className="border-b border-stone-200 bg-gradient-to-r from-amber-50 via-stone-50 to-amber-50 px-10 py-6 shrink-0">
        <h1 className="text-5xl font-bold tracking-tight bg-gradient-to-r from-amber-200 to-orange-300 bg-clip-text text-transparent">MotionTrack</h1>
        <p className="text-stone-700 text-xl mt-1">即時姿態分析訓練系統</p>
      </header>

      <div className="flex-1 flex flex-col overflow-y-auto">
        {/* Step 1: Card Input */}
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

        {/* Step 2: Menu */}
        <main className="flex-1 flex flex-col gap-5 px-10 py-8 justify-center">
          <p className="text-stone-700 text-lg">② 選擇訓練項目</p>
          {MENU_ITEMS.map(({ page, icon, title, desc, available }) => (
            <button
              key={page}
              onClick={() => {
                if (!available || !matched) return;
                setPickedPage(page);
                if (page === 'shooting') setHomeStep('configure');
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

  // ── 畫面 B：姿勢模式 + 練習/測驗 ──────────────────────────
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
          <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-amber-200 to-orange-300 bg-clip-text text-transparent">射擊姿勢訓練</h1>
          {matched && <p className="text-stone-700 text-lg mt-0.5">{matched.name}・{matched.instructor}</p>}
        </div>
      </header>

      <div className="flex-1 flex flex-col overflow-y-auto px-10 py-8 gap-8">
        {/* Mode Selection */}
        <div>
          <p className="text-stone-700 text-lg mb-4">選擇姿勢模式</p>
          <div className="flex flex-col gap-3">
            {SHOOTING_MODES.map(({ id }) => (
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

        {/* Session Type */}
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

      {/* Confirm */}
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

const mockDatabase = [
  { id: 'A001', name: '張三',   cardNo: '0598037994', instructor: '王教官' },
  { id: 'A002', name: '李四',   cardNo: '0612345678', instructor: '陳教官' },
  { id: 'A003', name: '王五',   cardNo: '0723456789', instructor: '王教官' },
  { id: 'A004', name: '陳小明', cardNo: '0834567890', instructor: '林教官' },
];

const SHOOTING_MODES = [
  { id: '立射側面', icon: '🎯' },
  { id: '立射頭部', icon: '🎯' },
  { id: '跪射側面', icon: '🎯' },
  { id: '跪射頭部', icon: '🎯' },
  { id: '臥射',     icon: '🎯' },
];


function AnglePanel({ title, angles }: { title: string; angles: Angles | null }) {
  const items = [
    { label: '肩角', value: angles?.shoulder },
    { label: '肘角', value: angles?.elbow },
    { label: '髖角', value: angles?.hip },
    { label: '膝角', value: angles?.knee },
    { label: '踝角', value: angles?.ankle },
  ];

  return (
    <div className="w-36 bg-stone-100 border-2 border-stone-900 rounded-2xl p-4 flex flex-col gap-5 self-stretch justify-center">
      <h3 className="text-stone-600 text-xl font-semibold text-center border-b border-stone-300 pb-3">{title}</h3>
      {items.map(({ label, value }) => (
        <div key={label} className="flex flex-col items-center gap-1 border-2 border-stone-900 rounded-xl py-2">
          <span className="text-stone-700 text-base">{label}</span>
          <span className="text-stone-900 font-mono text-3xl font-bold">
            {value != null ? `${value}°` : '--'}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [isActive, setIsActive] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(mockDatabase[0]);
  const [selectedMode, setSelectedMode] = useState<string | null>(null);
const [sessionType, setSessionType] = useState<'練習' | '測驗'>('練習');
  const [leftAngles, setLeftAngles] = useState<Angles | null>(null);
  const [rightAngles, setRightAngles] = useState<Angles | null>(null);

  const toggleCamera = useCallback(() => {
    if (permissionDenied) setPermissionDenied(false);
    setIsActive(prev => !prev);
  }, [permissionDenied]);

  // Stable reference — prevents startWebcam from invalidating on every angle update
  const handlePermissionDenied = useCallback(() => {
    setPermissionDenied(true);
    setIsActive(false);
  }, []);

  const handleAnglesUpdate = useCallback((left: Angles | null, right: Angles | null) => {
    setLeftAngles(left);
    setRightAngles(right);
  }, []);

  if (page === 'home') return (
    <HomePage
      onSelect={setPage}
      selectedPerson={selectedPerson}
      onPersonChange={setSelectedPerson}
      selectedMode={selectedMode}
      onModeChange={setSelectedMode}
      sessionType={sessionType}
      onSessionTypeChange={setSessionType}
    />
  );

  return (
    <div className="w-screen h-screen bg-amber-50 text-stone-900 font-sans flex flex-col overflow-hidden">

      {/* Layer 1: Person Info */}
      <div className="border-b border-stone-200 bg-amber-50 px-8 py-4 flex items-center gap-6 shrink-0 flex-wrap">
        <User className="w-7 h-7 text-amber-400 shrink-0" />
        <div className="flex items-center gap-2">
          <span className="text-stone-700 text-lg">姓名</span>
          <span className="text-stone-900 font-bold text-2xl">{selectedPerson.name}</span>
        </div>
        <div className="w-px h-6 bg-stone-300" />
        <div className="flex items-center gap-2">
          <span className="text-stone-700 text-lg">編號</span>
          <span className="text-amber-400 font-mono font-bold text-2xl">{selectedPerson.id}</span>
        </div>
        <div className="w-px h-6 bg-stone-300" />
        <div className="flex items-center gap-2">
          <span className="text-stone-700 text-lg">卡號</span>
          <span className="text-emerald-400 font-mono font-bold text-2xl">{selectedPerson.cardNo}</span>
        </div>
        <div className="w-px h-6 bg-stone-300" />
        <div className="flex items-center gap-2">
          <span className="text-stone-700 text-lg">教官</span>
          <span className="text-amber-400 font-bold text-2xl">{selectedPerson.instructor}</span>
        </div>
      </div>

      {/* Layer 2: Mode & Session Type — read-only display */}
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

      {/* Main: Left Angles | Camera | Right Angles */}
      <main className="flex-1 p-4 flex gap-4 min-h-0 relative">
        <AnglePanel title="左側" angles={leftAngles} />

        <div className="flex-1 relative">
          {permissionDenied ? (
            <ErrorExplainer />
          ) : (
            <PoseEstimation
              isActive={isActive}
              onPermissionDenied={handlePermissionDenied}
              onAnglesUpdate={handleAnglesUpdate}
            />
          )}
        </div>

        <AnglePanel title="右側" angles={rightAngles} />
      </main>

      {/* Footer */}
      <div className="px-8 py-4 flex items-center justify-between gap-4 border-t border-stone-200 bg-amber-50 shrink-0">
        <button
          onClick={() => { setIsActive(false); setPage('home'); }}
          className="flex items-center gap-2 px-6 py-4 rounded-xl bg-stone-200 text-stone-800 hover:bg-stone-300 font-semibold text-xl transition-all"
        >
          <ArrowLeft className="w-6 h-6" />返回目錄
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
