'use client';

import React, { useEffect, useState } from 'react';
import { Check, LoaderCircle, Circle, TriangleAlert } from 'lucide-react';
import type { GenProgress, GenStage } from '@/modules/ai';

const STEPS: { id: string; label: string; stages: GenStage[] }[] = [
  { id: 'connect', label: 'Connect to provider', stages: ['connecting'] },
  { id: 'think', label: 'Plan the scene', stages: ['thinking', 'repairing'] },
  { id: 'write', label: 'Write scene layers', stages: ['writing'] },
  { id: 'check', label: 'Check & fix reply', stages: ['checking'] },
  { id: 'build', label: 'Build composition', stages: ['building', 'done'] },
];

const ORDER: GenStage[] = ['connecting', 'thinking', 'repairing', 'writing', 'checking', 'building', 'done'];

const kChars = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

function formatElapsed(ms: number) {
  const s = Math.floor(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

interface Props {
  progress: GenProgress;
  startedAt: number;
  providerLabel: string;
}

/** Live progress card for AI scene generation: overall bar, step list, elapsed time and stall hints. */
export function AIProgress({ progress, startedAt, providerLabel }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [lastChangeAt, setLastChangeAt] = useState(() => Date.now());
  const [lastKey, setLastKey] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // Track when we last heard anything from the provider, to detect stalls.
  const key = `${progress.stage}|${progress.attempt}|${progress.chars}|${progress.thinkingChars}|${progress.model}`;
  if (key !== lastKey) {
    setLastKey(key);
    setLastChangeAt(now); // within one 250 ms tick of the real change
  }

  const elapsed = now - startedAt;
  const quietFor = now - lastChangeAt;
  const stageIdx = ORDER.indexOf(progress.stage);
  const waitingOnModel = progress.stage === 'connecting' || progress.stage === 'thinking' || progress.stage === 'repairing';

  const stepState = (step: (typeof STEPS)[number]): 'done' | 'active' | 'pending' => {
    if (step.stages.includes(progress.stage)) return progress.stage === 'done' ? 'done' : 'active';
    const firstIdx = Math.min(...step.stages.map((s) => ORDER.indexOf(s)));
    return firstIdx < stageIdx ? 'done' : 'pending';
  };

  const detail = (id: string): string => {
    if (id === 'think') {
      if (progress.stage === 'repairing') return `auto-fixing (try ${progress.attempt})`;
      return progress.thinkingChars > 0 ? `${kChars(progress.thinkingChars)} chars of reasoning` : '';
    }
    if (id === 'write' && progress.chars > 0) return `${kChars(progress.chars)} chars`;
    return '';
  };

  let hint = '';
  if (progress.stage === 'connecting' && quietFor > 15000) {
    hint = `No response from ${providerLabel} yet. Check your connection, or cancel and try again.`;
  } else if (waitingOnModel && elapsed > 20000) {
    hint = 'The model is still planning. Larger or reasoning models can take a minute or more. This is normal.';
  } else if (progress.stage === 'writing' && quietFor > 20000) {
    hint = 'The stream paused. Waiting for more data…';
  }

  return (
    <div className="rounded-md border border-violet-500/30 bg-violet-500/[0.06] p-2.5 space-y-2" role="status" aria-live="polite">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-violet-100 font-medium flex items-center gap-1.5">
          <LoaderCircle className="w-3.5 h-3.5 animate-spin text-violet-300" />
          Generating with {providerLabel}
        </span>
        <span className="font-mono text-zinc-400 tabular-nums">
          {progress.percent}% · {formatElapsed(elapsed)}
        </span>
      </div>

      <div className="text-[10px] text-zinc-500 truncate" title={progress.model}>
        Model: <span className="font-mono text-zinc-300">{progress.model}</span>
      </div>
      {progress.skipped.length > 0 && (
        <ul className="space-y-0.5 text-[10px] leading-snug text-amber-200/80">
          {progress.skipped.map((k) => (
            <li key={k.model} className="flex gap-1.5" title={k.reason}>
              <TriangleAlert className="w-3 h-3 shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">
                <span className="font-mono">{k.model}</span> failed, switched model. <span className="text-zinc-500">{k.reason}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div
        className="relative h-1.5 rounded-full bg-[#26262d] overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
      >
        <div
          className="h-full rounded-full bg-violet-500 transition-[width] duration-500 ease-out"
          style={{ width: `${Math.max(2, progress.percent)}%` }}
        />
        {waitingOnModel && <div className="absolute inset-0 mfx-ai-shimmer" />}
      </div>

      <ol className="space-y-1">
        {STEPS.map((step) => {
          const state = stepState(step);
          const d = detail(step.id);
          return (
            <li key={step.id} className="flex items-center gap-1.5 text-[10.5px]">
              {state === 'done' ? (
                <Check className="w-3 h-3 text-emerald-400 shrink-0" />
              ) : state === 'active' ? (
                <LoaderCircle className="w-3 h-3 text-violet-300 animate-spin shrink-0" />
              ) : (
                <Circle className="w-3 h-3 text-zinc-700 shrink-0" />
              )}
              <span className={state === 'pending' ? 'text-zinc-600' : state === 'active' ? 'text-zinc-100' : 'text-zinc-400'}>
                {step.label}
              </span>
              {d && <span className="ml-auto font-mono text-zinc-500 tabular-nums">{d}</span>}
            </li>
          );
        })}
      </ol>

      {hint && (
        <p className="flex gap-1.5 text-[10px] leading-snug text-amber-200/80">
          <TriangleAlert className="w-3 h-3 shrink-0 mt-0.5" />
          {hint}
        </p>
      )}
    </div>
  );
}
