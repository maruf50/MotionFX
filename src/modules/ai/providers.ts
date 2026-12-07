/* ==========================================================================
   AI providers — browser-side, bring-your-own-key.
   MotionFX is a static export (no server), so requests go straight from the
   browser to each provider. An optional base URL lets users route a provider
   through their own proxy (e.g. if it blocks browser CORS or to hide the key).
   ========================================================================== */
import Anthropic from '@anthropic-ai/sdk';

export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'deepseek';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Streaming progress reported by every provider. */
export type ProviderEvent =
  /** the provider accepted the request and the response stream is open */
  | { type: 'connected' }
  /** the model is reasoning before it writes (chars = reasoning text seen, 0 when hidden) */
  | { type: 'thinking'; chars: number }
  /** answer text is arriving (chars = total answer characters so far) */
  | { type: 'writing'; chars: number };

export interface GenerateRequest {
  apiKey: string;
  model: string;
  baseUrl?: string;
  system: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
  onEvent?: (event: ProviderEvent) => void;
}

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  defaultModel: string;
  /** shown as quick picks; users can type any model id or load the live list */
  suggestedModels: string[];
  defaultBaseUrl: string;
  keyUrl: string;
  keyHint: string;
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  anthropic: {
    id: 'anthropic',
    label: 'Claude (Anthropic)',
    defaultModel: 'claude-opus-5-5',
    suggestedModels: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
    defaultBaseUrl: 'https://api.anthropic.com',
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyHint: 'sk-ant-…',
  },
  openai: {
    id: 'openai',
    label: 'ChatGPT (OpenAI)',
    defaultModel: 'gpt-5',
    suggestedModels: ['gpt-5', 'gpt-5-mini', 'gpt-4.1'],
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-…',
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini (Google)',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'AIza…',
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    defaultBaseUrl: 'https://api.deepseek.com',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyHint: 'sk-…',
  },
};

export class ProviderError extends Error {
  /**
   * @param modelIssue true when the failure is tied to this model (unknown/unsupported model,
   *   refusal, output cap) so another model may well succeed with the same key.
   */
  constructor(message: string, public status?: number, public modelIssue = false) {
    super(message);
    this.name = 'ProviderError';
  }
}

/**
 * Whether a failed request is worth retrying on a different model.
 * Yes: unknown/unsupported model, overloaded or failing servers, per-model rate limits, refusals, output cap.
 * No: bad key, network/CORS (affects every model), cancellation, other request errors.
 */
export function canTryAnotherModel(err: unknown): boolean {
  if (!(err instanceof ProviderError)) return false;
  if (err.modelIssue) return true;
  const s = err.status;
  return s === 404 || s === 408 || s === 429 || (s !== undefined && s >= 500);
}

/** A model the key can use, as shown in the picker. */
export interface ModelOption {
  id: string;
  /** human name when the provider gives one, else the id */
  label: string;
}

const trimSlash = (u: string) => u.replace(/\/+$/, '');

async function readError(res: Response, provider: string): Promise<ProviderError> {
  let detail = '';
  try {
    const body = await res.json();
    detail = body?.error?.message || body?.message || JSON.stringify(body).slice(0, 300);
  } catch {
    detail = res.statusText;
  }
  const hint =
    res.status === 401 || res.status === 403
      ? ' — check your API key.'
      : res.status === 429
        ? ' — rate limited or out of credit.'
        : res.status === 404
          ? ' — unknown model or endpoint.'
          : '';
  // e.g. OpenAI: 400 "The model `x` does not exist" / "not supported in v1/chat/completions"
  const modelIssue = res.status === 400 && /model/i.test(detail);
  return new ProviderError(`${provider} error ${res.status}: ${detail}${hint}`, res.status, modelIssue);
}

async function safeFetch(url: string, init: RequestInit, provider: string): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new ProviderError(
      `Could not reach ${provider} from the browser (network or CORS). If this keeps happening, set a proxy base URL in AI settings.`
    );
  }
}

/* ---------------- Claude (official SDK) ---------------- */

/** Models that accept output_config.effort and server-side refusal fallbacks. */
const CLAUDE_FALLBACK_MODELS = ['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5'];

function claudeClient(apiKey: string, baseUrl?: string) {
  return new Anthropic({
    apiKey,
    baseURL: baseUrl ? trimSlash(baseUrl) : undefined,
    // The user's own key, entered in their own browser for this static app.
    dangerouslyAllowBrowser: true,
  });
}

