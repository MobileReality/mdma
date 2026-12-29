import { AUTHOR_PROMPT_VARIANTS } from '@mobile-reality/mdma-prompt-pack';
import { memo, useState } from 'react';
import { getDefaultPromptVariantForModel } from '../model-prompt-variant.js';
import { TRUSTEDROUTER_FALLBACK_MODELS, useTrustedRouterModels } from '../trustedrouter.js';
import type { AnthropicConfig } from './anthropic-client.js';

const OWN_MODEL_URL_PLACEHOLDER = 'https://your-deployment.example.com/v1';

const PROVIDER_MODELS: Record<string, Array<{ value: string; label: string }>> = {
  anthropic: [
    { value: 'claude-opus-5-5', label: 'claude-opus-5.5' },
    { value: 'claude-opus-5', label: 'claude-opus-5' },
    { value: 'claude-sonnet-5-5', label: 'claude-sonnet-5.5' },
    { value: 'claude-sonnet-5', label: 'claude-sonnet-5' },
    { value: 'claude-haiku-5-5', label: 'claude-haiku-5.5' },
    { value: 'claude-opus-4-8', label: 'claude-opus-4.8' },
    { value: 'claude-opus-4-7', label: 'claude-opus-4.7' },
    { value: 'claude-opus-4-6', label: 'claude-opus-4.6' },
    { value: 'claude-sonnet-4-6', label: 'claude-sonnet-4.6' },
    { value: 'claude-haiku-4-5-20251001', label: 'claude-haiku-4.5' },
    { value: 'claude-fable-5', label: 'claude-fable-5' },
  ],
  openai: [
    { value: 'gpt-6.1-sol', label: 'gpt-6.1-sol' },
    { value: 'gpt-6-sol', label: 'gpt-6-sol' },
    { value: 'gpt-5.6-sol', label: 'gpt-5.6-sol' },
    { value: 'gpt-5.6-terra', label: 'gpt-5.6-terra' },
    { value: 'gpt-5.6-luna', label: 'gpt-5.6-luna' },
    { value: 'gpt-5.5', label: 'gpt-5.5' },
    { value: 'gpt-5.5-pro', label: 'gpt-5.5-pro' },
    { value: 'gpt-5', label: 'gpt-5' },
    { value: 'gpt-5.4', label: 'gpt-5.4' },
    { value: 'gpt-5.4-mini', label: 'gpt-5.4-mini' },
    { value: 'gpt-5.4-nano', label: 'gpt-5.4-nano' },
    { value: 'gpt-5.2', label: 'gpt-5.2' },
    { value: 'gpt-5.1', label: 'gpt-5.1' },
    { value: 'gpt-5-mini', label: 'gpt-5-mini' },
    { value: 'o3', label: 'o3' },
    { value: 'o4-mini', label: 'o4-mini' },
    { value: 'gpt-4.1', label: 'gpt-4.1' },
    { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
  ],
  openrouter: [
    { value: 'google/gemini-3.8-flash', label: 'google/gemini-3.8-flash' },
    { value: 'google/gemini-3.7-flash', label: 'google/gemini-3.7-flash' },
    { value: 'google/gemini-3.5-flash', label: 'google/gemini-3.5-flash' },
    { value: 'google/gemini-3.1-pro-preview', label: 'google/gemini-3.1-pro-preview' },
    {
      value: 'google/gemini-3.1-flash-lite-preview',
      label: 'google/gemini-3.1-flash-lite-preview',
    },
    { value: 'google/gemini-3-flash-preview', label: 'google/gemini-3-flash-preview' },
    { value: 'google/gemini-2.5-pro', label: 'google/gemini-2.5-pro' },
    { value: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash' },
    { value: 'google/gemini-2.5-flash-lite', label: 'google/gemini-2.5-flash-lite' },
    { value: 'x-ai/grok-4.7', label: 'x-ai/grok-4.7' },
    { value: 'x-ai/grok-4.6', label: 'x-ai/grok-4.6' },
    { value: 'x-ai/grok-4.5', label: 'x-ai/grok-4.5' },
    { value: 'x-ai/grok-4.20', label: 'x-ai/grok-4.20' },
    { value: 'x-ai/grok-4.3', label: 'x-ai/grok-4.3' },
    { value: 'openai/gpt-6.1-sol', label: 'openai/gpt-6.1-sol' },
    { value: 'openai/gpt-6-sol', label: 'openai/gpt-6-sol' },
    { value: 'openai/gpt-5.6-terra', label: 'openai/gpt-5.6-terra' },
    { value: 'openai/gpt-5.6-luna', label: 'openai/gpt-5.6-luna' },
    { value: 'anthropic/claude-opus-5.5', label: 'anthropic/claude-opus-5.5' },
    { value: 'anthropic/claude-opus-5', label: 'anthropic/claude-opus-5' },
    { value: 'anthropic/claude-sonnet-5.5', label: 'anthropic/claude-sonnet-5.5' },
    { value: 'anthropic/claude-sonnet-5', label: 'anthropic/claude-sonnet-5' },
    { value: 'anthropic/claude-haiku-5.5', label: 'anthropic/claude-haiku-5.5' },
  ],
  // Replaced by the live list once it has loaded.
  trustedrouter: TRUSTEDROUTER_FALLBACK_MODELS,
  'own-model': [{ value: 'mdma-26b', label: 'mdma-26b (our MDMA model)' }],
};

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: 'anthropic',
  openai: 'openai',
  openrouter: 'openrouter',
  trustedrouter: 'trustedrouter',
  'own-model': 'own MDMA model',
};

const DEFAULT_MODELS: Record<string, string> = {
  anthropic: 'claude-sonnet-4-6',
  openai: 'gpt-5.5',
  openrouter: 'google/gemini-3.1-pro-preview',
  trustedrouter: 'trustedrouter/auto',
  'own-model': 'mdma-26b',
};

const API_KEY_LABELS: Record<string, string> = {
  anthropic: 'Anthropic API Key',
  openai: 'OpenAI API Key',
  openrouter: 'OpenRouter API Key',
  trustedrouter: 'TrustedRouter API Key',
};

const API_KEY_PLACEHOLDERS: Record<string, string> = {
  anthropic: 'sk-ant-...',
  openai: 'sk-...',
  openrouter: 'sk-or-...',
  trustedrouter: 'sk-tr-...',
};

function getApiKey(config: AnthropicConfig, provider: string): string {
  if (provider === 'openai') return config.openaiApiKey ?? '';
  if (provider === 'openrouter') return config.openrouterApiKey ?? '';
  if (provider === 'trustedrouter') return config.trustedrouterApiKey ?? '';
  return config.apiKey;
}

function apiKeyPatch(provider: string, value: string): Partial<AnthropicConfig> {
  if (provider === 'openai') return { openaiApiKey: value };
  if (provider === 'openrouter') return { openrouterApiKey: value };
  if (provider === 'trustedrouter') return { trustedrouterApiKey: value };
  return { apiKey: value };
}

export interface AgentSettingsProps {
  config: AnthropicConfig;
  onUpdate: (patch: Partial<AnthropicConfig>) => void;
}

export const AgentSettings = memo(function AgentSettings({ config, onUpdate }: AgentSettingsProps) {
  const [open, setOpen] = useState(false);

  const provider = config.provider ?? 'anthropic';
  const trustedRouterModels = useTrustedRouterModels(open && provider === 'trustedrouter');
  const models =
    provider === 'trustedrouter'
      ? // The agent works through tool calls; keep the saved model selectable while the list loads.
        trustedRouterModels.filter((m) => m.tools || m.value === config.model)
      : (PROVIDER_MODELS[provider] ?? []);
  const isListed = models.some((m) => m.value === config.model);
  // Our own endpoint has auth off, so it never needs a key.
  const needsKey = provider !== 'own-model';
  const missingKey = needsKey && !getApiKey(config, provider);

  function switchProvider(next: NonNullable<AnthropicConfig['provider']>) {
    if (next === provider) return;
    const defaultModel = DEFAULT_MODELS[next];
    onUpdate({
      provider: next,
      model: defaultModel,
      systemPromptId: getDefaultPromptVariantForModel(defaultModel),
    });
  }

  return (
    <div className="chat-settings-bar">
      <button
        type="button"
        className="chat-settings-toggle"
        data-open={open ? 'true' : 'false'}
        data-alert={missingKey ? 'true' : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        Agent Settings
        {missingKey && <span className="settings-missing-key">API key required</span>}
      </button>
      {open && (
        <div className="chat-settings">
          <div className="ai-settings-presets">
            {(Object.keys(PROVIDER_MODELS) as NonNullable<AnthropicConfig['provider']>[]).map(
              (p) => (
                <button
                  key={p}
                  type="button"
                  className={`ai-preset-btn ${provider === p ? 'ai-preset-btn--active' : ''}`}
                  onClick={() => switchProvider(p)}
                >
                  {PROVIDER_LABELS[p] ?? p}
                </button>
              ),
            )}
          </div>
          <div className="chat-settings-fields">
            {needsKey ? (
              <label className="ai-setting">
                <span>{API_KEY_LABELS[provider]}</span>
                <input
                  type="password"
                  value={getApiKey(config, provider)}
                  onChange={(e) => onUpdate(apiKeyPatch(provider, e.target.value))}
                  placeholder={API_KEY_PLACEHOLDERS[provider]}
                />
              </label>
            ) : (
              <label className="ai-setting">
                <span>Model endpoint URL</span>
                <input
                  type="text"
                  value={config.ownModelBaseUrl ?? ''}
                  onChange={(e) => onUpdate({ ownModelBaseUrl: e.target.value })}
                  placeholder={OWN_MODEL_URL_PLACEHOLDER}
                  spellCheck={false}
                  autoComplete="off"
                />
              </label>
            )}
            <div className="ai-setting">
              <span>Model</span>
              <select
                aria-label="Model"
                value={config.model}
                onChange={(e) =>
                  onUpdate({
                    model: e.target.value,
                    systemPromptId: getDefaultPromptVariantForModel(e.target.value),
                  })
                }
              >
                {provider === 'trustedrouter' && !isListed && (
                  <option value={config.model}>{config.model}</option>
                )}
                {models.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            {provider === 'anthropic' && (
              <label className="ai-setting">
                <span>Thinking budget (tokens)</span>
                <input
                  type="number"
                  min={1024}
                  max={32000}
                  step={1024}
                  value={config.thinkingBudget ?? 8000}
                  onChange={(e) => onUpdate({ thinkingBudget: Number(e.target.value) })}
                />
              </label>
            )}
            <div className="ai-setting">
              <span>System prompt variant</span>
              {provider === 'own-model' ? (
                // The own MDMA model uses its own fixed Gemma-aligned prompt, so
                // the variant is locked.
                <select aria-label="System prompt variant" value="mdma-dsl" disabled>
                  <option value="mdma-dsl">MDMA DSL Variant</option>
                </select>
              ) : (
                <select
                  aria-label="System prompt variant"
                  value={config.systemPromptId ?? AUTHOR_PROMPT_VARIANTS[0].id}
                  onChange={(e) => onUpdate({ systemPromptId: e.target.value })}
                  title={
                    AUTHOR_PROMPT_VARIANTS.find(
                      (v) => v.id === (config.systemPromptId ?? AUTHOR_PROMPT_VARIANTS[0].id),
                    )?.description
                  }
                >
                  {AUTHOR_PROMPT_VARIANTS.map((v) => (
                    <option key={v.id} value={v.id} title={v.description}>
                      {v.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="ai-setting-toggle-group">
              <label className="ai-setting ai-setting--toggle">
                <span>External data sources</span>
                <input
                  type="checkbox"
                  aria-describedby="external-data-sources-note"
                  checked={config.externalDataSources ?? false}
                  onChange={(e) => onUpdate({ externalDataSources: e.target.checked })}
                />
              </label>
              <p id="external-data-sources-note" className="agent-settings-note">
                Lets the agent reference prepared sources instead of inventing data: an incidents
                table, countries select options and sales data as a chart or a table.
              </p>
            </div>
          </div>
          {provider === 'own-model' && (
            <p className="agent-settings-note">
              The entire agent runs on your self-hosted <strong>MDMA model</strong> endpoint
              (OpenAI-compatible, tool-calling enabled) — no third-party model is called. Enter the
              deployed model URL above; leave it blank to use the default. The <code>/v1</code>{' '}
              suffix is added automatically.
            </p>
          )}
          <p className="agent-settings-note agent-settings-note--storage">
            🔒 Your API key is stored in your browser&apos;s localStorage only. It is never sent to
            any server other than the AI provider you select.
          </p>
        </div>
      )}
    </div>
  );
});
