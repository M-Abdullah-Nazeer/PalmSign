'use client';

import {
  Download,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

type SignatureGeneratorProps = {
  simulated: boolean;
  creaseImage: string | null;
  onGenerated?: (signatureImage: string | null) => void;
};

type SignatureStyle = 'clean' | 'bold' | 'fine';

const STYLE_SETTINGS: Record<
  SignatureStyle,
  {
    threshold: number;
    lineWidth: number;
    opacity: number;
  }
> = {
  clean: {
    threshold: 120,
    lineWidth: 2,
    opacity: 0.9,
  },
  bold: {
    threshold: 150,
    lineWidth: 3,
    opacity: 1,
  },
  fine: {
    threshold: 95,
    lineWidth: 1,
    opacity: 0.78,
  },
};

function generateSignatureImage(
  source: string,
  style: SignatureStyle,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement('canvas');

      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;

      const context = canvas.getContext('2d', {
        willReadFrequently: true,
      });

      if (!context) {
        reject(new Error('Canvas is not available.'));
        return;
      }

      context.clearRect(
        0,
        0,
        canvas.width,
        canvas.height,
      );

      context.drawImage(image, 0, 0);

      const imageData = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      );

      const pixels = imageData.data;
      const settings = STYLE_SETTINGS[style];

      /*
       * Convert the extracted crease image into a cleaner
       * monochrome transparent signature.
       *
       * We keep only dark pixels and discard the original
       * background/skin information.
       */
    
for (let index = 0; index < pixels.length; index += 4) {
  const red = pixels[index];
  const green = pixels[index + 1];
  const blue = pixels[index + 2];
  const alpha = pixels[index + 3];

  if (alpha === 0) {
    continue;
  }

  const luminance =
    red * 0.299 +
    green * 0.587 +
    blue * 0.114;

  // Preserve the transparent background created by the
  // crease extractor and apply the selected signature style.
  const visibility = Math.max(
    0,
    Math.min(1, (luminance + 1) / 256),
  );

  pixels[index] = 15;
  pixels[index + 1] = 23;
  pixels[index + 2] = 42;

  pixels[index + 3] = Math.round(
    alpha * settings.opacity * visibility,
  );
}

      context.putImageData(imageData, 0, 0);

      resolve(canvas.toDataURL('image/png'));
    };

    image.onerror = () => {
      reject(new Error('Could not load crease image.'));
    };

    image.src = source;
  });
}

export function SignatureGenerator({
  simulated,
  creaseImage,
  onGenerated,
}: SignatureGeneratorProps) {
  const [style, setStyle] =
    useState<SignatureStyle>('clean');

  const [signatureImage, setSignatureImage] =
    useState<string | null>(null);

  const [generating, setGenerating] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const generate = useCallback(async () => {
  if (!creaseImage) {
    setSignatureImage(null);
    setError(null);
    onGeneratedRef.current?.(null);
    return;
  }

  setGenerating(true);
  setError(null);

  try {
    const generated = await generateSignatureImage(
      creaseImage,
      style,
    );

    setSignatureImage(generated);
    onGeneratedRef.current?.(generated);
  } catch {
    setSignatureImage(null);
    onGeneratedRef.current?.(null);

    setError(
      'Signature generation failed. Please extract the palm pattern again.',
    );
  } finally {
    setGenerating(false);
  }
}, [creaseImage, style]);

const onGeneratedRef = useRef(onGenerated);

useEffect(() => {
  onGeneratedRef.current = onGenerated;
}, [onGenerated]);

  // useEffect(() => {
  //   void generate();
  // }, [generate]);

  const downloadGeneratedSignature = () => {
    if (!signatureImage) {
      return;
    }

    const link = document.createElement('a');

    link.href = signatureImage;
    link.download = `palm-signature-${Date.now()}.png`;

    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <section
      aria-labelledby="signature-generation-heading"
      className="rounded-2xl border border-emerald-950/8 bg-white px-4 py-4"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-teal-700"
        >
          <Sparkles size={17} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2
              id="signature-generation-heading"
              className="text-sm font-semibold text-emerald-950"
            >
              Signature generation
            </h2>
          </div>

          <p className="mt-1 text-xs text-emerald-950/50">
            {simulated
              ? 'Demo Mode — simulated palm pattern'
              : creaseImage
                ? 'Generated from extracted palm crease structure'
                : 'Waiting for extracted palm pattern'}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-950/45">
          Signature style
        </p>

        <div
          role="radiogroup"
          aria-label="Signature style"
          className="grid grid-cols-3 gap-2"
        >
          <button
            type="button"
            role="radio"
            aria-checked={style === 'clean'}
            onClick={() => setStyle('clean')}
            className={`min-h-10 rounded-xl border px-3 text-xs font-semibold transition ${
              style === 'clean'
                ? 'border-emerald-950 bg-emerald-950 text-white'
                : 'border-emerald-950/10 bg-white text-emerald-950 hover:bg-emerald-50'
            }`}
          >
            Clean
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={style === 'fine'}
            onClick={() => setStyle('fine')}
            className={`min-h-10 rounded-xl border px-3 text-xs font-semibold transition ${
              style === 'fine'
                ? 'border-emerald-950 bg-emerald-950 text-white'
                : 'border-emerald-950/10 bg-white text-emerald-950 hover:bg-emerald-50'
            }`}
          >
            Fine
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={style === 'bold'}
            onClick={() => setStyle('bold')}
            className={`min-h-10 rounded-xl border px-3 text-xs font-semibold transition ${
              style === 'bold'
                ? 'border-emerald-950 bg-emerald-950 text-white'
                : 'border-emerald-950/10 bg-white text-emerald-950 hover:bg-emerald-50'
            }`}
          >
            Bold
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-emerald-950/10 bg-slate-50">
        {signatureImage ? (
          <div className="flex min-h-48 items-center justify-center p-5">
            <img
              src={signatureImage}
              alt="Generated signature from extracted palm crease pattern"
              className="max-h-64 max-w-full object-contain"
            />
          </div>
        ) : (
          <div className="flex min-h-48 items-center justify-center p-6 text-center">
            <div>
              <Sparkles
                size={24}
                aria-hidden="true"
                className="mx-auto text-emerald-950/20"
              />

              <p className="mt-2 text-sm font-medium text-emerald-950/50">
                {generating
                  ? 'Generating signature…'
                  : 'Extract a palm pattern to generate your signature'}
              </p>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs leading-5 text-red-800"
        >
          {error}
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void generate()}
          disabled={!creaseImage || generating}
          aria-label="Regenerate signature"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-950/10 bg-white px-3 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw size={15} aria-hidden="true" />
          Regenerate
        </button>

        <button
          type="button"
          onClick={downloadGeneratedSignature}
          disabled={!signatureImage}
          aria-label="Download generated signature as PNG"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-950 px-3 text-xs font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Download size={15} aria-hidden="true" />
          Download PNG
        </button>
      </div>

      <p className="mt-3 text-[11px] leading-5 text-emerald-950/40">
        Experimental palm-pattern-generated digital graphic.
        This is not biometric authentication, identity
        verification, or a guarantee of uniqueness or legal
        validity.
      </p>
    </section>
  );
}
