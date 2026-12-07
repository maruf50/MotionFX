'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Square,
  Circle,
  Star,
  Hexagon,
  Minus,
  Type,
  PenTool,
  Percent,
  GitBranch,
  Route,
  Grid,
  Layers,
  Spline,
  ToggleLeft,
  MousePointer,
  Smile,
  BarChart3,
  Volume2,
  PartyPopper,
  Film,
  LoaderCircle,
  Timer,
  ChevronDown,
  Image as ImageIcon,
} from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import { probeVideoFile } from '@/modules/renderers/video';
import { saveVideoAsset } from '@/modules/assets/videoStore';

type SectionId = 'shapes' | 'media' | 'motion';
const SECTIONS_KEY = 'motionfx_create_sections_collapsed';

/** Clickable section heading that folds its content away; remembers its state in this browser. */
function SectionHeader({
  title,
  collapsed,
  onToggle,
  count,
}: {
  title: string;
  collapsed: boolean;
  onToggle: () => void;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      title={collapsed ? `Show ${title.toLowerCase()}` : `Hide ${title.toLowerCase()}`}
      className="w-full flex items-center gap-1 mb-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-300 cursor-pointer group"
    >
      <ChevronDown className={`w-3 h-3 transition-transform ${collapsed ? '-rotate-90' : ''}`} />
      <span>{title}</span>
      {collapsed && <span className="ml-auto text-[10px] text-zinc-600 group-hover:text-zinc-400">{count}</span>}
    </button>
  );
}

