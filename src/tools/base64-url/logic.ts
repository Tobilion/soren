export type CodecMode = 'base64' | 'url';

export function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

export function decodeUtf8Base64(b64: string): { ok: true; text: string } | { ok: false; error: string } {
  try {
    const binary = atob(b64.trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, error: 'Invalid Base64 or malformed UTF-8 byte sequence' };
  }
}

export function encodeUrlComponentSafe(text: string): string {
  return encodeURIComponent(text);
}

export function decodeUrlComponentSafe(raw: string): { ok: true; text: string } | { ok: false; error: string } {
  try {
    return { ok: true, text: decodeURIComponent(raw) };
  } catch {
    return { ok: false, error: 'Malformed URL percent-encoding' };
  }
}
