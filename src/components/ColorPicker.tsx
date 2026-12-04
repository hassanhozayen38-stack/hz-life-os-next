import { useState } from 'react';
import { Picker, type PickerProps } from './Picker';

const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
const colors = [
  ['#0277b5', 'أزرق'], ['#4f46e5', 'نيلي'], ['#7c3aed', 'بنفسجي'], ['#be185d', 'وردي'],
  ['#be123c', 'أحمر'], ['#b45309', 'ذهبي'], ['#047857', 'أخضر'], ['#0f766e', 'تركوازي'],
] as const;
const channels = ['أحمر', 'أخضر', 'أزرق'];

export function ColorField(props: PickerProps) {
  return <Picker {...props} display={value => <span className="block h-5 min-w-6 rounded border border-slate-500/50" style={{ backgroundColor: value }} />}>
    {(current, select) => <ColorChoice current={current} select={select} />}
  </Picker>;
}

function ColorChoice({ current, select }: { current: string; select: (value: string) => void }) {
  const [hex, setHex] = useState(isHex(current) ? current.toLowerCase() : '#000000');
  const valid = isHex(hex);
  const rgb = [1, 3, 5].map(start => valid ? parseInt(hex.slice(start, start + 2), 16) : 0);
  return <div className="space-y-3 px-1">
    <div className="grid grid-cols-8 gap-1">
      {colors.map(([value, name]) => <button key={value} type="button" className="hz-picker-action h-9"
        aria-label={name} aria-pressed={value === hex} style={{ backgroundColor: value }} onClick={() => setHex(value)}>
        {value === hex && <span className="text-white" aria-hidden="true">✓</span>}
      </button>)}
    </div>
    {channels.map((name, index) => <label key={name} className="flex items-center gap-2 text-sm">
      <span className="w-12">{name}</span>
      <input type="range" min="0" max="255" value={rgb[index]} dir="ltr" className="flex-1"
        onChange={event => {
          const next = rgb.map((channel, part) => part === index ? Number(event.target.value) : channel);
          setHex('#' + next.map(channel => channel.toString(16).padStart(2, '0')).join(''));
        }} />
    </label>)}
    <div className="flex items-end gap-2">
      <label className="grid flex-1 gap-1 text-sm">كود اللون
        <input className="hz-picker-input" dir="ltr" maxLength={7} aria-invalid={!valid || undefined} value={hex}
          onChange={event => setHex(event.target.value.toLowerCase())}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (valid) select(hex); } }} />
      </label>
      <button type="button" className="hz-picker-primary min-h-10 px-4 text-sm disabled:opacity-50" disabled={!valid}
        onClick={() => select(hex)}>اختيار</button>
    </div>
  </div>;
}
