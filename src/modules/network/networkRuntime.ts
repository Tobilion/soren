import type { NetworkPulseSample, Result } from '@/contract';
import type { NetworkService } from '@/services/network/network.types';

type TeardownFn = () => void;

const activeTeardowns = new Set<TeardownFn>();
let suspended = false;

export function registerNetworkSubscription(
  service: NetworkService,
  onPulse: (sample: Result<NetworkPulseSample>) => void,
  onStateChange: () => void,
): () => void {
  suspended = false;
  const unsubPulse = service.subscribePulse(onPulse);
  const unsubState = service.subscribeStateChange(onStateChange);

  let tornDown = false;
  const teardown = () => {
    if (tornDown) return;
    tornDown = true;
    unsubPulse();
    unsubState();
    activeTeardowns.delete(teardown);
  };

  activeTeardowns.add(teardown);
  return teardown;
}

export function suspendNetworkModule(): void {
  suspended = true;
  for (const teardown of Array.from(activeTeardowns)) {
    teardown();
  }
  activeTeardowns.clear();
}

export function resumeNetworkModule(): void {
  suspended = false;
}

export function getActiveNetworkSubscriptionCount(): number {
  return activeTeardowns.size;
}

export function isNetworkModuleSuspended(): boolean {
  return suspended;
}
