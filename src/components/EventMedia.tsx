import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Trash2, Upload, Sparkles, CheckCircle2 } from 'lucide-react';
import heroHackathonImg from '../assets/images/hero_campus_hackathon_1791441978441.jpg';
import aiRoboticsImg from '../assets/images/event_ai_robotics_1791441994898.jpg';
import designCulturalImg from '../assets/images/event_design_cultural_1791442006377.jpg';
import { EventCategory } from '../types';

interface EventMediaProps {
  category: EventCategory;
  imageKey?: 'hackathon' | 'robotics' | 'cultural';
  bannerUrl?: string;
  title: string;
  className?: string;
}

export const HERO_BANNER_SRC = heroHackathonImg;
export const AI_ROBOTICS_IMG = aiRoboticsImg;
export const DESIGN_CULTURAL_IMG = designCulturalImg;

export const EventMedia: React.FC<EventMediaProps> = ({
  category,
  imageKey,
  bannerUrl,
  title,
  className = 'h-44 w-full',
}) => {
  const [hasError, setHasError] = useState(false);

  const resolveImageSrc = (): string => {
    if (bannerUrl && bannerUrl.trim().length > 0 && !hasError) {
      return bannerUrl.trim();
    }
    if (imageKey === 'robotics') return aiRoboticsImg;
    if (imageKey === 'cultural') return designCulturalImg;
    if (imageKey === 'hackathon') return heroHackathonImg;

    switch (category) {
      case 'Robotics':
        return aiRoboticsImg;
      case 'Design':
      case 'Cultural':
        return designCulturalImg;
      case 'AI/ML':
      case 'Web Dev':
      case 'Cyber Security':
      default:
        return heroHackathonImg;
    }
  };

  return (
    <div className={`relative overflow-hidden bg-[#0b1120] ${className}`}>
      <img
        src={resolveImageSrc()}
        alt={`${title} — ${category} inter-college event`}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1120]/90 via-[#0b1120]/30 to-transparent" />
      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
        <span className="font-semibold tracking-wide text-amber-300 font-['Outfit']">{category}</span>
        <span aria-hidden="true" className="text-slate-400">·</span>
        <span className="font-mono tabular-nums text-slate-300 truncate max-w-[65%]">
          {bannerUrl && bannerUrl.trim().length > 0 ? 'Official Event Banner' : 'Verified Fest Host'}
        </span>
      </div>
    </div>
  );
};

interface EventBannerControlProps {
  title: string;
  college?: string;
  date?: string;
  category: EventCategory;
  bannerUrl: string;
  onChange: (newBannerUrl: string) => void;
  errorMessage?: string | null;
}

/**
 * Compresses & center-crops an uploaded event banner image into a 16:9 widescreen
 * JPEG Data URI (max ~960x540) so it persists cleanly in Firestore & backend storage.
 */
function resizeBannerFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WebP).'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Banner image must be smaller than 10 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected banner file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const targetWidth = 960;
        const targetHeight = 540;
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }

        const srcAspect = img.width / img.height;
        const dstAspect = targetWidth / targetHeight;

        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (srcAspect > dstAspect) {
          sw = img.height * dstAspect;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstAspect;
          sy = (img.height - sh) / 2;
        }

        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve(compressedDataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Generates a custom 960x540 widescreen event banner Data URI tailored to the
 * event's title, host college, category, and date.
 */
function generateCustomEventBannerDataUrl(
  title: string,
  college: string,
  category: EventCategory,
  date: string
): string {
  const width = 960;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const palettes: Record<EventCategory, [string, string, string]> = {
    'AI/ML': ['#0f172a', '#1e3a8a', '#38bdf8'],
    'Web Dev': ['#090d16', '#0f766e', '#2dd4bf'],
    'Cyber Security': ['#090d16', '#1e1b4b', '#818cf8'],
    Robotics: ['#0f172a', '#334155', '#f59e0b'],
    Design: ['#18181b', '#701a75', '#f472b6'],
    Cultural: ['#1c1917', '#7c2d12', '#fb923c'],
  };

  const [bgStart, bgEnd, accent] = palettes[category] || palettes['AI/ML'];

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, bgStart);
  grad.addColorStop(1, bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Architectural grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Accent glow circle
  const radial = ctx.createRadialGradient(width - 180, 140, 20, width - 180, 140, 260);
  radial.addColorStop(0, `${accent}44`);
  radial.addColorStop(1, 'transparent');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Top badge bar
  ctx.fillStyle = accent;
  ctx.fillRect(64, 68, 8, 28);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `INTER-COLLEGE ${category.toUpperCase()} EVENT · ${(college || 'HOST INSTITUTION').toUpperCase()}`,
    86,
    88
  );

  // Main Event Title (wrapped up to 3 lines)
  const cleanTitle = (title || `Inter-College ${category} Conclave & Hackathon`).trim();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';

  const words = cleanTitle.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > width - 140 && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);

  lines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line, 64, 175 + idx * 54);
  });

  // Footer strip
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(0, height - 96, width, 96);

  ctx.fillStyle = accent;
  ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`HOST: ${college || 'Verified College Campus'}`, 64, height - 42);

  ctx.fillStyle = '#cbd5e1';
  ctx.textAlign = 'right';
  ctx.fillText(`SCHEDULED: ${date || 'UPCOMING 2026'}`, width - 64, height - 42);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/jpeg', 0.85);
}

