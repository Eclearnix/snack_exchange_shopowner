import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Film,
  ImagePlus,
  Images,
  Megaphone,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardShell from '../../layouts/DashboardShell';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getShopSettings, updateAdvertisements } from '../../services/settings.service';

const compressImageFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxW = 1000;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

const readVideoFile = (file) =>
  new Promise((resolve, reject) => {
    if (file.size > 6 * 1024 * 1024) {
      reject(new Error('Video must be 6 MB or smaller to upload directly.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read video file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

export default function OwnerAdvertisementsPage() {
  const { isPrimaryOwner } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState('images'); // 'images' | 'video'
  const [images, setImages] = useState([]);
  const [video, setVideo] = useState('');
  const [slideIntervalSec, setSlideIntervalSec] = useState('4');

  useEffect(() => {
    getShopSettings()
      .then((res) => {
        const ad = res?.data?.settings?.advertisements;
        if (ad) {
          setMode(ad.mode === 'video' ? 'video' : 'images');
          setImages(Array.isArray(ad.images) ? ad.images.slice(0, 5) : []);
          setVideo(ad.video || '');
          setSlideIntervalSec(String(ad.slideIntervalSec || 4));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleUploadImages = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 5 - images.length);
    if (remainingSlots === 0) {
      toast.error('Maximum of 5 advertisement images allowed.');
      return;
    }
    const toProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      toast.error(`Only ${remainingSlots} more image(s) can be added (max 5).`);
    }
    try {
      const encoded = await Promise.all(toProcess.map(compressImageFile));
      setImages((prev) => [...prev, ...encoded].slice(0, 5));
    } catch (err) {
      toast.error(err.message || 'Could not process selected images.');
    }
  };

  const handleUploadVideo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readVideoFile(file);
      setVideo(dataUrl);
      toast.success('Video loaded! Click Save Advertisements to publish.');
    } catch (err) {
      toast.error(err.message || 'Could not load video.');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const sec = Math.min(60, Math.max(2, Math.round(Number(slideIntervalSec || 4))));
    setSaving(true);
    try {
      const res = await updateAdvertisements({
        mode,
        images: images.slice(0, 5),
        video: video.trim(),
        slideIntervalSec: sec,
      });
      const saved = res?.data?.settings?.advertisements;
      if (saved) {
        setMode(saved.mode);
        setImages(saved.images || []);
        setVideo(saved.video || '');
        setSlideIntervalSec(String(saved.slideIntervalSec || sec));
      }
      toast.success('Menu Card advertisements saved & synced!');
    } catch (err) {
      toast.error(err.message || 'Could not save advertisements.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveImage = async (idx) => {
    const nextImages = images.filter((_, i) => i !== idx);
    setImages(nextImages);
    const sec = Math.min(60, Math.max(2, Math.round(Number(slideIntervalSec || 4))));
    setSaving(true);
    try {
      await updateAdvertisements({
        mode,
        images: nextImages,
        video: video.trim(),
        slideIntervalSec: sec,
      });
      toast.success('Advertisement image deleted.');
    } catch (err) {
      toast.error(err.message || 'Could not delete advertisement image.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveVideo = async () => {
    setVideo('');
    const sec = Math.min(60, Math.max(2, Math.round(Number(slideIntervalSec || 4))));
    setSaving(true);
    try {
      await updateAdvertisements({
        mode,
        images: images.slice(0, 5),
        video: '',
        slideIntervalSec: sec,
      });
      toast.success('Advertisement video deleted.');
    } catch (err) {
      toast.error(err.message || 'Could not delete advertisement video.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      title="Advertisements"
      description="Upload up to 5 rotating images (with custom seconds) or 1 video to display on the QR-scanned Menu Card."
      actions={
        <Link
          to="/owner/settings"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#047857]" />
          <span>Back to Settings</span>
        </Link>
      }
    >
      {!isPrimaryOwner && <ViewOnlyBanner />}

      {loading ? (
        <div className="h-64 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
      ) : (
        <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
          {/* Mode Switcher: Images (Max 5) vs Video (Max 1) */}
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <Megaphone className="h-4 w-4 text-[#047857]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Advertisement Format
                </h2>
                <p className="text-xs text-[#475569]">
                  Choose whether to display rotating images (max 5) or a single video (max 1) at the top of the QR Menu Card.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => isPrimaryOwner && setMode('images')}
                className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                  mode === 'images'
                    ? 'bg-[#ECFDF5] border-[#047857] text-[#0F172A]'
                    : 'bg-[#FAFAFC] border-[#E2E8F0] text-[#475569]'
                }`}
              >
                <Images className="h-5 w-5 text-[#047857] shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-[#0F172A]">Images (Max 5)</p>
                  <p className="text-[11px] text-[#475569]">Auto-changes every few seconds</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => isPrimaryOwner && setMode('video')}
                className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                  mode === 'video'
                    ? 'bg-[#ECFDF5] border-[#047857] text-[#0F172A]'
                    : 'bg-[#FAFAFC] border-[#E2E8F0] text-[#475569]'
                }`}
              >
                <Film className="h-5 w-5 text-[#047857] shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-[#0F172A]">Video (Max 1)</p>
                  <p className="text-[11px] text-[#475569]">Loops automatically on Menu Card</p>
                </div>
              </button>
            </div>
          </div>

          {mode === 'images' ? (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">
                    Advertisement Images ({images.length} / 5)
                  </h3>
                  <p className="text-xs text-[#475569]">
                    Displayed as a rectangle banner below &ldquo;Today&apos;s Menu Card&rdquo;.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#047857]" />
                  <span className="text-xs font-bold text-[#0F172A]">Change every</span>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    disabled={!isPrimaryOwner}
                    value={slideIntervalSec}
                    onChange={(e) => setSlideIntervalSec(e.target.value)}
                    className="w-20 h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-2.5 text-sm font-mono font-bold text-[#0F172A] focus:border-[#047857] focus:outline-none"
                  />
                  <span className="text-xs font-bold text-[#475569]">sec</span>
                </div>
              </div>

              {isPrimaryOwner && images.length < 5 && (
                <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#047857]/40 bg-[#ECFDF5]/40 hover:bg-[#ECFDF5]/70 p-6 cursor-pointer transition-colors">
                  <ImagePlus className="h-7 w-7 text-[#047857] mb-1.5" />
                  <span className="text-xs font-extrabold text-[#047857]">
                    Click to Upload Advertisement Images (up to {5 - images.length} more)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleUploadImages}
                    className="hidden"
                  />
                </label>
              )}

              {images.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {images.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#FAFAFC] aspect-[16/7]"
                    >
                      <img
                        src={src}
                        alt={`Ad ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-extrabold">
                        Slide {idx + 1}
                      </span>
                      {isPrimaryOwner && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleRemoveImage(idx)}
                          className="absolute top-2 right-2 h-8 w-8 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-50"
                          title="Remove image"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  Advertisement Video (Max 1)
                </h3>
                <p className="text-xs text-[#475569]">
                  Upload 1 short promo video (up to 6 MB) to loop in the rectangle banner.
                </p>
              </div>

              {isPrimaryOwner && !video && (
                <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#047857]/40 bg-[#ECFDF5]/40 hover:bg-[#ECFDF5]/70 p-6 cursor-pointer transition-colors">
                  <Upload className="h-7 w-7 text-[#047857] mb-1.5" />
                  <span className="text-xs font-extrabold text-[#047857]">
                    Click to Upload 1 Advertisement Video (MP4 / WebM)
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleUploadVideo}
                    className="hidden"
                  />
                </label>
              )}

              {video && (
                <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] bg-black aspect-[16/7]">
                  <video
                    src={video}
                    controls
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  {isPrimaryOwner && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRemoveVideo}
                      className="absolute top-2 right-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove Video</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {isPrimaryOwner && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save Advertisements'}</span>
              </button>
            </div>
          )}
        </form>
      )}
    </DashboardShell>
  );
}
