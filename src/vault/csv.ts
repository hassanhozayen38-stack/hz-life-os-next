export interface BankRow {
  id: string;
  date: string;
  description: string;
  amount: number;
  suggestedCategory: string;
  type: 'expense' | 'income';
  selected: boolean;
}

export function parseCsv(source: string): string[][] {
  const input = source.replace(/^\uFEFF/, '');
  const firstLine = input.split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes(',') ? ',' : firstLine.includes(';') ? ';' : '\t';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && char === delimiter) {
      row.push(cell); cell = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && input[index + 1] === '\n') index++;
      rows.push([...row, cell]); row = []; cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error('اقتباس غير مغلق في كشف CSV');
  if (row.length || cell) rows.push([...row, cell]);
  return rows.filter(parts => parts.some(part => part.trim()));
}

export function bankRows(source: string, walletId: string, previouslyImported: Set<string>): BankRow[] {
  const [header, ...rows] = parseCsv(source);
  const fields = header?.map(value => value.trim().toLowerCase()) ?? [];
  const field = (...choices: string[]) => fields.findIndex(key => choices.includes(key));
  const date = field('date', 'transaction date', 'التاريخ');
  const description = field('description', 'memo', 'note', 'الوصف', 'الملاحظات');
  const amount = field('amount', 'المبلغ');
  const direction = field('type', 'direction', 'النوع');
  const externalId = field('id', 'reference', 'transaction id', 'المرجع');
  if ([date, description, amount].some(index => index < 0)) throw new Error('يتطلب الكشف الأعمدة date وdescription وamount');
  const seen = new Set(previouslyImported);
  return rows.flatMap((row, index) => {
    const iso = row[date]?.trim();
    const text = row[description]?.trim();
    const total = Number(row[amount]?.trim().replace(/,/g, ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '') || !text || !Number.isFinite(total) || total === 0 ||
      Number.isNaN(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) {
      throw new Error(`راجع التاريخ والمبلغ والوصف في سطر ${index + 2}`);
    }
    const type = ['income', 'credit', 'دخل'].includes(row[direction]?.trim().toLowerCase() ?? '')
      ? 'income' : ['expense', 'debit', 'مصروف'].includes(row[direction]?.trim().toLowerCase() ?? '') ? 'expense'
        : total > 0 ? 'income' : 'expense';
    const key = JSON.stringify([walletId, row[externalId]?.trim() || [iso, text, Math.abs(total), type]]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ id: key, date: iso, description: text, amount: Math.abs(total), type,
      suggestedCategory: type === 'income' ? 'أخرى' : 'الغذاء', selected: true }];
  });
}

export const csvCell = (value: string | number) => {
  const text = String(value);
  const safe = typeof value === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
};
