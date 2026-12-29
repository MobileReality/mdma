import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { streamOpenAIAgentMessages } from './agent/openai-agent-client.js';
import {
  PROVIDER_PRESETS,
  chatCompletion,
  keyForPreset,
  streamChatCompletion,
} from './llm-client.js';
import { getDefaultPromptVariantForModel } from './model-prompt-variant.js';
import {
  fetchTrustedRouterModels,
  parseTrustedRouterModels,
  trustedRouterHeaders,
} from './trustedrouter.js';

const messages = [{ role: 'user' as const, content: 'hi' }];
const fetchMock = vi.fn();

function lastRequest() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit | undefined];
  return { url, headers: (init?.headers ?? {}) as Record<string, string> };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TrustedRouter requests', () => {
  const config = { ...PROVIDER_PRESETS.trustedrouter, apiKey: 'sk-tr-test' };

  it('sends chat to its own endpoint with the app name', async () => {
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] })),
    );
    expect(await chatCompletion(config, messages)).toBe('ok');
    expect(lastRequest().url).toBe('https://api.trustedrouter.com/v1/chat/completions');
    expect(lastRequest().headers).toMatchObject({
      Authorization: 'Bearer sk-tr-test',
      'X-Title': 'MDMA',
    });
  });

  it('streams chat with the app name', async () => {
    fetchMock.mockImplementation(async () => new Response('data: [DONE]\n\n'));
    for await (const _chunk of streamChatCompletion(config, messages)) {
      // nothing to read
    }
    expect(lastRequest().headers['X-Title']).toBe('MDMA');
  });

  it('sends the agent loop there with the app name', async () => {
    fetchMock.mockImplementation(async () => new Response('data: [DONE]\n\n'));
    for await (const _event of streamOpenAIAgentMessages(
      'sk-tr-test',
      'trustedrouter/auto',
      'system',
      messages,
      [],
      undefined,
      config.baseUrl,
    )) {
      // nothing to read
    }
    expect(lastRequest().url).toBe('https://api.trustedrouter.com/v1/chat/completions');
    expect(lastRequest().headers['X-Title']).toBe('MDMA');
  });

  it('sends no app name to any other provider', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ choices: [] })));
    for (const [name, preset] of Object.entries(PROVIDER_PRESETS)) {
      if (name === 'trustedrouter') continue;
      await chatCompletion({ ...preset, apiKey: 'sk-test' }, messages);
      expect(lastRequest().headers, name).not.toHaveProperty('X-Title');
    }
    expect(trustedRouterHeaders('https://proxy.example.com/v1')).toEqual({});
  });
});

describe('switching provider preset', () => {
  it('drops the key of the previous provider', () => {
    const openrouter = { ...PROVIDER_PRESETS.openrouter, apiKey: 'sk-or-secret' };
    expect(keyForPreset(openrouter, PROVIDER_PRESETS.trustedrouter)).toBe('');
    const trustedrouter = { ...PROVIDER_PRESETS.trustedrouter, apiKey: 'sk-tr-secret' };
    expect(keyForPreset(trustedrouter, PROVIDER_PRESETS.openai)).toBe('');
  });

  it('keeps the key when the same preset is picked again', () => {
    const config = { ...PROVIDER_PRESETS.trustedrouter, model: 'x/y', apiKey: 'sk-tr-secret' };
    expect(keyForPreset(config, PROVIDER_PRESETS.trustedrouter)).toBe('sk-tr-secret');
  });
});

describe('TrustedRouter model list', () => {
  it('is read from the public list without a key', async () => {
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ data: [{ id: 'vendor/model' }] })),
    );
    expect(await fetchTrustedRouterModels()).toEqual([
      { value: 'vendor/model', label: 'vendor/model', tools: false },
    ]);
    expect(lastRequest().url).toBe(
      'https://api.trustedrouter.com/v1/models?output_modalities=text&view=compact',
    );
    expect(lastRequest().headers).toEqual({});
  });

  it('rejects an error answer, so the shown list stays', async () => {
    fetchMock.mockImplementation(async () => new Response('busy', { status: 503 }));
    await expect(fetchTrustedRouterModels()).rejects.toThrow('503');
  });

  it('marks tool support and skips entries it cannot use', () => {
    expect(
      parseTrustedRouterModels({
        data: [
          { id: 'a/tools', supported_parameters: ['tools', 'max_tokens'] },
          { id: 'a/plain', supported_parameters: 'tools' },
          { id: 'a/plain', supported_parameters: null },
          { id: '' },
          { id: 7 },
          null,
          'text',
        ],
      }),
    ).toEqual([
      { value: 'a/tools', label: 'a/tools', tools: true },
      { value: 'a/plain', label: 'a/plain', tools: false },
    ]);
    for (const payload of [null, undefined, 'text', {}, { data: {} }]) {
      expect(parseTrustedRouterModels(payload)).toEqual([]);
    }
  });

  it('maps its Claude ids to the matching author prompt', () => {
    expect(getDefaultPromptVariantForModel('anthropic/claude-opus-4.8')).toBe('anthropic/opus-4.8');
    expect(getDefaultPromptVariantForModel('anthropic/claude-haiku-4.5')).toBe('anthropic/haiku');
    expect(getDefaultPromptVariantForModel('trustedrouter/auto')).toBe('default');
  });
});