export function AddElementsPanel() {
  const { addShape, addText, addAudio, addImage, addVideo, addSticker } = useMotion();
  const [collapsed, setCollapsed] = useState<Record<SectionId, boolean>>({ shapes: false, media: false, motion: false });
  // stored state is only readable on the client: hydrate after mount
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SECTIONS_KEY) || '{}');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from browser storage
      setCollapsed((c) => ({ ...c, ...saved }));
    } catch {}
  }, []);
  const toggleSection = (id: SectionId) =>
    setCollapsed((c) => {
      const next = { ...c, [id]: !c[id] };
      try {
        localStorage.setItem(SECTIONS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const [videoStatus, setVideoStatus] = useState<{ kind: 'busy' | 'error'; text: string } | null>(null);

  const importVideo = async (file: File) => {
    const name = file.name.replace(/\.[^.]+$/, '').substring(0, 24) || 'Video';
    setVideoStatus({ kind: 'busy', text: `Importing ${file.name} (${(file.size / 1048576).toFixed(1)} MB)…` });
    try {
      const meta = await probeVideoFile(file); // rejects early if the browser can't decode it
      const assetId = await saveVideoAsset(file, file.name);
      addVideo({ assetId, name, duration: meta.duration, width: meta.width, height: meta.height });
      setVideoStatus(null);
    } catch (err) {
      setVideoStatus({ kind: 'error', text: (err as Error).message || 'Could not import this video.' });
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) importVideo(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith('video/')) {
      e.target.value = '';
      importVideo(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) return;

      const img = new Image();
      img.onload = () => {
        const aspect = img.width / img.height;
        const width = 180;
        const height = Math.round(width / aspect);
        addImage(dataUrl, file.name.substring(0, 16) || 'PNG Asset', width, height);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const shapeTools: { id: Parameters<typeof addShape>[0]; label: string; title: string; icon: React.ElementType; iconClass?: string }[] = [
    { id: 'rect', label: 'Rect', title: 'Rectangle', icon: Square },
    { id: 'circle', label: 'Circle', title: 'Circle', icon: Circle },
    { id: 'line', label: 'Line', title: 'Line', icon: Minus },
    { id: 'pill', label: 'Pill', title: 'Capsule', icon: Minus, iconClass: 'rotate-45' },
    { id: 'star', label: 'Star', title: 'Star', icon: Star },
    { id: 'polygon', label: 'Poly', title: 'Polygon', icon: Hexagon },
    { id: 'custom', label: 'Pen', title: 'Pen tool: draw a custom vector shape on the canvas', icon: PenTool },
  ];

  const motionTools: { id: Parameters<typeof addShape>[0]; label: string; desc: string; icon: React.ElementType }[] = [
    { id: 'bar', label: 'Progress bar', desc: 'Linear or radial fill', icon: Percent },
    { id: 'graph', label: 'Chart', desc: 'Bar, line, area, pie', icon: BarChart3 },
    { id: 'pathDraw', label: 'Path draw', desc: 'Stroke write-on', icon: Spline },
    { id: 'pathFollower', label: 'Path follow', desc: 'Items along a path', icon: Route },
    { id: 'branching', label: 'Branches', desc: 'Growing line tree', icon: GitBranch },
    { id: 'array', label: 'Grid array', desc: 'Rows of repeated items', icon: Grid },
    { id: 'card', label: 'Card stack', desc: 'Fan, swipe, cascade', icon: Layers },
    { id: 'button', label: 'UI button', desc: 'Toggle, press, CTA', icon: ToggleLeft },
    { id: 'cursor', label: 'Cursor', desc: 'Moves and clicks', icon: MousePointer },
    { id: 'particles', label: 'Particles', desc: 'Confetti, snow, sparks', icon: PartyPopper },
    { id: 'timer', label: 'Timer', desc: 'Countdown, stopwatch', icon: Timer },
  ];

  const tile =
    'flex flex-col items-center justify-center gap-1 h-12 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer';

  return (
    <div className="p-3 space-y-2">
      <section>
        <SectionHeader title="Shapes" collapsed={collapsed.shapes} onToggle={() => toggleSection('shapes')} count={shapeTools.length} />
        {!collapsed.shapes && <div className="grid grid-cols-7 gap-0.5">
          {shapeTools.map(({ id, label, title, icon: Icon, iconClass }) => (
            <button key={id} type="button" onClick={() => addShape(id)} className={tile} title={title}>
              <Icon className={`w-4 h-4 ${iconClass ?? ''}`} />
              <span className="text-[10px]">{label}</span>
            </button>
          ))}
        </div>}
      </section>

      <section>
        <SectionHeader title="Media" collapsed={collapsed.media} onToggle={() => toggleSection('media')} count={5} />
        {!collapsed.media && <div className="grid grid-cols-5 gap-0.5">
          <button type="button" onClick={() => addText('none')} className={tile} title="Text layer">
            <Type className="w-4 h-4" />
            <span className="text-[10px]">Text</span>
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()} className={tile} title="Import an image (PNG, JPG, SVG, WebP)">
            <ImageIcon className="w-4 h-4" />
            <span className="text-[10px]">Image</span>
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            disabled={videoStatus?.kind === 'busy'}
            className={`${tile} disabled:opacity-60 disabled:cursor-wait`}
            title="Import a video clip (MP4, WebM, MOV) as a timeline layer"
          >
            {videoStatus?.kind === 'busy' ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
            <span className="text-[10px]">Video</span>
          </button>
          <button type="button" onClick={() => addAudio('whoosh')} className={tile} title="Sound effect or music layer">
            <Volume2 className="w-4 h-4" />
            <span className="text-[10px]">Sound</span>
          </button>
          <button type="button" onClick={() => addSticker()} className={tile} title="Sticker (pick one in the Inspector)">
            <Smile className="w-4 h-4" />
            <span className="text-[10px]">Sticker</span>
          </button>
        </div>}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp,video/*"
          className="hidden"
          onChange={handleFileUpload}
        />
        <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={handleVideoUpload} />
        {videoStatus && (
          <p
            className={`mt-1 text-[11px] leading-snug ${videoStatus.kind === 'error' ? 'text-rose-300' : 'text-zinc-500'}`}
            role={videoStatus.kind === 'error' ? 'alert' : 'status'}
          >
            {videoStatus.text}
          </p>
        )}
      </section>

      <section>
        <SectionHeader
          title="Motion elements"
          collapsed={collapsed.motion}
          onToggle={() => toggleSection('motion')}
          count={motionTools.length}
        />
        {!collapsed.motion && <div className="grid grid-cols-2 gap-x-1">
          {motionTools.map(({ id, label, desc, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => addShape(id)}
              className="flex items-center gap-2 px-1.5 py-1.5 rounded-md text-left hover:bg-white/[0.06] transition cursor-pointer group min-w-0"
              title={`${label}: ${desc}`}
            >
              <Icon className="w-4 h-4 shrink-0 text-zinc-500 group-hover:text-zinc-200" />
              <span className="min-w-0">
                <span className="block text-[11px] text-zinc-200 truncate">{label}</span>
                <span className="block text-[10px] text-zinc-500 truncate">{desc}</span>
              </span>
            </button>
          ))}
        </div>}
      </section>
    </div>
  );
}
