import React from 'react';
import { ShieldAlert, Chrome, Compass, MoveRight } from 'lucide-react';

export const ErrorExplainer: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center h-full max-w-2xl mx-auto p-8 text-center bg-zinc-900 rounded-2xl shadow-xl border border-zinc-800">
      <div className="bg-red-500/10 p-4 rounded-full mb-6">
        <ShieldAlert className="w-12 h-12 text-red-500" />
      </div>
      
      <h2 className="text-2xl font-bold text-white mb-4">Camera Access Required</h2>
      <p className="text-zinc-400 mb-8">
        We need access to your camera to detect your pose in real-time. Don't worry, all processing happens entirely on your device and no video is recorded or sent anywhere.
      </p>

      <div className="w-full text-left space-y-6">
        <h3 className="text-lg font-semibold text-white border-b border-zinc-800 pb-2">How to grant access:</h3>
        
        <div className="flex items-start gap-4">
          <Chrome className="w-6 h-6 text-zinc-400 shrink-0 mt-1" />
          <div>
            <h4 className="font-medium text-white">Google Chrome</h4>
            <p className="text-sm text-zinc-400 mt-1">
              Click the camera or lock icon in your address bar <MoveRight className="inline w-3 h-3 mx-1" /> Toggle "Camera" to ON <MoveRight className="inline w-3 h-3 mx-1" /> Reload the page
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div className="w-6 h-6 flex items-center justify-center shrink-0 mt-1">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6 text-zinc-400">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 21a9 9 0 01-9-9 9 9 0 019-9 9 9 0 019 9 9 9 0 01-9 9z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 15l-3-3" />
            </svg>
          </div>
          <div>
            <h4 className="font-medium text-white">Firefox</h4>
            <p className="text-sm text-zinc-400 mt-1">
              Click the camera icon with a red line in the address bar <MoveRight className="inline w-3 h-3 mx-1" /> Click "X" next to "Blocked Temporarily" <MoveRight className="inline w-3 h-3 mx-1" /> Reload and allow
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4">
          <Compass className="w-6 h-6 text-zinc-400 shrink-0 mt-1" />
          <div>
            <h4 className="font-medium text-white">Safari</h4>
            <p className="text-sm text-zinc-400 mt-1">
              Go to Safari Settings <MoveRight className="inline w-3 h-3 mx-1" /> Websites <MoveRight className="inline w-3 h-3 mx-1" /> Camera <MoveRight className="inline w-3 h-3 mx-1" /> Set this website to "Allow"
            </p>
          </div>
        </div>
      </div>
      
      <button 
        onClick={() => window.location.reload()}
        className="mt-8 px-6 py-3 bg-white text-black font-semibold rounded-lg hover:bg-zinc-200 transition-colors"
      >
        I've granted access, reload page
      </button>
    </div>
  );
};
