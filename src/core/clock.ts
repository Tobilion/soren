import { getMockControls } from '@/services/mockControls/mockControls.store';

export function nowMs(): number {
  return Date.now() + getMockControls().clockOffsetMs;
}

export function nowDate(): Date {
  return new Date(nowMs());
}
