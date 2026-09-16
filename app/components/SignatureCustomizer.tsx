'use client';
import type { SignatureOptions, SignatureStyle } from '../lib/types';
import { Palette, RotateCw, Scaling, SlidersHorizontal, Sparkles } from 'lucide-react';

type Props = { options: SignatureOptions; setOptions: (next: SignatureOptions) => void };
const styles: { id: SignatureStyle; name: string; desc: string }[] = [
  { id: 'flow', name: 'Flow', desc: 'Expressive strokes' }, { id: 'contour', name: 'Contour', desc: 'Layered lines' }, { id: 'orbit', name: 'Orbit', desc: 'Airy halo' }, { id: 'minimal', name: 'Minimal', desc: 'Quiet monoline' },
];
const colors = ['#10241f','#0f766e','#1d4ed8','#7c3aed','#be123c','#b45309'];
export function SignatureCustomizer({ options, setOptions }: Props) {
  return <div className="space-y-6">
    <div><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-emerald-950/50"><Sparkles size={14}/> Style</div><div className="grid grid-cols-2 gap-2">{styles.map((s) => <button key={s.id} onClick={() => setOptions({...options,style:s.id})} className={`rounded-2xl border p-3 text-left transition ${options.style===s.id?'border-teal bg-emerald-50':'border-emerald-950/10 bg-white hover:bg-emerald-50/60'}`} aria-pressed={options.style===s.id}><p className="text-sm font-semibold">{s.name}</p><p className="mt-1 text-xs text-emerald-950/50">{s.desc}</p></button>)}</div></div>
    <div><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-emerald-950/50"><Palette size={14}/> Ink</div><div className="flex flex-wrap gap-2">{colors.map((c)=><button key={c} onClick={()=>setOptions({...options,color:c})} className={`size-9 rounded-full border-2 ${options.color===c?'border-emerald-950 ring-2 ring-emerald-100':'border-white shadow-sm'}`} style={{backgroundColor:c}} aria-label={`Use ink color ${c}`} aria-pressed={options.color===c}/>)}</div></div>
    <Slider label="Stroke width" icon={<SlidersHorizontal size={14}/>} value={options.strokeWidth} min={1} max={8} step={.5} display={`${options.strokeWidth.toFixed(1)} px`} onChange={(v)=>setOptions({...options,strokeWidth:v})}/>
    <Slider label="Scale" icon={<Scaling size={14}/>} value={options.scale} min={.65} max={1.45} step={.05} display={`${Math.round(options.scale*100)}%`} onChange={(v)=>setOptions({...options,scale:v})}/>
    <Slider label="Rotation" icon={<RotateCw size={14}/>} value={options.rotation} min={-25} max={25} step={1} display={`${options.rotation}°`} onChange={(v)=>setOptions({...options,rotation:v})}/>
    <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-emerald-950/10 bg-white px-4 py-3"><span><span className="block text-sm font-semibold">Transparent background</span><span className="mt-1 block text-xs text-emerald-950/50">Best for documents and overlays.</span></span><input type="checkbox" checked={options.transparent} onChange={(e)=>setOptions({...options,transparent:e.target.checked})} className="size-5 accent-emerald-700"/></label>
  </div>;
}
function Slider({label,icon,value,min,max,step,display,onChange}:{label:string;icon:React.ReactNode;value:number;min:number;max:number;step:number;display:string;onChange:(v:number)=>void}) { return <label className="block"><span className="mb-2 flex items-center justify-between text-sm font-medium"><span className="flex items-center gap-2">{icon}{label}</span><span className="text-xs text-emerald-950/50">{display}</span></span><input className="range-input w-full" type="range" min={min} max={max} step={step} value={value} onChange={(e)=>onChange(Number(e.target.value))} aria-label={label}/></label>; }