async function generateClaude(req: GenerateRequest): Promise<string> {
  const client = claudeClient(req.apiKey, req.baseUrl);
  const modern = CLAUDE_FALLBACK_MODELS.includes(req.model);
  try {
    const stream = client.beta.messages.stream(
      {
        model: req.model,
        max_tokens: 64000,
        system: req.system,
        messages: req.messages,
        ...(modern
          ? {
              output_config: { effort: 'medium' as const },
              betas: ['server-side-fallback-2026-07-01'],
              fallbacks: 'default' as const,
            }
          : {}),
      },
      { signal: req.signal }
    );
    let chars = 0;
    let thinkingChars = 0;
    stream.on('connect', () => req.onEvent?.({ type: 'connected' }));
    stream.on('streamEvent', (event) => {
      if (event.type === 'content_block_start' && event.content_block.type === 'thinking') {
        req.onEvent?.({ type: 'thinking', chars: thinkingChars });
      }
    });
    stream.on('thinking', (delta) => {
      thinkingChars += delta.length;
      req.onEvent?.({ type: 'thinking', chars: thinkingChars });
    });
    stream.on('text', (delta) => {
      chars += delta.length;
      req.onEvent?.({ type: 'writing', chars });
    });
    const message = await stream.finalMessage();
    if (message.stop_reason === 'refusal') {
      throw new ProviderError('Claude declined this request. Try rephrasing the prompt.', undefined, true);
    }
    return message.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (error instanceof Anthropic.AuthenticationError) throw new ProviderError('Claude: invalid API key.', 401);
    if (error instanceof Anthropic.BadRequestError && /model/i.test(error.message)) {
      throw new ProviderError(`Claude error 400: ${error.message}`, 400, true);
    }
    if (error instanceof Anthropic.NotFoundError) throw new ProviderError(`Claude: unknown model "${req.model}".`, 404);
    if (error instanceof Anthropic.RateLimitError) throw new ProviderError('Claude: rate limited or out of credit — try again shortly.', 429);
    if (error instanceof Anthropic.APIConnectionError) {
      throw new ProviderError('Could not reach Claude from the browser (network). Check your connection or proxy base URL.');
    }
    if (error instanceof Anthropic.APIError) throw new ProviderError(`Claude error ${error.status}: ${error.message}`, error.status);
    throw error;
  }
}

/* ---------------- Server-sent events ---------------- */

/** Reads an SSE response body and yields each `data:` payload as parsed JSON. */
async function* readSSE(res: Response): AsyncGenerator<unknown> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const parse = function* (chunk: string) {
    const data = chunk
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n');
    if (!data || data === '[DONE]') return;
    try {
      yield JSON.parse(data);
    } catch {
      /* ignore keep-alives / partial garbage */
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.search(/\r?\n\r?\n/)) >= 0) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '');
      yield* parse(chunk);
    }
  }
  if (buffer.trim()) yield* parse(buffer);
}

/* ---------------- OpenAI-compatible (OpenAI, DeepSeek) ---------------- */

interface ChatChunk {
  choices?: { delta?: { content?: string | null; reasoning_content?: string | null; refusal?: string | null }; finish_reason?: string | null }[];
  error?: { message?: string };
}

async function generateOpenAICompatible(req: GenerateRequest, provider: ProviderInfo): Promise<string> {
  const base = trimSlash(req.baseUrl || provider.defaultBaseUrl);
  const body: Record<string, unknown> = {
    model: req.model,
    messages: [{ role: 'system', content: req.system }, ...req.messages],
    response_format: { type: 'json_object' },
    stream: true,
  };
  // DeepSeek's default output cap is small; scenes need room.
  if (provider.id === 'deepseek') body.max_tokens = 8192;

  const res = await safeFetch(
    `${base}/chat/completions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${req.apiKey}` },
      body: JSON.stringify(body),
      signal: req.signal,
    },
    provider.label
  );
  if (!res.ok) throw await readError(res, provider.label);
  req.onEvent?.({ type: 'connected' });

  let text = '';
  let reasoning = 0;
  let refusal = '';
  let finish: string | null | undefined;
  for await (const raw of readSSE(res)) {
    const chunk = raw as ChatChunk;
    if (chunk.error) throw new ProviderError(`${provider.label} error: ${chunk.error.message ?? 'stream failed'}`);
    const choice = chunk.choices?.[0];
    if (!choice) continue;
    const d = choice.delta;
    if (d?.reasoning_content) {
      reasoning += d.reasoning_content.length;
      req.onEvent?.({ type: 'thinking', chars: reasoning });
    }
    if (d?.refusal) refusal += d.refusal;
    if (d?.content) {
      text += d.content;
      req.onEvent?.({ type: 'writing', chars: text.length });
    }
    if (choice.finish_reason) finish = choice.finish_reason;
  }
  if (refusal) throw new ProviderError(`${provider.label} declined: ${refusal}`, undefined, true);
  if (finish === 'length') {
    throw new ProviderError(`${provider.label} ran out of output tokens. Ask for a simpler scene or pick a larger model.`, undefined, true);
  }
  return text;
}

/* ---------------- Gemini ---------------- */

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

