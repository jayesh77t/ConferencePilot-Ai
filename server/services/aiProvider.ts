import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import type { ProviderMode } from '../../src/shared/types.ts';

export type { ProviderMode };

export interface ProviderStatus {
  activeMode: ProviderMode;
  groqConfigured: boolean;
  grokConfigured: boolean;
  geminiConfigured: boolean;
  groqModel: string | null;
  grokModel: string | null;
  geminiModel: string;
}

const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_GROK_BASE_URL = 'https://api.x.ai/v1';
const DEFAULT_GROK_MODEL = 'grok-3';
const GEMINI_MODEL = 'gemini-4-hydrogen';

function isValidKey(val?: string): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'MY_GEMINI_API_KEY' || trimmed === 'YOUR_KEY_HERE') return false;
  return trimmed.length > 8;
}

export function getProviderStatus(): ProviderStatus {
  const groqConfigured = isValidKey(process.env.GROQ_API_KEY);
  const grokConfigured = isValidKey(process.env.GROK_API_KEY);
  const geminiConfigured = isValidKey(process.env.GEMINI_API_KEY);
  const activeMode: ProviderMode = groqConfigured
    ? 'groq'
    : grokConfigured
    ? 'grok'
    : geminiConfigured
    ? 'gemini'
    : 'demo';

  return {
    activeMode,
    groqConfigured,
    grokConfigured,
    geminiConfigured,
    groqModel: groqConfigured ? process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL : null,
    grokModel: grokConfigured ? process.env.GROK_MODEL || DEFAULT_GROK_MODEL : null,
    geminiModel: GEMINI_MODEL,
  };
}

export function sanitizeUserPromptBlock(text: string, maxLen = 2000): string {
  return text
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/```/g, '')
    .slice(0, maxLen)
    .trim();
}

function extractJsonObject(raw: string): string {
  const cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

async function callOpenAiCompatibleJson(
  providerName: string,
  apiKey: string,
  baseUrl: string,
  model: string,
  systemInstruction: string,
  userPrompt: string,
  timeoutMs = 25000
): Promise<string> {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${cleanBase}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`${providerName} error ${res.status}: ${errText.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(`${providerName} returned empty completion`);
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqJson(systemInstruction: string, userPrompt: string, timeoutMs = 25000): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!isValidKey(apiKey)) {
    throw new Error('GROQ_API_KEY is not configured');
  }
  return callOpenAiCompatibleJson(
    'Groq Cloud',
    apiKey!,
    process.env.GROQ_BASE_URL || DEFAULT_GROQ_BASE_URL,
    process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
    systemInstruction,
    userPrompt,
    timeoutMs
  );
}

async function callGrokJson(systemInstruction: string, userPrompt: string, timeoutMs = 25000): Promise<string> {
  const apiKey = process.env.GROK_API_KEY?.trim();
  if (!isValidKey(apiKey)) {
    throw new Error('GROK_API_KEY is not configured');
  }
  return callOpenAiCompatibleJson(
    'xAI Grok',
    apiKey!,
    process.env.GROK_BASE_URL || DEFAULT_GROK_BASE_URL,
    process.env.GROK_MODEL || DEFAULT_GROK_MODEL,
    systemInstruction,
    userPrompt,
    timeoutMs
  );
}

async function callGeminiJson(systemInstruction: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!isValidKey(apiKey)) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
    },
  });

  if (!response.text) {
    throw new Error('Gemini API returned empty text');
  }
  return response.text;
}

export async function executeStructuredAgentPrompt<T>(
  systemInstruction: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  preferredMode?: ProviderMode
): Promise<{ data: T; providerUsed: ProviderMode } | null> {
  const status = getProviderStatus();
  const mode = preferredMode ?? status.activeMode;

  if (mode === 'demo') {
    return null;
  }

  const attemptProvider = async (
    target: 'groq' | 'grok' | 'gemini'
  ): Promise<{ data: T; providerUsed: ProviderMode }> => {
    const raw =
      target === 'groq'
        ? await callGroqJson(systemInstruction, userPrompt)
        : target === 'grok'
        ? await callGrokJson(systemInstruction, userPrompt)
        : await callGeminiJson(systemInstruction, userPrompt);

    const parsedJson = JSON.parse(extractJsonObject(raw));
    const validated = schema.parse(parsedJson);
    return { data: validated, providerUsed: target };
  };

  // Ordered fallback chain starting at preferredMode (or highest-priority configured provider)
  const order: Array<'groq' | 'grok' | 'gemini'> =
    mode === 'grok'
      ? ['grok', 'gemini']
      : mode === 'gemini'
      ? ['gemini']
      : ['groq', 'grok', 'gemini'];

  for (const target of order) {
    const configured =
      target === 'groq'
        ? status.groqConfigured
        : target === 'grok'
        ? status.grokConfigured
        : status.geminiConfigured;

    if (!configured) continue;
    try {
      return await attemptProvider(target);
    } catch {
      // Fall through cleanly to next provider in chain
    }
  }

  return null;
}
