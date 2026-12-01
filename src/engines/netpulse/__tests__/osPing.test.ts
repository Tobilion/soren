// Phase 7b — OS ping output characterization tests (localized Windows included).

import { describe, expect, it } from 'vitest';
import { parsePingOutput } from '../osPing';

const samples: Array<{
  name: string; target: string; output: string; average: number | null; min: number | null; max: number | null;
  loss: number; sent: number; received: number; replies: number;
}> = [
  {
    name: 'Windows English',
    target: '1.1.1.1',
    output: `Pinging 1.1.1.1 with 32 bytes of data:
Reply from 1.1.1.1: bytes=32 time=18ms TTL=56
Reply from 1.1.1.1: bytes=32 time=21ms TTL=56

Ping statistics for 1.1.1.1:
    Packets: Sent = 2, Received = 2, Lost = 0 (0% loss),
Approximate round trip times in milli-seconds:
    Minimum = 18ms, Maximum = 21ms, Average = 19ms`,
    average: 19, min: 18, max: 21, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows English 100% loss',
    target: '1.1.1.1',
    output: `Pinging 1.1.1.1 with 32 bytes of data:
Request timed out.
Request timed out.

Ping statistics for 1.1.1.1:
    Packets: Sent = 2, Received = 0, Lost = 2 (100% loss),`,
    average: null, min: null, max: null, loss: 100, sent: 2, received: 0, replies: 0,
  },
  {
    name: 'Windows French',
    target: '1.1.1.1',
    output: `Envoi d'une requête 'ping' sur 1.1.1.1 avec 32 octets de données :
Réponse de 1.1.1.1 : octets=32 temps=23 ms TTL=56
Réponse de 1.1.1.1 : octets=32 temps=25 ms TTL=56

Statistiques Ping pour 1.1.1.1:
    Paquets : envoyés = 2, reçus = 2, perdus = 0 (0% de perte),
Durée approximative des boucles en millisecondes :
    Minimum = 23ms, Maximum = 25ms, Moyenne = 24ms`,
    average: 24, min: 23, max: 25, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows German',
    target: '1.1.1.1',
    output: `Ping wird ausgeführt für 1.1.1.1 mit 32 Bytes Daten:
Antwort von 1.1.1.1: Bytes=32 Zeit=16ms TTL=56
Antwort von 1.1.1.1: Bytes=32 Zeit=20ms TTL=56

Ping-Statistik für 1.1.1.1:
    Pakete: Gesendet = 2, Empfangen = 2, Verloren = 0 (0% Verlust),
Ca. Zeitangaben in Millisekunden:
    Minimum = 16ms, Maximum = 20ms, Mittelwert = 18ms`,
    average: 18, min: 16, max: 20, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows Spanish',
    target: '1.1.1.1',
    output: `Haciendo ping a 1.1.1.1 con 32 bytes de datos:
Respuesta desde 1.1.1.1: bytes=32 tiempo=19ms TTL=56
Respuesta desde 1.1.1.1: bytes=32 tiempo=17ms TTL=56

Estadísticas de ping para 1.1.1.1:
    Paquetes: enviados = 2, recibidos = 2, perdidos = 0 (0 % perdidos),
Tiempos de ida y vuelta aproximados en milisegundos:
    Mínimo = 17ms, Máximo = 19ms, Media = 18ms`,
    average: 18, min: 17, max: 19, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows Portuguese',
    target: '1.1.1.1',
    output: `Pinging 1.1.1.1 com 32 bytes de dados:
Resposta de 1.1.1.1: bytes=32 tempo=22ms TTL=56
Resposta de 1.1.1.1: bytes=32 tempo=24ms TTL=56

Estatísticas do Ping para 1.1.1.1:
    Pacotes: enviados = 2, recebidos = 2, perdidos = 0 (0% perda),
Aproximativo: Mínimo = 22ms, Máximo = 24ms, Média = 23ms`,
    average: 23, min: 22, max: 24, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows Italian',
    target: '1.1.1.1',
    output: `Ping di 1.1.1.1 con 32 byte di dati:
Risposta da 1.1.1.1: byte=32 tempo=21ms TTL=56
Risposta da 1.1.1.1: byte=32 tempo=27ms TTL=56

Statistiche Ping per 1.1.1.1:
    Pacchetti: Trasmessi = 2, Ricevuti = 2, Persi = 0 (0% persi),
Tempi approssimativi di andata e ritorno in millisecondi:
    Minimo = 21ms, Massimo = 27ms, Media = 24ms`,
    average: 24, min: 21, max: 27, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows Dutch',
    target: '1.1.1.1',
    output: `Pingen naar 1.1.1.1 met 32 bytes gegevens:
Antwoord van 1.1.1.1: bytes=32 tijd=15ms TTL=56
Antwoord van 1.1.1.1: bytes=32 tijd=19ms TTL=56

Ping-statistieken voor 1.1.1.1:
    Pakketten: verzonden = 2, ontvangen = 2, verloren = 0 (0% verlies),
Bij benadering: Minimum = 15ms, Maximum = 19ms, Gemiddeld = 17ms`,
    average: 17, min: 15, max: 19, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows Arabic (RTL)',
    target: '1.1.1.1',
    output: `رد ping إلى 1.1.1.1 مع 32 بايت من البيانات:
رد من 1.1.1.1: بايت=32 تايم=26ms TTL=56
رد من 1.1.1.1: بايت=32 تايم=28ms TTL=56

إحصائيات ping لـ 1.1.1.1:
    الحزم: أُرسلت = 2، تم استلامها = 2، مفقودة = 0 (0% فقدان),
متوسط زمن الرحلة: Minimum = 26ms, Maximum = 28ms, المتوسط = 27ms`,
    average: 27, min: 26, max: 28, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Linux iputils',
    target: '1.1.1.1',
    output: `PING 1.1.1.1 (1.1.1.1) 56(84) bytes of data.
64 bytes from 1.1.1.1: icmp_seq=1 ttl=56 time=14.2 ms
64 bytes from 1.1.1.1: icmp_seq=2 ttl=56 time=15.8 ms

--- 1.1.1.1 ping statistics ---
2 packets transmitted, 2 received, 0% packet loss, time 1001ms
rtt min/avg/max/mdev = 14.200/15.000/15.800/0.800 ms`,
    average: 15, min: 14.2, max: 15.8, loss: 0, sent: 2, received: 2, replies: 2,
  },
  {
    name: 'Windows TTL expired',
    target: '192.168.1.1',
    output: `Pinging 192.168.1.1 with 32 bytes of data:
Reply from 192.168.1.1: TTL expired in transit.
Reply from 192.168.1.1: TTL expired in transit.

Ping statistics for 192.168.1.1:
    Packets: Sent = 2, Received = 0, Lost = 2 (100% loss),`,
    average: null, min: null, max: null, loss: 100, sent: 2, received: 0, replies: 0,
  },
  {
    name: 'Windows IPv6',
    target: '2001:4860:4860::8888',
    output: `Pinging 2001:4860:4860::8888 with 32 bytes of data:
Reply from 2001:4860:4860::8888: time=12ms
Reply from 2001:4860:4860::8888: time=16ms

Ping statistics for 2001:4860:4860::8888:
    Packets: Sent = 2, Received = 2, Lost = 0 (0% loss),
Approximate round trip times in milli-seconds:
    Minimum = 12ms, Maximum = 16ms, Average = 14ms`,
    average: 14, min: 12, max: 16, loss: 0, sent: 2, received: 2, replies: 2,
  },
];

