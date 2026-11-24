import { executeRegexSync } from './logic';

self.onmessage = (ev: MessageEvent<{ pattern: string; flags: string; sample: string }>) => {
  const { pattern, flags, sample } = ev.data;
  const result = executeRegexSync(pattern, flags, sample);
  self.postMessage(result);
};