export const EventBannerControl: React.FC<EventBannerControlProps> = ({
  title,
  college = '',
  date = '',
  category,
  bannerUrl,
  onChange,
  errorMessage,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showUrlField, setShowUrlField] = useState(false);
  const [urlDraft, setUrlDraft] = useState(
    bannerUrl && !bannerUrl.startsWith('data:image/') ? bannerUrl : ''
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError(null);
    setIsProcessing(true);
    try {
      const dataUrl = await resizeBannerFileToDataUrl(file);
      onChange(dataUrl);
      setUrlDraft('');
      setShowUrlField(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not process banner image.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleGenerateCustomPoster = () => {
    setLocalError(null);
    const generated = generateCustomEventBannerDataUrl(title, college, category, date);
    if (generated) {
      onChange(generated);
      setShowUrlField(false);
    }
  };

  const handleApplyUrl = () => {
    const clean = urlDraft.trim();
    if (!clean) {
      setLocalError('Please enter an image URL beginning with https://');
      return;
    }
    if (!/^https?:\/\/.+/i.test(clean) && !/^data:image\/.+/i.test(clean)) {
      setLocalError('Banner URL must start with https:// or http://');
      return;
    }
    setLocalError(null);
    onChange(clean);
    setShowUrlField(false);
  };

  const displayError = errorMessage || localError;
  const hasCustomBanner = Boolean(bannerUrl && bannerUrl.trim().length > 0);

  return (
    <div className="rounded-lg border-2 border-slate-300 bg-slate-50 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
            <ImagePlus className="h-4 w-4 text-blue-600" />
            <span>Event Banner for This Particular Inter-College Event</span>
            {hasCustomBanner && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                <CheckCircle2 className="h-3 w-3" />
                <span>Custom Event Banner Active</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600">
            Upload a custom event banner image (JPG/PNG/WebP), generate a bespoke event poster banner, or paste a banner URL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isProcessing ? 'Processing...' : 'Upload Event Banner'}</span>
          </button>

          <button
            type="button"
            onClick={handleGenerateCustomPoster}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Generate Banner for This Event</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowUrlField((prev) => !prev);
              setLocalError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Paste Banner URL</span>
          </button>

          {hasCustomBanner && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setUrlDraft('');
                setLocalError(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Preset Campus Banner Templates */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="font-semibold">Bespoke Inter-College Banner Presets:</span>
          <span className="text-[11px] text-slate-500">Click to apply to this event</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { label: 'Hackathon Arena', src: heroHackathonImg, cat: 'AI/ML' },
            { label: 'Robotics & Hardware', src: aiRoboticsImg, cat: 'Robotics' },
            { label: 'Cultural & Design', src: designCulturalImg, cat: 'Cultural' },
            {
              label: 'Web & Cloud Sprint',
              cat: 'Web Dev',
              generator: () => generateCustomEventBannerDataUrl(title || 'Fullstack & Cloud Summit 2026', college || 'Tech Campus', 'Web Dev', date || '2026-11-20'),
            },
            {
              label: 'Cyber Defense CTF',
              cat: 'Cyber Security',
              generator: () => generateCustomEventBannerDataUrl(title || 'Inter-College Cyber Security CTF', college || 'Tech Campus', 'Cyber Security', date || '2026-11-20'),
            },
            {
              label: 'Auto-Generate Poster',
              cat: category,
              generator: () => generateCustomEventBannerDataUrl(title, college, category, date),
            },
          ].map((preset) => {
            const isSelected =
              preset.src && bannerUrl === preset.src;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  if (preset.src) {
                    onChange(preset.src);
                  } else if (preset.generator) {
                    const gen = preset.generator();
                    if (gen) onChange(gen);
                  }
                  setLocalError(null);
                }}
                className={`p-2 rounded-lg border text-left text-xs transition-colors flex flex-col justify-between h-16 ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 ring-2 ring-slate-900/20'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50 hover:border-slate-400'
                }`}
              >
                <span className="font-semibold text-[11px] leading-tight line-clamp-2">
                  {preset.label}
                </span>
                <span
                  className={`text-[10px] font-mono uppercase ${
                    isSelected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {preset.cat}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Widescreen Banner Preview */}
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-900">
        <EventMedia
          category={category}
          bannerUrl={bannerUrl}
          title={title || 'New Inter-College Event Preview'}
          className="h-44 w-full"
        />
      </div>

      {showUrlField && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="https://example.com/inter-college-event-banner.jpg"
            className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleApplyUrl}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Apply Banner URL
          </button>
        </div>
      )}

      {displayError && (
        <p className="text-xs font-medium text-red-600">{displayError}</p>
      )}
    </div>
  );
};
