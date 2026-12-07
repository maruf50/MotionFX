import { ChatTurn, ProviderEvent, ProviderId, generate } from './providers';
import { SYSTEM_PROMPT, buildRepairMessage, buildUserMessage } from './prompt';
import { extractJson, validateScene } from './validate';
import { BuiltScene, buildScene } from './sceneBuilder';

export { PROVIDERS, listModels, ProviderError } from './providers';
export type { ProviderId } from './providers';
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
}

export interface GenerateSceneOptions {
  provider: ProviderId;
  apiKey: string;
  model: string;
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

  const report = (stage: GenStage, attempt: number, chars = 0, thinkingChars = 0) => {
    last = Math.max(last, estimate(stage, attempt, chars));
    opts.onProgress?.({ stage, attempt, chars, thinkingChars, percent: Math.round(last) });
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

    const text = await generate(opts.provider, {
      apiKey: opts.apiKey,
      model: opts.model,
      baseUrl: opts.baseUrl,
      system: SYSTEM_PROMPT,
      messages,
      signal: opts.signal,
      onEvent,
    });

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
      return { scene, warnings: result.warnings, attempts: attempt };
    }
    lastErrors = result.errors;
    messages.push({ role: 'assistant', content: text.slice(0, 20000) }, { role: 'user', content: buildRepairMessage(lastErrors) });
  }
  throw new Error(`The AI reply could not be turned into a scene: ${lastErrors.join(' ')}`);
}
