'use client';

import { useEffect, useRef } from 'react';
import type { DetectionStatus, Point3D } from '../lib/types';

type Props = { onStatus: (status: DetectionStatus) => void; onLandmarks: (points: Point3D[]) => void; onError: (message: string) => void };

const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';

export function PalmDetector({ onStatus, onLandmarks, onError }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const detectorRef = useRef<import('@mediapipe/tasks-vision').HandLandmarker | null>(null);
  const frameRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const lastVideoTime = useRef(-1);
  const onStatusRef = useRef(onStatus); const onLandmarksRef = useRef(onLandmarks); const onErrorRef = useRef(onError);
  onStatusRef.current = onStatus; onLandmarksRef.current = onLandmarks; onErrorRef.current = onError;

  useEffect(() => {
    const init = async () => {
      onStatusRef.current('initializing');
      try {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks(WASM);
        detectorRef.current = await HandLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .55, minHandPresenceConfidence: .55, minTrackingConfidence: .55 });
        onStatusRef.current('ready');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Hand model could not be initialized.';
        onErrorRef.current(message); onStatusRef.current('error');
      }
    };
    void init();
    return () => { activeRef.current = false; if (frameRef.current) cancelAnimationFrame(frameRef.current); detectorRef.current?.close(); detectorRef.current = null; };
  }, []);

  useEffect(() => {
    const loop = () => {
      const video = videoRef.current; const detector = detectorRef.current;
      if (video && detector && video.readyState >= 2 && video.currentTime !== lastVideoTime.current) {
        try {
          const result = detector.detectForVideo(video, performance.now());
          lastVideoTime.current = video.currentTime;
          if (result.landmarks.length) {
            const points = result.landmarks[0].map((p) => ({ x: p.x, y: p.y, z: p.z }));
            onLandmarksRef.current(points); onStatusRef.current('detected');
          } else { onLandmarksRef.current([]); onStatusRef.current('detecting'); }
        } catch (error) { onErrorRef.current(error instanceof Error ? error.message : 'Detection failed.'); }
      }
      frameRef.current = requestAnimationFrame(loop);
    };
    activeRef.current = true; frameRef.current = requestAnimationFrame(loop);
    return () => { activeRef.current = false; if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, []);

  // This component owns the detector loop; expose its internal video attachment through a DOM query.
  useEffect(() => {
    const sync = () => { const video = document.querySelector<HTMLVideoElement>('[data-palm-video]'); if (video && videoRef.current !== video) videoRef.current = video; };
    const id = window.setInterval(sync, 500); sync(); return () => window.clearInterval(id);
  }, []);

  return null;
}
