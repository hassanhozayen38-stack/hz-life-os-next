const CLOUD_ROOT = 'https://www.googleapis.com';
const FOLDER_ROLE = 'hz-life-os-markdown-v1';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';

function doGet() {
  const output = HtmlService.createTemplateFromFile('Index');
  output.bootstrap = JSON.stringify({
    deploymentUrl: ScriptApp.getService().getUrl(),
    account: account_(),
  }).replace(/</g, '\\u003c');
  return output.evaluate().setTitle('HZ Life OS')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

function include_(file) {
  return HtmlService.createHtmlOutputFromFile(file).getContent();
}

function account_() {
  const email = Session.getActiveUser().getEmail().trim().toLowerCase();
  if (!email) throw new Error('تعذر تحديد حساب Google. أعد فتح رابط التطبيق من حسابك.');
  return { id: email, email: email };
}

function hzRpc(operation, account, payload) {
  if (account !== account_().id) throw new Error('حساب Google تغيّر. افتح التطبيق من الحساب النشط.');
  switch (operation) {
    case 'drive.list': return driveList_(folder_());
    case 'drive.write': return driveWrite_(payload);
    case 'drive.pdf': return pdfGrant_(payload);
    case 'drive.range': return pdfRange_(payload);
    case 'drive.picker': return pickerGrant_();
    case 'calendar.list': return calendar_(payload);
    case 'covers.search': return unsplash_('search/photos', { query: String(payload || '').slice(0, 100), per_page: 12 });
    case 'covers.select':
      if (!/^[a-zA-Z0-9_-]{4,60}$/.test(payload)) throw new Error('معرّف الصورة غير صالح');
      return unsplash_('photos/' + payload + '/download', {});
    default: throw new Error('إجراء غير مدعوم');
  }
}

function url_(path, query) {
  const suffix = Object.keys(query || {}).map(key => encodeURIComponent(key) + '=' + encodeURIComponent(query[key])).join('&');
  return CLOUD_ROOT + path + (suffix ? '?' + suffix : '');
}

function api_(path, query, options) {
  const params = Object.assign({ muteHttpExceptions: true }, options || {});
  params.headers = Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, params.headers || {});
  const response = UrlFetchApp.fetch(url_(path, query), params);
  const code = response.getResponseCode();
  if (code === 412) throw new Error('تغيّر ملف Drive أثناء المزامنة. ستُعاد المحاولة.');
  if (code >= 300) throw new Error('تعذر تنفيذ طلب Google (' + code + '). تحقق من التفويض والاتصال.');
  return response;
}

function json_(path, query, options) {
  return JSON.parse(api_(path, query, options).getContentText());
}

function pages_(path, query, field) {
  let pageToken;
  const all = [];
  do {
    const result = json_(path, Object.assign({}, query, pageToken ? { pageToken: pageToken } : {}));
    all.push.apply(all, result[field] || []);
    pageToken = result.nextPageToken;
  } while (pageToken);
  return all;
}

function quoted_(value) {
  return "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
}

function folder_() {
  const lock = LockService.getUserLock();
  lock.waitLock(15000);
  try { return folderUnlocked_(); }
  finally { lock.releaseLock(); }
}

function folderUnlocked_() {
  const found = pages_('/drive/v3/files', {
    q: "trashed = false and mimeType = '" + FOLDER_TYPE + "' and appProperties has { key='hzRole' and value='" + FOLDER_ROLE + "' }",
    fields: 'files(id,createdTime),nextPageToken', orderBy: 'createdTime', pageSize: 100,
  }, 'files');
  if (found.length > 1) throw new Error('يوجد أكثر من مجلد HZ Life OS. يلزم تسوية المجلدات في Drive.');
  if (found.length) return found[0].id;
  return json_('/drive/v3/files', { fields: 'id' }, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ name: 'HZ Life OS', mimeType: FOLDER_TYPE, appProperties: { hzRole: FOLDER_ROLE } }),
  }).id;
}

function driveMetadata_(folder) {
  return pages_('/drive/v3/files', {
    q: quoted_(folder) + ' in parents and trashed = false',
    fields: 'files(id,name,appProperties,mimeType,version),nextPageToken', pageSize: 1000,
  }, 'files').filter(file => file.name.endsWith('.md') || attachmentId_(filePath_(file)));
}

function filePath_(file) {
  const saved = file.appProperties && file.appProperties.hzDirectory;
  const directory = saved ? saved + '/' : '';
  return directory + file.name;
}

function driveRead_(id) {
  return api_('/drive/v3/files/' + encodeURIComponent(id), { alt: 'media' });
}

function attachmentId_(path) {
  const match = /^Attachments\/(crop-[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})\.jpg$/.exec(path);
  return match && match[1];
}

function fileContents_(path, response) {
  return attachmentId_(path) ? Utilities.base64Encode(response.getContent()) : response.getContentText('UTF-8');
}

function driveList_(folder) {
  return driveMetadata_(folder).map(file => {
    const path = filePath_(file);
    return { path: path, text: fileContents_(path, driveRead_(file.id)) };
  });
}

