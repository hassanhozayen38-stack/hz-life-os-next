const titleEl = document.getElementById('title');
const noteEl = document.getElementById('note');
const kindEl = document.getElementById('kind');
const statusEl = document.getElementById('status');
const listEl = document.getElementById('list');

function toMarkdown(item) {
  const id = `ext-${Date.now()}`;
  if (item.kind === 'task') {
    return `---\nhz_schema: 1\nhz_id: ${id}\nhz_type: tasks\ntitle: ${JSON.stringify(item.title)}\nstatus: todo\npriority: medium\ntags: [browser]\nsubtasks: []\nattachments: []\n---\n\n${item.note}\n`;
  }
  return `---\nhz_schema: 1\nhz_id: ${id}\nhz_type: notes\ntitle: ${JSON.stringify(item.title)}\ncategory: Web\ntags: [browser]\nattachments: []\nrevisions: []\n---\n\n${item.note}\n`;
}

async function renderList() {
  const { captures = [] } = await chrome.storage.local.get('captures');
  listEl.innerHTML = '';
  for (const item of captures.slice(0, 8)) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = item.title;
    const span = document.createElement('span');
    span.textContent = item.note || item.kind;
    li.append(strong, span);
    listEl.appendChild(li);
  }
}

chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
  const tab = tabs?.[0];
  if (tab?.title && !titleEl.value) titleEl.value = tab.title;
  if (tab?.url && !noteEl.value) noteEl.value = tab.url;
});

document.getElementById('saveBtn').addEventListener('click', async () => {
  const title = titleEl.value.trim();
  const note = noteEl.value.trim();
  if (!title) return;
  const item = { kind: kindEl.value, title, note, at: new Date().toISOString() };
  const { captures = [] } = await chrome.storage.local.get('captures');
  captures.unshift(item);
  await chrome.storage.local.set({ captures: captures.slice(0, 50) });
  statusEl.textContent = 'تم الحفظ في قائمة الالتقاط السريع ✓';
  await renderList();
});

document.getElementById('copyBtn').addEventListener('click', async () => {
  const title = titleEl.value.trim();
  if (!title) return;
  const md = toMarkdown({ kind: kindEl.value, title, note: noteEl.value.trim() });
  await navigator.clipboard.writeText(md);
  statusEl.textContent = 'تم نسخ سجل Markdown للحافظة ✓';
});

document.getElementById('clearBtn').addEventListener('click', async () => {
  await chrome.storage.local.set({ captures: [] });
  statusEl.textContent = 'تم مسح القائمة';
  await renderList();
});

void renderList();
