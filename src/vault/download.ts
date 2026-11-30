import { decodeBase64 } from './markdown';
import { nativeRequest, platform } from './platform';

export async function downloadText(name: string, text: string, type = 'text/plain') {
  if (platform !== 'Web') {
    await nativeRequest('export.text', { name, text, type });
    return;
  }
  const uri = URL.createObjectURL(new Blob([type === 'image/jpeg' ? decodeBase64(text) : text], { type }));
  const anchor = document.createElement('a');
  anchor.href = uri;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(uri), 1000);
}
