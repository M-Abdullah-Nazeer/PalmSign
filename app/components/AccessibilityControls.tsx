'use client';
import { Accessibility, Check, Eye, Minus, Plus, Minimize2, X } from 'lucide-react';

type Props = { open: boolean; onClose: () => void; largeText: boolean; highContrast: boolean; reducedMotion: boolean; simplified: boolean; set: (key: 'largeText' | 'highContrast' | 'reducedMotion' | 'simplified', value: boolean) => void };
export function AccessibilityControls({ open, onClose, largeText, highContrast, reducedMotion, simplified, set }: Props) {
  if (!open) return null;
  const options = [
    ['largeText', 'Larger text', largeText, Plus],
    ['highContrast', 'High contrast', highContrast, Eye],
    ['reducedMotion', 'Reduced motion', reducedMotion, Minimize2],
    ['simplified', 'Simplified mode', simplified, Accessibility],
  ] as const;
  return <div className="fixed inset-0 z-50 flex items-start justify-end bg-emerald-950/20 p-4 sm:p-6" role="dialog" aria-modal="true" aria-label="Accessibility controls" onClick={onClose}>
    <div className="w-full max-w-sm rounded-3xl border border-emerald-950/10 bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-teal">Display</p><h2 className="mt-1 text-lg font-semibold">Accessibility controls</h2></div><button onClick={onClose} className="rounded-full p-2 hover:bg-emerald-50" aria-label="Close"><X size={18}/></button></div>
      <div className="mt-5 space-y-2">{options.map(([key, label, active, Icon]) => <button key={key} onClick={() => set(key, !active)} className="flex w-full items-center justify-between rounded-2xl border border-emerald-950/8 px-4 py-3 text-left hover:bg-emerald-50" aria-pressed={active}><span className="flex items-center gap-3"><Icon size={17}/>{label}</span>{active && <Check size={17} className="text-teal"/>}</button>)}</div>
      <p className="mt-5 text-xs leading-5 text-emerald-950/55">These settings affect this browser session only. Reduced motion also respects your system preference.</p>
    </div>
  </div>;
}
