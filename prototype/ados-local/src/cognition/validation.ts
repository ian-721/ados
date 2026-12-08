import { PHASE2_MODEL_LIMITS, type ModelCallLimits } from './provider.js';

export function validateProviderEndpoint(endpoint: string, allowLoopbackHttp = false): URL {
  const url = new URL(endpoint);
  const loopback = ['127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(allowLoopbackHttp && loopback && url.protocol === 'http:')) || url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') throw new Error('UNSUPPORTED_PROVIDER_ENDPOINT');
  return url;
}
export function validateModelCallLimits(limits: ModelCallLimits): void {
  for (const key of Object.keys(PHASE2_MODEL_LIMITS) as (keyof ModelCallLimits)[]) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 1 || limits[key] > PHASE2_MODEL_LIMITS[key]) throw new Error('UNSUPPORTED_MODEL_LIMIT');
  }
}