async function generateGemini(req: GenerateRequest): Promise<string> {
  const p = PROVIDERS.gemini;
  const base = trimSlash(req.baseUrl || p.defaultBaseUrl);
  const model = req.model.replace(/^models\//, '');
  const res = await safeFetch(
    `${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': req.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32768 },
      }),
      signal: req.signal,
    },
    p.label
  );
  if (!res.ok) throw await readError(res, p.label);
  req.onEvent?.({ type: 'connected' });

  let text = '';
  let thought = 0;
  let finish: string | undefined;
  let blocked: string | undefined;
  let gotCandidate = false;
  for await (const raw of readSSE(res)) {
    const chunk = raw as GeminiChunk;
    if (chunk.error) throw new ProviderError(`Gemini error: ${chunk.error.message ?? 'stream failed'}`);
    if (chunk.promptFeedback?.blockReason) blocked = chunk.promptFeedback.blockReason;
    const cand = chunk.candidates?.[0];
    if (!cand) continue;
    gotCandidate = true;
    (cand.content?.parts || []).forEach((part) => {
      if (!part.text) return;
      if (part.thought) {
        thought += part.text.length;
        req.onEvent?.({ type: 'thinking', chars: thought });
      } else {
        text += part.text;
        req.onEvent?.({ type: 'writing', chars: text.length });
      }
    });
    if (cand.finishReason) finish = cand.finishReason;
  }
  if (!gotCandidate) throw new ProviderError(`Gemini returned no result${blocked ? ` (blocked: ${blocked})` : ''}.`, undefined, true);
  if (finish === 'MAX_TOKENS') throw new ProviderError('Gemini ran out of output tokens. Ask for a simpler scene.', undefined, true);
  return text;
}

/* ---------------- Public API ---------------- */

export function generate(provider: ProviderId, req: GenerateRequest): Promise<string> {
  switch (provider) {
    case 'anthropic':
      return generateClaude(req);
    case 'gemini':
      return generateGemini(req);
    case 'openai':
    case 'deepseek':
      return generateOpenAICompatible(req, PROVIDERS[provider]);
  }
}

/** OpenAI lists every model on the account; keep the ones that work with chat completions. */
const OPENAI_CHAT = /^(gpt-|o\d|chatgpt-)/;
const OPENAI_NOT_CHAT = /(embedding|whisper|tts|dall-e|image|audio|realtime|transcribe|moderation|search|instruct|codex|computer-use|deep-research)/;
/** Gemini models that generate content but not text scenes. */
const GEMINI_NOT_TEXT = /(embedding|aqa|tts|image|imagen|veo|live|native-audio)/;

/** Live model list for the key, so users only see (and fall back to) models they can actually call. */
export async function listModels(provider: ProviderId, apiKey: string, baseUrl?: string): Promise<ModelOption[]> {
  const info = PROVIDERS[provider];
  if (provider === 'anthropic') {
    const client = claudeClient(apiKey, baseUrl);
    const out: ModelOption[] = [];
    try {
      for await (const m of client.models.list()) out.push({ id: m.id, label: m.display_name || m.id });
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) throw new ProviderError('Claude: invalid API key.', 401);
      if (error instanceof Anthropic.APIConnectionError) {
        throw new ProviderError('Could not reach Claude from the browser (network). Check your connection or proxy base URL.');
      }
      if (error instanceof Anthropic.APIError) throw new ProviderError(`Claude error ${error.status}: ${error.message}`, error.status);
      throw error;
    }
    return out;
  }
  const base = trimSlash(baseUrl || info.defaultBaseUrl);
  if (provider === 'gemini') {
    const res = await safeFetch(`${base}/models?pageSize=1000`, { headers: { 'x-goog-api-key': apiKey } }, info.label);
    if (!res.ok) throw await readError(res, info.label);
    const data = await res.json();
    const all: ModelOption[] = (data?.models || [])
      .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m: { name: string; displayName?: string }) => {
        const id = m.name.replace(/^models\//, '');
        return { id, label: m.displayName || id };
      });
    const text = all.filter((m) => !GEMINI_NOT_TEXT.test(m.id));
    return text.length ? text : all;
  }
  const res = await safeFetch(`${base}/models`, { headers: { Authorization: `Bearer ${apiKey}` } }, info.label);
  if (!res.ok) throw await readError(res, info.label);
  const data = await res.json();
  const all = ((data?.data || []) as { id: string; created?: number }[])
    .slice()
    .sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id.localeCompare(b.id));
  const chat = provider === 'openai' ? all.filter((m) => OPENAI_CHAT.test(m.id) && !OPENAI_NOT_CHAT.test(m.id)) : all;
  // a custom proxy may name models differently: never filter the list down to nothing
  return (chat.length ? chat : all).map((m) => ({ id: m.id, label: m.id }));
}

/** Recommended models first (in our order), then the rest as the provider listed them. */
export function rankModels(provider: ProviderId, models: ModelOption[]): ModelOption[] {
  const rec = PROVIDERS[provider].suggestedModels;
  const picked = rec.map((id) => models.find((m) => m.id === id)).filter((m): m is ModelOption => !!m);
  return [...picked, ...models.filter((m) => !rec.includes(m.id))];
}

/** How many other models to try after the chosen one fails. */
export const MAX_FALLBACK_MODELS = 2;

/**
 * Models to try, in order, if `selected` fails: recommended models the key can use first,
 * then other available ones. Uses the recommended list when the live list is unknown.
 */
export function fallbackModels(provider: ProviderId, selected: string, available?: ModelOption[]): string[] {
  const pool = available?.length ? rankModels(provider, available).map((m) => m.id) : PROVIDERS[provider].suggestedModels;
  return pool.filter((id) => id !== selected).slice(0, MAX_FALLBACK_MODELS);
}
