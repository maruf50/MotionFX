import { ChatTurn, ProviderEvent, ProviderId, canTryAnotherModel, generate } from './providers';
import { SYSTEM_PROMPT, buildRepairMessage, buildUserMessage } from './prompt';
import { extractJson, validateScene } from './validate';
import { BuiltScene, buildScene } from './sceneBuilder';

export { PROVIDERS, listModels, rankModels, fallbackModels, canTryAnotherModel, ProviderError } from './providers';
export type { ProviderId, ModelOption } from './providers';
export type { BuiltScene } from './sceneBuilder';

export type GenStage = 'connecting' | 'thinking' | 'writing' | 'checking' | 'repairing' | 'building' | 'done';

export interface GenProgress {
  stage: GenStage;
  /** 1 = first try, 2 = the automatic fix round-trip */
  attempt: number;
  /** answer characters received in the current attempt */
  chars: number;
  /** reasoning characters received (0 when the provider hides them) */
  thinkingChars: number;
  /** best-effort overall progress, 0..100 (never goes backwards) */
  percent: number;
  /** the model currently answering */
  model: string;
  /** models that failed before this one, with why */
  skipped: SkippedModel[];
}

export interface SkippedModel {
  model: string;
  reason: string;
}

export interface GenerateSceneOptions {
  provider: ProviderId;
  apiKey: string;
  model: string;
  /** tried in order when `model` fails with an error another model may not have (see canTryAnotherModel) */
  fallbackModels?: string[];
  baseUrl?: string;
  prompt: string;
  duration?: number;
  aspect: string;
  signal?: AbortSignal;
  onProgress?: (progress: GenProgress) => void;
}

export interface GenerateSceneResult {
  scene: BuiltScene;
  warnings: string[];
  attempts: number;
  /** the model that produced the scene */
  model: string;
  /** models that failed first */
  skipped: SkippedModel[];
}

const MAX_ATTEMPTS = 2;
/** A typical scene reply is ~6–12k characters; used only to shape the progress curve. */
const EXPECTED_CHARS = 9000;

/** Maps a stage + characters to a percentage inside the band reserved for this attempt. */
function estimate(stage: GenStage, attempt: number, chars: number): number {
  const [lo, hi] = attempt === 1 ? [0, 88] : [60, 90];
  const span = hi - lo;
  switch (stage) {
    case 'connecting':
      return lo + span * 0.03;
    case 'thinking':
    case 'repairing':
      return lo + span * 0.1;
    case 'writing':
      // smooth curve that approaches the top of the band as text streams in
      return lo + span * (0.15 + 0.85 * (1 - Math.exp(-chars / EXPECTED_CHARS)));
    case 'checking':
      return 92;
    case 'building':
      return 97;
    case 'done':
      return 100;
  }
}

/** Prompt → provider → validated Scene Spec → MotionFX layers (one repair round-trip if the reply is unusable). */
export async function generateScene(opts: GenerateSceneOptions): Promise<GenerateSceneResult> {
  const messages: ChatTurn[] = [{ role: 'user', content: buildUserMessage(opts.prompt, { duration: opts.duration, aspect: opts.aspect }) }];
  let lastErrors: string[] = [];
  let last = 0;
  const candidates = [opts.model, ...(opts.fallbackModels ?? []).filter((m) => m && m !== opts.model)];
  let modelIdx = 0;
  const skipped: SkippedModel[] = [];

  const report = (stage: GenStage, attempt: number, chars = 0, thinkingChars = 0) => {
    last = Math.max(last, estimate(stage, attempt, chars));
    opts.onProgress?.({
      stage,
      attempt,
      chars,
      thinkingChars,
      percent: Math.round(last),
      model: candidates[modelIdx],
      skipped: [...skipped],
    });
  };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let chars = 0;
    let thinkingChars = 0;
    report(attempt === 1 ? 'connecting' : 'repairing', attempt);

    const onEvent = (e: ProviderEvent) => {
      if (e.type === 'connected') report(attempt === 1 ? 'thinking' : 'repairing', attempt, chars, thinkingChars);
      else if (e.type === 'thinking') {
        thinkingChars = e.chars;
        report(attempt === 1 ? 'thinking' : 'repairing', attempt, chars, thinkingChars);
      } else {
        chars = e.chars;
        report('writing', attempt, chars, thinkingChars);
      }
    };

    // Ask the current model; if it fails in a way another model may not, move down the list.
    // The model that answers stays in use for the automatic-fix round-trip.
    let text = '';
    for (;;) {
      try {
        text = await generate(opts.provider, {
          apiKey: opts.apiKey,
          model: candidates[modelIdx],
          baseUrl: opts.baseUrl,
          system: SYSTEM_PROMPT,
          messages,
          signal: opts.signal,
          onEvent,
        });
        break;
      } catch (err) {
        if (opts.signal?.aborted || !canTryAnotherModel(err)) throw withSkipped(err, skipped);
        skipped.push({ model: candidates[modelIdx], reason: (err as Error).message });
        if (modelIdx + 1 >= candidates.length) throw allFailed(skipped);
        modelIdx++;
        chars = 0;
        thinkingChars = 0;
        report(attempt === 1 ? 'connecting' : 'repairing', attempt);
      }
    }

    report('checking', attempt, text.length, thinkingChars);
    let parsed: unknown;
    try {
      parsed = extractJson(text);
    } catch {
      lastErrors = ['The reply was not valid JSON.'];
      messages.push({ role: 'assistant', content: text.slice(0, 20000) }, { role: 'user', content: buildRepairMessage(lastErrors) });
      continue;
    }

    const result = validateScene(parsed);
    if (result.ok) {
      report('building', attempt, text.length, thinkingChars);
      const scene = buildScene(result.scene);
      report('done', attempt, text.length, thinkingChars);
      return { scene, warnings: result.warnings, attempts: attempt, model: candidates[modelIdx], skipped };
    }
    lastErrors = result.errors;
    messages.push({ role: 'assistant', content: text.slice(0, 20000) }, { role: 'user', content: buildRepairMessage(lastErrors) });
  }
  throw new Error(`The AI reply could not be turned into a scene: ${lastErrors.join(' ')}`);
}

/** Every model in the list failed: say what happened to each. */
function allFailed(skipped: SkippedModel[]): Error {
  if (skipped.length === 1) return new Error(skipped[0].reason);
  return new Error(`All ${skipped.length} models failed. ${skipped.map((s) => `${s.model}: ${s.reason}`).join(' · ')}`);
}

/** A non-retryable error after some models were already skipped: mention them so the message is not misleading. */
function withSkipped(err: unknown, skipped: SkippedModel[]): unknown {
  if (!skipped.length || !(err instanceof Error) || err.name === 'AbortError') return err;
  err.message = `${err.message} (after ${skipped.map((s) => s.model).join(', ')} failed)`;
  return err;
}