function recordKey_(file) {
  const text = file.text;
  const attachment = attachmentId_(file.path);
  if (attachment) {
    return typeof text === 'string' && text.startsWith('/9j/') && text.length <= 2800000
      && text.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(text) ? 'attachments:' + attachment : null;
  }
  if (typeof file.path !== 'string' || !file.path.endsWith('.md') || typeof text !== 'string') return null;
  const header = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(text);
  const type = header && /^hz_type: ["']?([a-zA-Z]+)["']?\r?$/m.exec(header[0]);
  const id = header && /^hz_id: ["']?([a-zA-Z0-9][a-zA-Z0-9_.-]{0,119})["']?\r?$/m.exec(header[0]);
  return type && id ? type[1] + ':' + id[1] : null;
}

function filePayload_(file, folder, create) {
  const parts = file.path.split('/');
  const name = parts.pop();
  const image = Boolean(attachmentId_(file.path));
  const mime = image ? 'image/jpeg' : 'text/markdown';
  const resource = { name: name, mimeType: mime, appProperties: { hzDirectory: parts.join('/') || null } };
  if (create) resource.parents = [folder];
  const boundary = 'hz_' + Utilities.getUuid().replace(/-/g, '');
  const prefix = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'
    + JSON.stringify(resource) + '\r\n--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n';
  const suffix = '\r\n--' + boundary + '--';
  const body = image
    ? Utilities.newBlob(prefix).getBytes().concat(Utilities.base64Decode(file.text), Utilities.newBlob(suffix).getBytes())
    : prefix + file.text + suffix;
  return { contentType: 'multipart/related; boundary=' + boundary, payload: body };
}

function driveWrite_(changes) {
  if (!Array.isArray(changes) || changes.length > 100) throw new Error('دفعة Markdown تتجاوز 100 تغيير');
  const lock = LockService.getUserLock();
  lock.waitLock(20000);
  try {
    const folder = folderUnlocked_();
    const current = {};
    driveMetadata_(folder).forEach(file => {
      const response = driveRead_(file.id);
      const path = filePath_(file);
      const text = fileContents_(path, response);
      const key = recordKey_({ path: path, text: text });
      if (!key || current[key]) throw new Error('يوجد ملف Markdown غير صالح أو مكرر في Drive');
      const headers = response.getHeaders();
      current[key] = { id: file.id, path: filePath_(file), text: text, etag: headers.ETag || headers.Etag || headers.etag };
    });
    changes.forEach(change => {
      const existing = current[change.key];
      if (change.after && recordKey_(change.after) !== change.key) throw new Error('معرّف Markdown غير صالح');
      if (Boolean(existing) !== Boolean(change.before)
          || (existing && (existing.text !== change.before.text || existing.path !== change.before.path))) {
        throw new Error('تغيّر ملف Drive أثناء المزامنة. ستُعاد المحاولة.');
      }
    });
    changes.forEach(change => {
      const existing = current[change.key];
      const guard = existing && existing.etag ? { 'If-Match': existing.etag } : {};
      if (change.after) {
        api_('/upload/drive/v3/files' + (existing ? '/' + existing.id : ''), { uploadType: 'multipart' },
          Object.assign(filePayload_(change.after, folder, !existing), { method: existing ? 'patch' : 'post', headers: guard }));
      } else if (existing) {
        api_('/drive/v3/files/' + existing.id, {}, {
          method: 'patch', contentType: 'application/json', headers: guard, payload: JSON.stringify({ trashed: true }),
        });
      }
    });
    return true;
  } finally {
    lock.releaseLock();
  }
}

function pdfGrant_(id) {
  if (!/^[a-zA-Z0-9_-]{12,150}$/.test(id)) throw new Error('رابط PDF غير صالح');
  const info = json_('/drive/v3/files/' + id, { fields: 'mimeType,size,capabilities(canDownload)' });
  if (info.mimeType !== 'application/pdf' || !info.capabilities.canDownload || !Number(info.size)) {
    throw new Error('لا يمكن قراءة ملف PDF بهذا الحساب');
  }
  return { size: Number(info.size) };
}

function pdfRange_(request) {
  if (!request || !/^[a-zA-Z0-9_-]{12,150}$/.test(request.id) || !Number.isInteger(request.begin)
      || !Number.isInteger(request.end) || request.begin < 0 || request.end <= request.begin || request.end - request.begin > 262144) {
    throw new Error('نطاق PDF غير صالح');
  }
  const response = api_('/drive/v3/files/' + request.id, { alt: 'media' }, {
    headers: { Range: 'bytes=' + request.begin + '-' + (request.end - 1) },
  });
  if (response.getResponseCode() !== 206) throw new Error('تعذر جلب نطاق PDF من Drive');
  return Utilities.base64Encode(response.getContent());
}

function pickerGrant_() {
  const values = PropertiesService.getScriptProperties();
  const projectNumber = values.getProperty('GOOGLE_PROJECT_NUMBER');
  const developerKey = values.getProperty('GOOGLE_PICKER_KEY');
  if (!projectNumber || !developerKey) throw new Error('Google Picker غير مهيأ في مشروع النشر');
  return { token: ScriptApp.getOAuthToken(), projectNumber: projectNumber, developerKey: developerKey };
}

function calendar_(input) {
  if (!input || !Number.isFinite(Date.parse(input.start)) || !Number.isFinite(Date.parse(input.end))) {
    throw new Error('فترة التقويم غير صالحة');
  }
  return pages_('/calendar/v3/calendars/primary/events', {
    timeMin: input.start, timeMax: input.end, singleEvents: true, maxResults: 250,
    fields: 'nextPageToken,items(id,summary,start,end,location,status)',
  }, 'items');
}

function unsplash_(path, query) {
  const key = PropertiesService.getScriptProperties().getProperty('UNSPLASH_ACCESS_KEY');
  if (!key) throw new Error('بحث Unsplash غير مهيأ في مشروع النشر');
  const suffix = Object.keys(query).map(name => encodeURIComponent(name) + '=' + encodeURIComponent(query[name])).join('&');
  const response = UrlFetchApp.fetch('https://api.unsplash.com/' + path + (suffix ? '?' + suffix : ''), {
    headers: { Authorization: 'Client-ID ' + key, 'Accept-Version': 'v1' }, muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) throw new Error('تعذر تحميل نتائج Unsplash');
  return JSON.parse(response.getContentText());
}
