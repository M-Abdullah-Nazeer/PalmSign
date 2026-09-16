'use client';

import { Leaf, Sparkles } from 'lucide-react';

export function Header({ onAccessibility }: { onAccessibility: () => void }) {
  return <header className="sticky top-0 z-40 border-b border-emerald-950/5 bg-[#f6faf8]/90 backdrop-blur-xl">
    <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
      <a href="#top" className="flex items-center gap-2.5" aria-label="Palm Sign home">
        <span className="grid size-9 place-items-center rounded-xl bg-emerald-950 text-white shadow-soft"><Leaf size={18}/></span>
        <span className="text-sm font-semibold tracking-tight">Palm Sign</span>
      </a>
      <div className="flex items-center gap-3 text-xs text-emerald-950/55">
        <span className="hidden items-center gap-1.5 sm:flex"><Sparkles size={14}/> Experimental graphic studio</span>
        <button onClick={onAccessibility} className="rounded-full border border-emerald-950/10 bg-white px-3 py-2 font-medium text-emerald-950 hover:bg-emerald-50" aria-label="Open accessibility controls">Accessibility</button>
      </div>
    </div>
  </header>;
}
