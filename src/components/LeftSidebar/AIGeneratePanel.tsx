'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  WandSparkles,
  KeyRound,
  Square,
  History,
  ChevronDown,
  ChevronRight,
  TriangleAlert,
  RefreshCw,
  Eye,
  EyeOff,
  Trash2,
  ExternalLink,
  Check,
  LoaderCircle,
  Shuffle,
} from 'lucide-react';
import { useMotion } from '@/context/MotionContext';
import {
  GenProgress,
  ModelOption,
  PROVIDERS,
  ProviderId,
  fallbackModels,
  generateScene,
  listModels,
  rankModels,
} from '@/modules/ai';
import { AIProgress } from './AIProgress';

/* ---------------- persisted settings (this browser only) ---------------- */

interface ProviderSettings {
  apiKey: string;
  model: string;
  baseUrl: string;
}
interface AISettings {
  provider: ProviderId;
  remember: boolean;
  /** if the chosen model fails, retry on the next available one */
  autoFallback: boolean;
  providers: Record<ProviderId, ProviderSettings>;
  history: string[];
}

const STORAGE_KEY = 'motionfx.ai.settings.v1';
const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

const defaultSettings = (): AISettings => ({
  provider: 'anthropic',
  remember: true,
  autoFallback: true,
  providers: Object.fromEntries(
    PROVIDER_IDS.map((id) => [id, { apiKey: '', model: PROVIDERS[id].defaultModel, baseUrl: '' }])
  ) as Record<ProviderId, ProviderSettings>,
  history: [],
});

function loadSettings(): AISettings {
  const base = defaultSettings();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<AISettings>;
    PROVIDER_IDS.forEach((id) => {
      base.providers[id] = { ...base.providers[id], ...(saved.providers?.[id] || {}) };
    });
    return {
      ...base,
      provider: saved.provider && PROVIDERS[saved.provider] ? saved.provider : base.provider,
      remember: saved.remember ?? true,
      autoFallback: saved.autoFallback ?? true,
      history: Array.isArray(saved.history) ? saved.history.slice(0, 8) : [],
    };
  } catch {
    return base;
  }
}

function saveSettings(s: AISettings) {
  try {
    const toSave: AISettings = s.remember
      ? s
      : {
          ...s,
          providers: Object.fromEntries(
            PROVIDER_IDS.map((id) => [id, { ...s.providers[id], apiKey: '' }])
          ) as Record<ProviderId, ProviderSettings>,
        };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    /* storage unavailable (private mode) — settings stay in memory */
  }
}

const EXAMPLES = [
  'A bold product launch teaser for a fitness app called "Pulse" with a neon green accent and a "Download now" button',
  'Animated bar chart showing quarterly revenue growth Q1–Q4 with a counter that climbs to $2.4M',
  'Cozy winter greeting card: falling snow, warm serif headline "Happy Holidays", soft gold accents',
  'Tech explainer intro: a branching diagram of "Cloud → API → Apps" drawing itself, then the title "How it works"',
];

const DURATIONS = [0, 5, 8, 10, 15];

/** Wall-clock time, read in event handlers only. */
const clockNow = () => Date.now();

const fieldCls =
  'w-full bg-[#141417] border border-[#2a2a31] rounded-md px-2 py-1.5 text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-violet-500/60';