describe('OS ping parser (Phase 7b)', () => {
  it('parses 12 localized, timeout, IPv6 and cross-platform samples', () => {
    for (const sample of samples) {
      const parsed = parsePingOutput(sample.output);
      expect(parsed, sample.name).not.toBeNull();
      expect(parsed?.target, sample.name).toBe(sample.target);
      expect(parsed?.repliesMs, sample.name).toHaveLength(sample.replies);
      expect(parsed?.sent, sample.name).toBe(sample.sent);
      expect(parsed?.received, sample.name).toBe(sample.received);
      expect(parsed?.lossPct, sample.name).toBe(sample.loss);
      if (sample.average !== null) expect(parsed?.averageMs, sample.name).toBeCloseTo(sample.average, 1);
      else expect(parsed?.averageMs, sample.name).toBeNull();
      if (sample.min !== null) expect(parsed?.minMs, sample.name).toBeCloseTo(sample.min, 1);
      else expect(parsed?.minMs, sample.name).toBeNull();
      if (sample.max !== null) expect(parsed?.maxMs, sample.name).toBeCloseTo(sample.max, 1);
      else expect(parsed?.maxMs, sample.name).toBeNull();
    }
  });

  it('returns null for empty or unrelated output', () => {
    expect(parsePingOutput('')).toBeNull();
    expect(parsePingOutput('Something else happened')).toBeNull();
  });
});
