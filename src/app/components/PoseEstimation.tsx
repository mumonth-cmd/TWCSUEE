import React, { useEffect, useRef, useState, useCallback } from 'react';
import { PoseLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import { CameraOff, Loader2 } from 'lucide-react';

export interface Angles {
  shoulder: number;
  elbow: number;
  hip: number;
  knee: number;
  ankle: number;
}

interface PoseEstimationProps {
  onPermissionDenied: () => void;
  isActive: boolean;
  onAnglesUpdate: (left: Angles | null, right: Angles | null) => void;
}

export const PoseEstimation: React.FC<PoseEstimationProps> = ({
  onPermissionDenied,
  isActive,
  onAnglesUpdate,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [isModelLoading, setIsModelLoading] = useState(true);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const isActiveRef = useRef(isActive);
  // Latest landmarks snapshot — written by render loop, read by API interval
  const latestLandmarksRef = useRef<Array<{ x: number; y: number; z: number }> | null>(null);
  const smoothedLandmarksRef = useRef<Array<{ x: number; y: number; z: number; visibility: number }> | null>(null);
  const pendingRequestRef = useRef<boolean>(false);
  const onAnglesUpdateRef = useRef(onAnglesUpdate);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    onAnglesUpdateRef.current = onAnglesUpdate;
  }, [onAnglesUpdate]);

  // Suppress harmless MediaPipe WebGL warnings
  useEffect(() => {
    const originalWarn = console.warn;
    console.warn = (...args) => {
      const msg = args.map(String).join(' ').toLowerCase();
      if (
        msg.includes('mediapipe') ||
        msg.includes('webgl') ||
        msg.includes('gl context') ||
        msg.includes('wasm') ||
        msg.includes('multiple gl contexts') ||
        msg.includes('webglcontext') ||
        msg.includes('created webgl context')
      ) return;
      originalWarn(...args);
    };
    return () => { console.warn = originalWarn; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const initializePoseLandmarker = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
        });
        if (isMounted) {
          landmarkerRef.current = landmarker;
          setIsModelLoading(false);
        } else {
          landmarker.close();
        }
      } catch (err) {
        console.error("Failed to load PoseLandmarker:", err);
      }
    };
    initializePoseLandmarker();
    return () => {
      isMounted = false;
      if (landmarkerRef.current) landmarkerRef.current.close();
    };
  }, []);

  const renderLoop = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !landmarkerRef.current || !isActiveRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (video.readyState >= 2 && video.currentTime > 0) {
      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const startTimeMs = performance.now();
      const results = landmarkerRef.current.detectForVideo(video, startTimeMs);

      if (results.landmarks && results.landmarks.length > 0) {
        const raw = results.landmarks[0];
        const ALPHA = 0.4; // 0=最平滑, 1=無平滑

        // EMA 平滑：第一幀直接採用，之後混合新舊座標
        if (!smoothedLandmarksRef.current || smoothedLandmarksRef.current.length !== raw.length) {
          smoothedLandmarksRef.current = raw.map(({ x, y, z, visibility }) => ({ x, y, z, visibility: visibility ?? 1 }));
        } else {
          for (let i = 0; i < raw.length; i++) {
            smoothedLandmarksRef.current[i].x = ALPHA * raw[i].x + (1 - ALPHA) * smoothedLandmarksRef.current[i].x;
            smoothedLandmarksRef.current[i].y = ALPHA * raw[i].y + (1 - ALPHA) * smoothedLandmarksRef.current[i].y;
            smoothedLandmarksRef.current[i].z = ALPHA * raw[i].z + (1 - ALPHA) * smoothedLandmarksRef.current[i].z;
            smoothedLandmarksRef.current[i].visibility = raw[i].visibility ?? 1;
          }
        }

        const lm = smoothedLandmarksRef.current;
        const drawingUtils = new DrawingUtils(ctx);

        // Draw skeleton
        drawingUtils.drawConnectors(lm, PoseLandmarker.POSE_CONNECTIONS, {
          color: '#fde68a',
          lineWidth: 4,
        });

        // Draw keypoints
        for (const landmark of lm) {
          const x = landmark.x * canvas.width;
          const y = landmark.y * canvas.height;
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, 2 * Math.PI);
          ctx.fillStyle = '#f97316';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#fde68a';
          ctx.stroke();
        }

        // Store smoothed landmarks for the API interval
        latestLandmarksRef.current = lm.map(({ x, y, z }) => ({ x, y, z }));
      } else {
        smoothedLandmarksRef.current = null;
        latestLandmarksRef.current = null;
      }

      ctx.restore();
    }

    if (isActiveRef.current) {
      animationFrameRef.current = requestAnimationFrame(renderLoop);
    }
  }, []);

  const startWebcam = useCallback(async () => {
    if (!videoRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720, facingMode: "user" },
      });
      videoRef.current.srcObject = stream;
      streamRef.current = stream;
      videoRef.current.onplay = () => {
        if (animationFrameRef.current === null) {
          animationFrameRef.current = requestAnimationFrame(renderLoop);
        }
      };
    } catch (err) {
      console.error("Camera access denied or error:", err);
      onPermissionDenied();
    }
  }, [onPermissionDenied, renderLoop]);

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isActive && !isModelLoading) {
      startWebcam();
    } else {
      stopWebcam();
    }
    return () => stopWebcam();
  }, [isActive, isModelLoading, startWebcam, stopWebcam]);

  // Separate interval — completely decoupled from the render loop
  // Sends latest landmarks to backend every 100ms without touching the canvas
  useEffect(() => {
    const intervalId = setInterval(async () => {
      if (!latestLandmarksRef.current || pendingRequestRef.current) return;
      pendingRequestRef.current = true;
      try {
        const res = await fetch('/api/angles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ landmarks: latestLandmarksRef.current }),
        });
        const data = await res.json();
        onAnglesUpdateRef.current(data.left ?? null, data.right ?? null);
      } catch {
        // Backend unavailable — silently ignore
      } finally {
        pendingRequestRef.current = false;
      }
    }, 100);

    return () => clearInterval(intervalId);
  }, []);

  return (
    <div className="relative w-full h-full bg-stone-950 rounded-2xl overflow-hidden flex items-center justify-center border border-stone-800 shadow-2xl">
      {isModelLoading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-stone-950/90 backdrop-blur-sm z-20">
          <Loader2 className="w-12 h-12 text-white animate-spin mb-4" />
          <p className="text-stone-300 font-medium tracking-wide">載入 AI 姿態辨識模型中...</p>
        </div>
      )}

      {!isActive && !isModelLoading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-stone-900 z-10 text-stone-500">
          <CameraOff className="w-16 h-16 mb-4 opacity-50" />
          <p className="font-medium text-lg text-white">鏡頭已關閉</p>
          <p className="text-sm mt-2 max-w-sm text-center">點擊「開始追蹤」按鈕以啟動單人姿態偵測。</p>
        </div>
      )}

      <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-cover -scale-x-100 opacity-60 pointer-events-none"
          autoPlay
          playsInline
          muted
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none z-10"
        />
      </div>
    </div>
  );
};
