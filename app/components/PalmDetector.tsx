'use client';

import { useEffect, useRef } from 'react';
import type { DetectionStatus, Point3D } from '../lib/types';

type Props = {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onStatus: (status: DetectionStatus) => void;
  onLandmarks: (points: Point3D[]) => void;
  onError: (message: string) => void;
};

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';

export function PalmDetector({
  videoRef,
  onStatus,
  onLandmarks,
  onError,
}: Props) {
  const detectorRef = useRef<import('@mediapipe/tasks-vision').HandLandmarker | null>(null);
  const frameRef = useRef<number | null>(null);
  const mountedRef = useRef(false);
  const lastVideoTimeRef = useRef(-1);

  // Keep the latest callbacks without restarting model initialization.
  const callbacksRef = useRef({ onStatus, onLandmarks, onError });
  callbacksRef.current = { onStatus, onLandmarks, onError };

  useEffect(() => {
    let cancelled = false;
    let localDetector: import('@mediapipe/tasks-vision').HandLandmarker | null = null;

    mountedRef.current = true;
    callbacksRef.current.onStatus('initializing');

    const initialize = async () => {
      try {
        const { FilesetResolver, HandLandmarker } = await import(
          '@mediapipe/tasks-vision'
        );

        if (cancelled) return;

        const vision = await FilesetResolver.forVisionTasks(WASM_URL);

        if (cancelled) return;

        localDetector = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });

        if (cancelled) {
          localDetector.close();
          localDetector = null;
          return;
        }

        detectorRef.current = localDetector;
        callbacksRef.current.onStatus('ready');
      } catch (error) {
        if (cancelled) return;
        const message =
          error instanceof Error
            ? error.message
            : 'Hand model could not be initialized.';
        callbacksRef.current.onError(message);
        callbacksRef.current.onStatus('error');
      }
    };

    void initialize();

    return () => {
      cancelled = true;
      mountedRef.current = false;

      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }

      const detector = detectorRef.current ?? localDetector;
      detectorRef.current = null;
      localDetector = null;

      try {
        detector?.close();
      } catch {
        // Ignore errors while disposing an already-closed detector.
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const detectFrame = () => {
      if (cancelled || !mountedRef.current) return;

      const video = videoRef.current;
      const detector = detectorRef.current;

      if (
        video &&
        detector &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        video.currentTime !== lastVideoTimeRef.current
      ) {
        try {
          const result = detector.detectForVideo(video, performance.now());
          lastVideoTimeRef.current = video.currentTime;

          if (result.landmarks.length > 0) {
            const points: Point3D[] = result.landmarks[0].map((point) => ({
              x: point.x,
              y: point.y,
              z: point.z,
            }));

            callbacksRef.current.onLandmarks(points);
            callbacksRef.current.onStatus('detected');
          } else {
            callbacksRef.current.onLandmarks([]);
            callbacksRef.current.onStatus('detecting');
          }
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Hand detection failed.';
          callbacksRef.current.onError(message);
        }
      }

      if (!cancelled && mountedRef.current) {
        frameRef.current = requestAnimationFrame(detectFrame);
      }
    };

    frameRef.current = requestAnimationFrame(detectFrame);

    return () => {
      cancelled = true;
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [videoRef]);

  return null;
}
