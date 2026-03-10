import { useState, useCallback } from 'react';
import { Camera, CameraOff, AlertCircle, User } from 'lucide-react';
import { PoseEstimation } from './components/PoseEstimation';
import { ErrorExplainer } from './components/ErrorExplainer';
import type { Angles } from './components/PoseEstimation';

const mockDatabase = [
  { id: 'A001', name: '張三' },
  { id: 'A002', name: '李四' },
  { id: 'A003', name: '王五' },
  { id: 'A004', name: '陳小明' },
];

const SHOOTING_MODES = ['立射側面', '立射頭部', '跪射側面', '跪射頭部', '臥射'];

function AnglePanel({ title, angles }: { title: string; angles: Angles | null }) {
  const items = [
    { label: '肩角', value: angles?.shoulder },
    { label: '肘角', value: angles?.elbow },
    { label: '髖角', value: angles?.hip },
    { label: '膝角', value: angles?.knee },
    { label: '踝角', value: angles?.ankle },
  ];

  return (
    <div className="w-44 bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex flex-col gap-3 self-start mt-2">
      <h3 className="text-zinc-300 text-sm font-semibold text-center border-b border-zinc-700 pb-2">{title}</h3>
      {items.map(({ label, value }) => (
        <div key={label} className="flex justify-between items-center px-1">
          <span className="text-zinc-500 text-sm">{label}</span>
          <span className="text-white font-mono text-base font-bold">
            {value != null ? `${value}°` : '--'}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [isActive, setIsActive] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(mockDatabase[0]);
  const [selectedMode, setSelectedMode] = useState<string | null>(null);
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

  return (
    <div className="min-h-screen bg-black text-white font-sans flex flex-col">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-950 px-6 py-4 flex items-center justify-between z-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-500/20 text-indigo-400 rounded-xl flex items-center justify-center">
            <Camera className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white leading-tight">MotionTrack</h1>
            <p className="text-xs text-zinc-400 font-medium">Real-time Pose Estimation</p>
          </div>
        </div>
        <button
          onClick={toggleCamera}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold transition-all duration-300 ${
            isActive
              ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20'
              : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-500/20'
          }`}
        >
          {isActive ? (
            <><CameraOff className="w-5 h-5" />停止追蹤</>
          ) : (
            <><Camera className="w-5 h-5" />開始追蹤</>
          )}
        </button>
      </header>

      {/* Layer 1: Person Name & ID */}
      <div className="border-b border-zinc-800 bg-zinc-950 px-6 py-3 flex items-center gap-6">
        <User className="w-5 h-5 text-indigo-400 shrink-0" />
        <div className="flex items-center gap-2">
          <span className="text-zinc-400 text-sm">姓名</span>
          <span className="text-white font-bold text-lg">{selectedPerson.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-zinc-400 text-sm">編號</span>
          <span className="text-indigo-400 font-mono font-bold text-lg">{selectedPerson.id}</span>
        </div>
        <select
          className="ml-auto bg-zinc-800 text-white text-sm rounded-lg px-3 py-1.5 border border-zinc-700 cursor-pointer"
          value={selectedPerson.id}
          onChange={e => {
            const found = mockDatabase.find(p => p.id === e.target.value);
            if (found) setSelectedPerson(found);
          }}
        >
          {mockDatabase.map(p => (
            <option key={p.id} value={p.id}>{p.id} — {p.name}</option>
          ))}
        </select>
      </div>

      {/* Layer 2: Shooting Mode Buttons */}
      <div className="border-b border-zinc-800 bg-zinc-900/50 px-6 py-3 flex items-center gap-3">
        {SHOOTING_MODES.map(mode => (
          <button
            key={mode}
            onClick={() => setSelectedMode(prev => prev === mode ? null : mode)}
            className={`px-5 py-2 rounded-lg font-medium text-sm transition-all duration-200 ${
              selectedMode === mode
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 ring-2 ring-indigo-400'
                : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* Main: Left Angles | Camera | Right Angles */}
      <main className="flex-1 p-4 flex gap-4">
        <AnglePanel title="左側角度" angles={leftAngles} />

        <div className="flex-1 min-h-[500px] relative">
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

        <AnglePanel title="右側角度" angles={rightAngles} />
      </main>

      {/* Footer */}
      <div className="px-6 pb-4 flex items-center justify-center gap-2 text-zinc-600 text-xs">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <p>所有影像處理均在本機進行，不會上傳至任何伺服器。</p>
      </div>
    </div>
  );
}
