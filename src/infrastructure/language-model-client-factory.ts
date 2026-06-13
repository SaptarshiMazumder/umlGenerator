import type { ApplicationConfig } from '../config/application-config.js';
import type { LanguageModelClient } from '../domain/language-model-client.js';
import { BedrockModelClient } from './bedrock-model-client.js';
import { OpenAiModelClient } from './openai-model-client.js';

/**
 * LanguageModelClientFactory — the single composition point that selects an
 * LLM strategy from config. This is what lets you switch providers by
 * changing LLM_PROVIDER; nothing downstream knows which strategy is in use.
 *
 * To add a provider: implement LanguageModelClient and add a case here.
 */
export class LanguageModelClientFactory {
  create(config: ApplicationConfig): LanguageModelClient {
    switch (config.provider) {
      case 'openai': {
        if (!config.openai) {
          throw new Error('OpenAI provider selected but OpenAI settings are missing.');
        }
        return new OpenAiModelClient({
          apiKey: config.openai.apiKey,
          model: config.openai.model,
          baseUrl: config.openai.baseUrl,
          maxOutputTokens: config.maxOutputTokens,
        });
      }
      case 'bedrock': {
        if (!config.bedrock) {
          throw new Error('Bedrock provider selected but Bedrock settings are missing.');
        }
        return new BedrockModelClient({
          region: config.bedrock.region,
          modelId: config.bedrock.modelId,
          maxOutputTokens: config.maxOutputTokens,
        });
      }
      default: {
        const exhaustiveCheck: never = config.provider;
        throw new Error(`Unsupported LLM provider: ${String(exhaustiveCheck)}`);
      }
    }
  }
}