export function AIGeneratePanel() {
  const { loadGeneratedScene, canvasResolution } = useMotion();

  const [settings, setSettings] = useState<AISettings>(defaultSettings);
  const [loaded, setLoaded] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<GenProgress | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [lastResult, setLastResult] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showWarnings, setShowWarnings] = useState(false);
  /** live model lists per provider, fetched with the key */
  const [modelLists, setModelLists] = useState<Partial<Record<ProviderId, ModelOption[]>>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  // localStorage is only available on the client: read after mount.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from browser storage
    setSettings(loadSettings());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) saveSettings(settings);
  }, [settings, loaded]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const provider = PROVIDERS[settings.provider];
  const ps = settings.providers[settings.provider];

  const updateProvider = (patch: Partial<ProviderSettings>) =>
    setSettings((s) => ({ ...s, providers: { ...s.providers, [s.provider]: { ...s.providers[s.provider], ...patch } } }));

  const selectProvider = (id: ProviderId) => {
    setSettings((s) => ({ ...s, provider: id }));
    setError('');
  };

  // Load the models this key can use whenever the key (or provider / base URL) changes.
  const providerId = settings.provider;
  const keyValue = ps.apiKey.trim();
  const baseValue = ps.baseUrl.trim();
  useEffect(() => {
    if (!loaded || !keyValue) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingModels(true);
      setModelsError('');
      try {
        const list = rankModels(providerId, await listModels(providerId, keyValue, baseValue || undefined));
        if (cancelled) return;
        setModelLists((m) => ({ ...m, [providerId]: list }));
        if (!list.length) setModelsError('No models returned for this key.');
        // one of our default picks that this key cannot use: switch to the best one it can
        // (a custom model id the user typed is left alone)
        setSettings((s) => {
          const cur = s.providers[providerId];
          const ours = !cur.model || PROVIDERS[providerId].suggestedModels.includes(cur.model);
          if (!list.length || !ours || list.some((m) => m.id === cur.model)) return s;
          return { ...s, providers: { ...s.providers, [providerId]: { ...cur, model: list[0].id } } };
        });
      } catch (e) {
        if (cancelled) return;
        setModelLists((m) => ({ ...m, [providerId]: undefined }));
        setModelsError((e as Error).message);
      } finally {
        if (!cancelled) setLoadingModels(false);
      }
    }, 600); // wait until the key has been typed/pasted
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setLoadingModels(false);
    };
  }, [loaded, providerId, keyValue, baseValue, reloadTick]);

  const liveModels = keyValue ? modelLists[providerId] : undefined;
  const baseModels: ModelOption[] = liveModels ?? provider.suggestedModels.map((id) => ({ id, label: id }));
  const customModel = ps.model.trim();
  const shownModels: ModelOption[] =
    customModel && !baseModels.some((m) => m.id === customModel)
      ? [{ id: customModel, label: `${customModel} (custom)` }, ...baseModels]
      : baseModels;
  const recommended = new Set(provider.suggestedModels);
  const fallbackOrder = settings.autoFallback ? fallbackModels(providerId, ps.model.trim(), liveModels) : [];
  const labelOf = (id: string) => shownModels.find((m) => m.id === id)?.label ?? id;

  const aspect = (() => {
    const { width, height } = canvasResolution;
    const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
    const d = g(width, height) || 1;
    return `${width / d}:${height / d} (${width}×${height})`;
  })();

  const handleGenerate = async () => {
    const text = prompt.trim();
    if (!text) return setError('Describe the animation you want.');
    if (!ps.apiKey.trim()) return setError(`Add your ${provider.label} API key first.`);
    if (!ps.model.trim()) return setError('Choose a model.');

    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError('');
    setWarnings([]);
    setLastResult('');
    setStartedAt(clockNow());
    setProgress({ stage: 'connecting', attempt: 1, chars: 0, thinkingChars: 0, percent: 1, model: ps.model.trim(), skipped: [] });
    try {
      const result = await generateScene({
        provider: settings.provider,
        apiKey: ps.apiKey.trim(),
        model: ps.model.trim(),
        fallbackModels: fallbackOrder,
        baseUrl: ps.baseUrl.trim() || undefined,
        prompt: text,
        duration: duration || undefined,
        aspect,
        signal: controller.signal,
        onProgress: setProgress,
      });
      loadGeneratedScene(result.scene);
      setWarnings(result.warnings);
      const switched = result.skipped.length
        ? ` Used ${labelOf(result.model)} because ${result.skipped.map((k) => labelOf(k.model)).join(' and ')} failed.`
        : '';
      setLastResult(
        `Created "${result.scene.name}" — ${result.scene.layers.length} layers, ${result.scene.duration}s${
          result.attempts > 1 ? ' (after one auto-fix)' : ''
        }.${switched} Ctrl+Z to undo.`
      );
      setSettings((s) => ({ ...s, history: [text, ...s.history.filter((h) => h !== text)].slice(0, 8) }));
    } catch (e) {
      if ((e as Error)?.name === 'AbortError' || controller.signal.aborted) setError('Generation cancelled.');
      else setError((e as Error).message || String(e));
    } finally {
      setBusy(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 gap-3 text-zinc-300">
      {/* Provider */}
      <section className="space-y-2">
        <label className="text-[10px] font-semibold text-zinc-500">AI provider</label>
        <div className="grid grid-cols-2 gap-1.5">
          {PROVIDER_IDS.map((id) => {
            const active = settings.provider === id;
            const hasKey = !!settings.providers[id].apiKey;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectProvider(id)}
                disabled={busy}
                className={`px-2 py-1.5 rounded-md border text-[11px] text-left transition cursor-pointer disabled:cursor-not-allowed ${
                  active
                    ? 'border-violet-500/70 bg-violet-500/10 text-white'
                    : 'border-[#2a2a31] bg-[#17171b] text-zinc-400 hover:text-zinc-200 hover:border-[#3a3a44]'
                }`}
              >
                <span className="flex items-center justify-between gap-1">
                  <span className="truncate">{PROVIDERS[id].label}</span>
                  {hasKey && <KeyRound className="w-3 h-3 text-emerald-400 shrink-0" aria-label="Key saved" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* API key */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="ai-key" className="text-[10px] text-zinc-500">API key</label>
            <a
              href={provider.keyUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="text-[10px] text-violet-300 hover:text-zinc-100 flex items-center gap-0.5"
            >
              Get a key <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
          <div className="flex gap-1">
            <input
              id="ai-key"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={ps.apiKey}
              onChange={(e) => updateProvider({ apiKey: e.target.value })}
              placeholder={provider.keyHint}
              className={fieldCls}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              title={showKey ? 'Hide key' : 'Show key'}
              className="px-2 rounded-md border border-[#2a2a31] text-zinc-500 hover:text-zinc-200 cursor-pointer"
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            {ps.apiKey && (
              <button
                type="button"
                onClick={() => updateProvider({ apiKey: '' })}
                title="Forget this key"
                className="px-2 rounded-md border border-[#2a2a31] text-zinc-500 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <label className="flex items-center gap-1.5 text-[10px] text-zinc-500 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.remember}
              onChange={(e) => setSettings((s) => ({ ...s, remember: e.target.checked }))}
              className="accent-violet-500"
            />
            Remember keys in this browser
          </label>
          <p className="text-[10px] leading-snug text-zinc-600">
            Your key stays in this browser and is sent only to {provider.label}. Usage is billed to your account.
          </p>
        </div>

        {/* Model */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-500">
              {liveModels ? `Models on your key (${liveModels.length})` : 'Model'}
            </span>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              disabled={!keyValue || loadingModels || busy}
              title="Reload the models available to your key"
              className="p-0.5 rounded text-zinc-500 hover:text-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3 h-3 ${loadingModels ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div
            role="listbox"
            aria-label="Model"
            className="max-h-44 overflow-y-auto rounded-md border border-[#2a2a31] bg-[#141417] divide-y divide-[#1f1f25]"
          >
            {loadingModels && !liveModels && (
              <div className="px-2 py-2 text-[10.5px] text-zinc-500 flex items-center gap-1.5">
                <LoaderCircle className="w-3 h-3 animate-spin" /> Loading the models on your key…
              </div>
            )}
            {shownModels.map((m) => {
              const active = m.id === ps.model;
              const fbIdx = fallbackOrder.indexOf(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => updateProvider({ model: m.id })}
                  disabled={busy}
                  className={`w-full px-2 py-1.5 text-left flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                    active ? 'bg-violet-500/15' : 'hover:bg-[#1c1c21]'
                  }`}
                >
                  <Check className={`w-3 h-3 shrink-0 ${active ? 'text-violet-300' : 'text-transparent'}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[11px] ${active ? 'text-white' : 'text-zinc-300'}`}>{m.label}</span>
                    {m.label !== m.id && <span className="block truncate font-mono text-[9.5px] text-zinc-600">{m.id}</span>}
                  </span>
                  {fbIdx >= 0 && (
                    <span className="shrink-0 text-[9px] text-zinc-500" title="Tried automatically if the models above it fail">
                      backup {fbIdx + 1}
                    </span>
                  )}
                  {recommended.has(m.id) && fbIdx < 0 && !active && (
                    <span className="shrink-0 text-[9px] text-violet-300/70">recommended</span>
                  )}
                </button>
              );
            })}
          </div>

          {!keyValue && (
            <p className="text-[10px] leading-snug text-zinc-600">Add your key to see every model your account can use.</p>
          )}
          {modelsError && (
            <p className="text-[10px] leading-snug text-rose-300/90" role="alert">
              Couldn&apos;t load models: {modelsError}
            </p>
          )}

          <label className="flex items-start gap-1.5 pt-0.5 text-[10px] text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoFallback}
              onChange={(e) => setSettings((s) => ({ ...s, autoFallback: e.target.checked }))}
              className="accent-violet-500 mt-px"
            />
            <span>
              <span className="flex items-center gap-1">
                <Shuffle className="w-3 h-3" /> Switch model automatically if one fails
              </span>
              {settings.autoFallback && fallbackOrder.length > 0 && (
                <span className="block text-zinc-600 leading-snug">
                  {[ps.model, ...fallbackOrder].map(labelOf).join(' → ')}
                </span>
              )}
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex items-center gap-1 text-[10px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
        >
          {showAdvanced ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          Advanced
        </button>
        {showAdvanced && (
          <div className="space-y-1">
            <label htmlFor="ai-model" className="text-[10px] text-zinc-500">Custom model ID</label>
            <input
              id="ai-model"
              value={ps.model}
              onChange={(e) => updateProvider({ model: e.target.value })}
              placeholder={provider.defaultModel}
              spellCheck={false}
              className={fieldCls}
            />
            <label htmlFor="ai-base" className="text-[10px] text-zinc-500">Base URL / proxy (optional)</label>
            <input
              id="ai-base"
              value={ps.baseUrl}
              onChange={(e) => updateProvider({ baseUrl: e.target.value })}
              placeholder={provider.defaultBaseUrl}
              spellCheck={false}
              className={fieldCls}
            />
            <p className="text-[10px] leading-snug text-zinc-600">
              Use this if the provider blocks requests from the browser, or to route through your own proxy.
            </p>
          </div>
        )}
      </section>

      <div className="h-px bg-[#232329]" />

      {/* Prompt */}
      <section className="space-y-2">
        <label htmlFor="ai-prompt" className="text-[10px] font-semibold text-zinc-500">
          Describe your animation
        </label>
        <textarea
          id="ai-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !busy) {
              e.preventDefault();
              handleGenerate();
            }
            e.stopPropagation(); // keep editor shortcuts (delete, space…) out of the textarea
          }}
          rows={5}
          placeholder="e.g. A neon launch teaser for my app with confetti and a pulsing call-to-action"
          className={`${fieldCls} resize-y leading-relaxed`}
        />
        <div className="flex items-center gap-2">
          <label htmlFor="ai-duration" className="text-[10px] text-zinc-500">Length</label>
          <select
            id="ai-duration"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="bg-[#141417] border border-[#2a2a31] rounded-md px-1.5 py-1 text-[11px] text-zinc-200 cursor-pointer"
          >
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{d === 0 ? 'Auto' : `${d}s`}</option>
            ))}
          </select>
          <span className="text-[10px] text-zinc-600 ml-auto">{canvasResolution.width}×{canvasResolution.height}</span>
        </div>

        {busy ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="w-full py-2 rounded-md bg-[#26262d] hover:bg-[#2f2f37] text-[12px] font-semibold text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Square className="w-3 h-3" /> Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={handleGenerate}
            className="w-full py-2 rounded-md bg-accent-600 hover:bg-accent-700 text-[12px] font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <WandSparkles className="w-3.5 h-3.5" /> Generate scene
          </button>
        )}
        <p className="text-[10px] text-zinc-600 text-center">Opens as a new composition · Ctrl+Enter</p>

        {busy && progress && <AIProgress progress={progress} startedAt={startedAt} providerLabel={provider.label} />}
        {error && (
          <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-200 break-words" role="alert">
            {error}
          </div>
        )}
        {lastResult && (
          <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-200">
            {lastResult}
          </div>
        )}
        {warnings.length > 0 && (
          <div className="text-[10px] text-amber-200/80">
            <button
              type="button"
              onClick={() => setShowWarnings((v) => !v)}
              className="flex items-center gap-1 cursor-pointer hover:text-amber-100"
            >
              <TriangleAlert className="w-3 h-3" /> {warnings.length} AI suggestion{warnings.length > 1 ? 's' : ''} skipped
              {showWarnings ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
            {showWarnings && (
              <ul className="mt-1 space-y-0.5 pl-4 list-disc text-zinc-500">
                {warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Ideas & history */}
      <section className="space-y-1.5">
        <span className="text-[10px] font-semibold text-zinc-500">
          {settings.history.length ? 'Recent prompts' : 'Try an idea'}
        </span>
        {(settings.history.length ? settings.history : EXAMPLES).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPrompt(p)}
            disabled={busy}
            className="w-full text-left px-2 py-1.5 rounded-md border border-[#25252b] bg-[#151518] hover:border-[#3a3a44] text-[10px] leading-snug text-zinc-400 hover:text-zinc-200 cursor-pointer flex gap-1.5"
          >
            {settings.history.length > 0 && <History className="w-3 h-3 shrink-0 mt-0.5" />}
            <span className="line-clamp-2">{p}</span>
          </button>
        ))}
      </section>
    </div>
  );
}
