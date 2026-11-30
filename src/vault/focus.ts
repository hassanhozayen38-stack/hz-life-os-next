import type { FocusSessionRecord } from '../types/lifeos';

export async function sendFocusWebhook(url: string, session: FocusSessionRecord) {
  const target = new URL(url);
  if (target.protocol !== 'https:' || target.username || target.password) throw new Error('استخدم رابط Webhook آمنًا (HTTPS)');
  const response = await fetch(target, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer',
    redirect: 'error', body: JSON.stringify({ event: 'focus.completed', id: session.id, durationMinutes: session.durationMinutes, date: session.date }),
  });
  if (!response.ok) throw new Error('تعذر إرسال حدث التركيز (' + response.status + ')');
}

export function startBackgroundSound(type: 'brown' | 'white') {
  const context = new AudioContext();
  const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let smooth = 0;
  for (let index = 0; index < samples.length; index++) {
    const random = Math.random() * 2 - 1;
    smooth = (smooth + 0.02 * random) / 1.02;
    samples[index] = type === 'white' ? random * 0.08 : smooth * 0.5;
  }
  const sound = context.createBufferSource();
  sound.buffer = buffer;
  sound.loop = true;
  sound.connect(context.destination);
  sound.start();
  return () => { sound.stop(); void context.close(); };
}
