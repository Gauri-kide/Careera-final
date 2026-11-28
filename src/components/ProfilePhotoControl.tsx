import React, { useRef, useState } from 'react';
import { Camera, Link2, Trash2, Upload } from 'lucide-react';
import { validatePhotoUrl } from '../lib/validation';

interface UserAvatarProps {
  displayName: string;
  photoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  displayName,
  photoUrl,
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  const initials = (displayName || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  const sizeClasses: Record<NonNullable<UserAvatarProps['size']>, string> = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-base',
    xl: 'h-20 w-20 text-xl',
  };

  const validPhoto = photoUrl && photoUrl.trim().length > 0 && !imgError;

  if (validPhoto) {
    return (
      <img
        src={photoUrl}
        alt={`${displayName || 'User'} profile photo`}
        onError={() => setImgError(true)}
        className={`${sizeClasses[size]} rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`${displayName || 'User'} avatar`}
      className={`${sizeClasses[size]} rounded-full bg-slate-900 text-white font-bold flex items-center justify-center border border-slate-800 shrink-0 select-none ${className}`}
    >
      {initials || 'U'}
    </div>
  );
};

interface ProfilePhotoControlProps {
  displayName: string;
  photoUrl: string;
  onChange: (newPhotoUrl: string) => void;
  errorMessage?: string | null;
  label?: string;
}

/**
 * Compresses and center-crops an uploaded image file to a 160x160 JPEG Data URL (<= 45KB)
 */
async function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WEBP, or GIF).'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('Image file size must be under 8 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const targetSize = 160;
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas is unavailable.'));
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetSize, targetSize);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const ProfilePhotoControl: React.FC<ProfilePhotoControlProps> = ({
  displayName,
  photoUrl,
  onChange,
  errorMessage,
  label = 'Profile Photo',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLocalError(null);
    setIsProcessing(true);
    try {
      const compressedDataUrl = await resizeImageFileToDataUrl(file);
      const err = validatePhotoUrl(compressedDataUrl);
      if (err) {
        setLocalError(err);
      } else {
        onChange(compressedDataUrl);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleApplyUrl = () => {
    setLocalError(null);
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      setLocalError('Please enter an https:// image URL.');
      return;
    }
    const err = validatePhotoUrl(trimmed);
    if (err) {
      setLocalError(err);
      return;
    }
    onChange(trimmed);
    setUrlDraft('');
    setShowUrlInput(false);
  };

  const displayedError = errorMessage || localError;

  return (
    <div className="space-y-2.5">
      <label className="block text-xs font-semibold text-slate-700">{label}</label>
      <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
        <UserAvatar displayName={displayName} photoUrl={photoUrl} size="lg" />

        <div className="flex-1 min-w-[200px] space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {isProcessing ? (
                <Camera className="h-3.5 w-3.5 animate-pulse" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{isProcessing ? 'Processing...' : 'Upload Photo'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowUrlInput((prev) => !prev);
                setLocalError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Image URL</span>
            </button>

            {photoUrl && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setLocalError(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Upload JPG, PNG, or WEBP (auto-cropped to square avatar) or link an https:// photo URL.
          </p>
        </div>
      </div>

      {showUrlInput && (
        <div className="flex items-center gap-2 pt-1">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              setLocalError(null);
            }}
            placeholder="https://example.com/your-profile-photo.jpg"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleApplyUrl}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Apply Photo URL
          </button>
        </div>
      )}

      {displayedError && (
        <p className="text-xs font-medium text-red-600">{displayedError}</p>
      )}
    </div>
  );
};
