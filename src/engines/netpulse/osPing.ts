// Phase 7b — parser for OS `ping` command output (Windows + localized Windows
// + iputils). Language-specific keywords are matched as a set; numeric values
// are always parsed from the line, never invented.

export interface PingSample {
  target: string;
  repliesMs: number[];
  minMs: number | null;
  maxMs: number | null;
  averageMs: number | null;
  lossPct: number;
  sent: number;
  received: number;
}

const REPLY_WORDS = [
  'Reply from', 'Réponse de', 'Antwort von', 'Respuesta desde', 'Resposta de',
  'Risposta da', 'Antwoord van', 'رد من',
];
const STATS_WORDS = [
  'statistics', 'statistiques', 'Statistik', 'estadísticas', 'estatísticas',
  'statistieken', 'إحصائيات',
];
const AVERAGE_RE =
  /(?:average|moyenne|mittelwert|media|média|gemiddeld|المتوسط)\s*=\s*(\d+(?:[.,]\d+)?)\s*ms/i;
const LINUX_AVG_RE = /rtt[^=]*=\s*[\d.]+\/([\d.]+)\/([\d.]+)\//i;
const MIN_RE = /(?:Minimum|Mínimo|Minimo|Minimum)\s*=\s*(\d+(?:[.,]\d+)?)\s*ms/i;
const MAX_RE = /(?:Maximum|Máximo|Massimo|Maximum)\s*=\s*(\d+(?:[.,]\d+)?)\s*ms/i;
const LOSS_RE = /(\d+(?:[.,]\d+)?)\s*%\s*(?:loss|perte|verlust|perdidos|perda|persi|verlies|فقدان)/i;
const SENT_RE = /(?:Sent|envoyés|Gesendet|enviados|enviadas|verzonden|أُرسلت)\s*=\s*(\d+)/i;
const RECEIVED_RE = /(?:Received|reçus|Empfangen|recibidos|recebidos|ontvangen|تم استلامها)\s*=\s*(\d+)/i;
const MS_RE = /(\d+(?:[.,]\d+)?)\s*ms/gi;
const HOST_RE = /(?:[0-9a-fA-F]{1,4}:){2,}[0-9a-fA-F:]*|(?:\d{1,3}\.){3}\d{1,3}|[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+){1,}/;

const numeric = (raw: string): number => Number(raw.replace(',', '.'));

export function parsePingOutput(output: string | null | undefined): PingSample | null {
  const text = output ?? '';
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return null;

  const statsLine = lines.find((line) => STATS_WORDS.some((word) => line.toLowerCase().includes(word.toLowerCase())));
  const headerLine = lines.find((line) => /^(ping|pinging|ping de|رد ping)\b/i.test(line)) ?? lines[0];
  const target = ((statsLine?.match(HOST_RE) ?? headerLine.match(HOST_RE) ?? text.match(HOST_RE))?.[0] ?? 'unknown').replace(/:$/, '');

  const repliesMs: number[] = [];
  for (const line of lines) {
    if (STATS_WORDS.some((word) => line.toLowerCase().includes(word.toLowerCase()))) continue;
    const isReply = REPLY_WORDS.some((word) => line.toLowerCase().includes(word.toLowerCase())) || /\b(?:time|temps|zeit|tiempo|tempo|تايم)\s*[=:]\s*\d/i.test(line);
    if (!isReply) continue;
    for (const match of line.matchAll(MS_RE)) repliesMs.push(numeric(match[1]!));
  }

  const linuxRtt = text.match(LINUX_AVG_RE);
  const averageMatch = text.match(AVERAGE_RE);
  const averageMs = averageMatch
    ? numeric(averageMatch[1]!)
    : linuxRtt
      ? numeric(linuxRtt[1]!)
      : repliesMs.length
        ? Math.round((repliesMs.reduce((a, b) => a + b, 0) / repliesMs.length) * 1_000) / 1_000
        : null;
  const minMs = MIN_RE.exec(text)
    ? numeric(MIN_RE.exec(text)![1]!)
    : linuxRtt
      ? numeric(linuxRtt[0].split('=')[1]!.split('/')[0]!)
      : repliesMs.length
        ? Math.min(...repliesMs)
        : null;
  const maxMs = MAX_RE.exec(text)
    ? numeric(MAX_RE.exec(text)![1]!)
    : linuxRtt
      ? numeric(linuxRtt[2]!)
      : repliesMs.length
        ? Math.max(...repliesMs)
        : null;

  const sent = Number(SENT_RE.exec(text)?.[1] ?? repliesMs.length);
  const received = Number(RECEIVED_RE.exec(text)?.[1] ?? repliesMs.length);
  const lossMatch = text.match(LOSS_RE);
  const lossPct = lossMatch
    ? numeric(lossMatch[1]!)
    : sent > 0
      ? Math.round(((sent - received) / sent) * 10_000) / 100
      : 100;

  if (repliesMs.length === 0 && !lossMatch && !SENT_RE.test(text)) return null;
  return { target, repliesMs, minMs, maxMs, averageMs, lossPct, sent, received };
}
