# Palm Sign

Palm Sign is a one-page Next.js + TypeScript + Tailwind application that turns MediaPipe Hand Landmarker geometry into an experimental signature-style digital graphic.

## Run

Requirements: Node.js 20.9+.

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## Build

```bash
npm run build
npm start
```

## Implementation notes

- Uses `navigator.mediaDevices.getUserMedia()` for live camera access.
- Uses `@mediapipe/tasks-vision` Hand Landmarker in VIDEO mode when the model can initialize.
- MediaPipe WASM and the Hand Landmarker model are loaded from their public CDNs at runtime.
- Real-time inference is scheduled with `requestAnimationFrame`; camera tracks and animation loops are cleaned up.
- No raw video, frames, or palm photographs are persisted.
- Browser LocalStorage stores generated signature history (the generated SVG plus style/output metadata) so history can be previewed and downloaded.
- Demo Mode uses synthetic normalized landmark geometry and is clearly labeled in the UI and history.
- Exports SVG, transparent PNG, and JPEG.
- Includes keyboard-friendly controls, ARIA labels, larger text, high contrast, reduced motion, and simplified mode.

## Important product language

Palm Sign deliberately does **not** claim legal validity, identity verification, biometric authentication, guaranteed uniqueness, or detailed palmprint reading. The generated result is an experimental palm-pattern-generated digital graphic, and acceptance depends on the organization or document where it is used.
