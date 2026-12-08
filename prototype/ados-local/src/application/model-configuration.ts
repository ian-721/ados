import { createDeepSeekBinding, DeepSeekProvider } from '../cognition/providers/deepseek.js';
import { HttpProviderTransport } from '../cognition/transport.js';
import type { GovernanceModelServices } from '../coordinator/governance.js';

/** The adopted existing recipient is the official host. No routing, discovery or probe. */
export function configuredDeepSeekBinding() {
  const configured = process.env.DEEPSEEK_BASE_URL;
  if (configured && !['https://api.deepseek.com', 'https://api.deepseek.com/v1', 'https://api.deepseek.com/'].includes(configured)) throw new Error('UNSUPPORTED_CAPABILITY:existing DeepSeek recipient requires explicit verification');
  const model = process.env.DEEPSEEK_MODEL ?? 'deepseek-flash';
  if (model !== 'deepseek-flash') throw new Error('UNSUPPORTED_CAPABILITY:configured DeepSeek model has not been adopted for this profile');
  return createDeepSeekBinding({ requestedModel: model,
    compatibleReturnedModels: ['deepseek-flash', 'DeepSeek-V4.1-Flash-1017'],
    endpoint: 'https://api.deepseek.com/chat/completions' });
}
export function configuredModelServices(): GovernanceModelServices {
  return { provider: new DeepSeekProvider(), transport: new HttpProviderTransport(), sourceKind: 'model_api',
    credential: () => {
      const key = process.env.DEEPSEEK_API_KEY;
      if (!key || /[\r\n]/.test(key)) throw new Error('MODEL_CREDENTIAL_UNAVAILABLE:DEEPSEEK_API_KEY must be set locally');
      return key;
    } };
}
