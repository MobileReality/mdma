import { memo, useState } from 'react';
import { AUTHOR_PROMPT_VARIANTS } from '@mobile-reality/mdma-prompt-pack';
import { getDefaultPromptVariantForModel } from '../model-prompt-variant.js';
import { PROVIDER_PRESETS, type LlmConfig } from '../llm-client.js';
import { useTrustedRouterModels } from '../trustedrouter.js';

const MODEL_OPTIONS: Record<string, Array<{ value: string; label: string }>> = {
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
    { value: 'o3-pro', label: 'o3-pro' },
    { value: 'o4-mini', label: 'o4-mini' },
    { value: 'gpt-4.1', label: 'gpt-4.1' },
    { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
    { value: 'gpt-4.1-nano', label: 'gpt-4.1-nano' },
  ],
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
    { value: 'claude-sonnet-4-5-20250929', label: 'claude-sonnet-4.5' },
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
    { value: 'openai/gpt-5.4', label: 'openai/gpt-5.4' },
    { value: 'openai/gpt-5.4-mini', label: 'openai/gpt-5.4-mini' },
    { value: 'anthropic/claude-opus-5.5', label: 'anthropic/claude-opus-5.5' },
    { value: 'anthropic/claude-opus-5', label: 'anthropic/claude-opus-5' },
    { value: 'anthropic/claude-sonnet-5.5', label: 'anthropic/claude-sonnet-5.5' },
    { value: 'anthropic/claude-sonnet-5', label: 'anthropic/claude-sonnet-5' },
    { value: 'anthropic/claude-haiku-5.5', label: 'anthropic/claude-haiku-5.5' },
    { value: 'anthropic/claude-opus-4-6', label: 'anthropic/claude-opus-4.6' },
    { value: 'anthropic/claude-sonnet-4-6', label: 'anthropic/claude-sonnet-4.6' },
    { value: 'meta-llama/llama-4-scout', label: 'meta-llama/llama-4-scout' },
    { value: 'deepseek/deepseek-r1', label: 'deepseek/deepseek-r1' },
    { value: 'qwen/qwen3-235b', label: 'qwen/qwen3-235b' },
  ],
};

function detectProvider(baseUrl: string): string | null {
  for (const [name, preset] of Object.entries(PROVIDER_PRESETS)) {
    if (baseUrl === preset.baseUrl) return name;
  }
  return null;
}

export interface ChatSettingsProps {
  config: LlmConfig;
  onUpdate: (patch: Partial<LlmConfig>) => void;
  onPreset: (name: string) => void;
}

export const ChatSettings = memo(function ChatSettings({
  config,
  onUpdate,
  onPreset,
}: ChatSettingsProps) {
  const [open, setOpen] = useState(false);

  const provider = detectProvider(config.baseUrl);
  const trustedRouterModels = useTrustedRouterModels(open && provider === 'trustedrouter');
  const models =
    provider === 'trustedrouter' ? trustedRouterModels : provider ? MODEL_OPTIONS[provider] : null;
  const isKnownModel = models?.some((m) => m.value === config.model);
  const isCustom = !models || !isKnownModel;
  const missingKey = !config.apiKey;

  return (
    <div className="chat-settings-bar">
      <button
        type="button"
        className="chat-settings-toggle"
        data-open={open ? 'true' : 'false'}
        data-alert={missingKey ? 'true' : undefined}
        onClick={() => setOpen(!open)}
      >
        LLM Settings
        {missingKey && <span className="settings-missing-key">API key required</span>}
      </button>
      {open && (
        <div className="chat-settings">
          <div className="ai-settings-presets">
            {Object.keys(PROVIDER_PRESETS).map((name) => (
              <button
                key={name}
                type="button"
                className={`ai-preset-btn ${config.baseUrl === PROVIDER_PRESETS[name].baseUrl ? 'ai-preset-btn--active' : ''}`}
                onClick={() => onPreset(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="chat-settings-fields">
            <label className="ai-setting">
              <span>API Base URL</span>
              <input
                type="text"
                value={config.baseUrl}
                onChange={(e) => onUpdate({ baseUrl: e.target.value })}
              />
            </label>
            <label className="ai-setting">
              <span>API Key</span>
              <input
                type="password"
                value={config.apiKey}
                onChange={(e) => onUpdate({ apiKey: e.target.value })}
                placeholder="sk-..."
              />
            </label>
            <div className="ai-setting">
              <span>Model</span>
              {models ? (
                <div className="ai-setting-model-group">
                  <select
                    aria-label="Model"
                    value={isCustom ? '__custom__' : config.model}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        onUpdate({ model: '' });
                      } else {
                        onUpdate({
                          model: e.target.value,
                          systemPromptId: getDefaultPromptVariantForModel(e.target.value),
                        });
                      }
                    }}
                  >
                    {models.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                    <option value="__custom__">Custom...</option>
                  </select>
                  {isCustom && (
                    <input
                      type="text"
                      value={config.model}
                      onChange={(e) => onUpdate({ model: e.target.value })}
                      placeholder="Enter model ID..."
                    />
                  )}
                </div>
              ) : (
                <input
                  type="text"
                  value={config.model}
                  onChange={(e) => onUpdate({ model: e.target.value })}
                />
              )}
            </div>
            <label className="ai-setting">
              <span>Optimized System Prompt for:</span>
              <select
                aria-label="Optimized System Prompt"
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
            </label>
          </div>
          <p className="agent-settings-note agent-settings-note--storage">
            🔒 Your API key is stored in your browser&apos;s localStorage only. It is never sent to
            any server other than the AI provider you select.
          </p>
        </div>
      )}
    </div>
  );
});
