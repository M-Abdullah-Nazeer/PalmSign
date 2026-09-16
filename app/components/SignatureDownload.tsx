'use client';
import { Download, FileImage, FileType, ImageDown } from 'lucide-react';
import { downloadText, svgToBlob, downloadBlob } from '../lib/download';

type Props = { svg: string; disabled?: boolean };
export function SignatureDownload({ svg, disabled }: Props) {
  const downloadPng = async () => { try { downloadBlob(await svgToBlob(svg,'image/png',true),'palm-sign.png'); } catch {} };
  const downloadJpg = async () => { try { downloadBlob(await svgToBlob(svg,'image/jpeg',false),'palm-sign.jpg'); } catch {} };
  return <div className="rounded-[2rem] border border-emerald-950/10 bg-white p-5 shadow-soft"><div className="flex items-center gap-2"><Download size={17} className="text-teal"/><h2 className="font-semibold">Export</h2></div><p className="mt-1 text-xs leading-5 text-emerald-950/50">Downloads are generated in your browser. Nothing is uploaded.</p><div className="mt-4 grid gap-2 sm:grid-cols-3"><button disabled={disabled} onClick={downloadPng} className="flex items-center justify-center gap-2 rounded-xl bg-emerald-950 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"><ImageDown size={16}/> PNG</button><button disabled={disabled} onClick={()=>downloadText(svg,'palm-sign.svg')} className="flex items-center justify-center gap-2 rounded-xl border border-emerald-950/10 px-4 py-3 text-sm font-semibold disabled:opacity-40"><FileType size={16}/> SVG</button><button disabled={disabled} onClick={downloadJpg} className="flex items-center justify-center gap-2 rounded-xl border border-emerald-950/10 px-4 py-3 text-sm font-semibold disabled:opacity-40"><FileImage size={16}/> JPEG</button></div></div>;
}
