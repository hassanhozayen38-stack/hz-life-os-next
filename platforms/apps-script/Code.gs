const CLOUD_ROOT = 'https://www.googleapis.com';
const FOLDER_ROLE = 'hz-life-os-markdown-v1';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const PHOTO_ROLE = 'hz-life-os-journal-photo-v1';
const PHOTOS_SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
const PHOTOS_ROOT = 'https://photospicker.googleapis.com/v1';

function doGet(event) {
  if (event?.parameter?.state && (event?.parameter?.code || event?.parameter?.error)) {
    return handleOAuthCallback_(event.parameter.state, event.parameter.code, event.parameter.error);
  }
  const requested = event?.parameter?.workspace;
  const props = PropertiesService.getUserProperties();
  const sharedActive = props.getProperty('hzSharedActive') === '1';
  const legacyRetired = props.getProperty('hzLegacyRetired') === '1';
  const shared = Boolean(SHARED_BROKER) && (requested === 'shared' || requested === 'connect'
    || (requested !== 'legacy' && sharedActive));
  const linkRequired = shared && (requested === 'connect' || !props.getProperty('hzSharedSession'));
  const output = HtmlService.createTemplateFromFile('Index');
  output.bootstrap = JSON.stringify({
    deploymentUrl: ScriptApp.getService().getUrl(),
    account: account_(),
    sharedAvailable: Boolean(SHARED_BROKER),
    shared,
    sharedActive,
    linkRequired,
    legacyRetired,
    legacyClosed: !shared && legacyRetired,
    photosPicker: shared || photosAuthorized_(),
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
    case 'shared.start': return startSharedLink_();
    case 'shared.finish': return finishSharedLink_(account);
    case 'shared.legacy':
      sharedSession_(account);
      return driveList_(folder_());
    case 'shared.activate': return activateSharedLink_(account);
    case 'shared.access': return sharedAccess_(account);
    case 'shared.retireLegacy': return retireLegacyWorkspace_(account);
    case 'shared.broker':
      sharedSession_(account);
      if (!['/vault/folder', '/picker', '/photos/begin', '/photos/status', '/photos/end', '/photos/selection', '/calendar/birthday', '/contacts/list', '/contacts/upsert', '/devices/heartbeat', '/devices/list', '/devices/revoke'].includes(payload?.path)) {
        throw new Error('إجراء ربط غير مدعوم');
      }
      return sharedBroker_(payload.path, payload.data);
    case 'drive.list': return driveList_(folder_());
    case 'drive.write': return driveWrite_(payload);
    case 'drive.pdf': return pdfGrant_(payload);
    case 'drive.range': return pdfRange_(payload);
    case 'drive.picker': return pickerGrant_();
    case 'drive.photo.upload': return uploadJournalPhoto_(payload);
    case 'drive.photo.read': return readJournalPhoto_(payload);
    case 'photos.begin': return photosJson_('/sessions', { method: 'post', contentType: 'application/json', payload: '{"pickingConfig":{"maxItemCount":"1"}}' });
    case 'photos.status': return photosJson_(photosSessionPath_(payload));
    case 'photos.end': return photosJson_(photosSessionPath_(payload), { method: 'delete' });
    case 'photos.import': return importPhotosSelection_(payload);
    case 'calendar.list': return calendar_(payload);
    case 'covers.search': return unsplash_('search/photos', { query: String(payload || '').slice(0, 100), per_page: 12 });
    case 'covers.select':
      if (!/^[a-zA-Z0-9_-]{4,60}$/.test(payload)) throw new Error('معرّف الصورة غير صالح');
      return unsplash_('photos/' + payload + '/download', {});
    default: throw new Error('إجراء غير مدعوم');
  }
}

function sharedBroker_(path, data) {
  if (!SHARED_BROKER) throw new Error('مساحة المزامنة المشتركة غير مهيأة');
  const response = UrlFetchApp.fetch(SHARED_BROKER + path, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(data),
    muteHttpExceptions: true, followRedirects: false,
  });
  const code = response.getResponseCode();
  const body = response.getContentText() || '';
  let result = {};
  if (body) {
    try { result = JSON.parse(body); }
    catch (_) {
      throw new Error('تعذر الاتصال بمساحة Cloud Run (' + code + '). أعد المحاولة بعد لحظات.');
    }
  }
  if (code !== 200) throw new Error(result.error || 'تعذر الاتصال بمساحة Cloud Run (' + code + ')');
  return result;
}

function handleOAuthCallback_(state, code, error) {
  let message = 'تعذر إكمال الربط. عُد إلى التطبيق وحاول من جديد.';
  let ok = false;
  try {
    const outcome = sharedBroker_('/oauth/gas-callback', {
      ticket: String(state || ''),
      code: String(code || ''),
      error: String(error || ''),
    });
    ok = outcome.status === 'authorized';
    message = outcome.message || (ok ? 'تم تفويض حساب Google. يمكنك العودة إلى HZ Life OS.' : message);
    if (ok) {
      try { finishSharedLink_(account_().id); } catch (_) {}
    }
  } catch (err) {
    message = err && err.message ? String(err.message) : message;
  }
  const safeMessage = message.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const appUrl = ScriptApp.getService().getUrl() + '?workspace=shared';
  const safeUrl = appUrl.replace(/"/g, '&quot;');
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#090e1a;color:#f2f6fc;font-family:system-ui,Arial,sans-serif;padding:24px;text-align:center}'
    + '.card{max-width:420px;background:#11192c;border:1px solid #293650;border-radius:20px;padding:28px}'
    + 'h1{margin:0 0 12px;font-size:20px}p{margin:0 0 20px;color:#aab9d0;line-height:1.6}'
    + 'a{display:inline-block;padding:12px 20px;border-radius:12px;background:#f2f6fc;color:#11192c;font-weight:700;text-decoration:none}</style>'
    + '</head><body><main class="card"><h1>HZ Life OS</h1><p>' + safeMessage + '</p>'
    + (ok ? '<a href="' + safeUrl + '" target="_top">فتح المساحة المشتركة</a>' : '')
    + '</main></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('HZ Life OS')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

function startSharedLink_() {
  const login = sharedBroker_('/oauth/start', { redirectUri: ScriptApp.getService().getUrl() });
  if (!/^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/.test(login.authorizationUrl)
      || !/^[A-Za-z0-9_-]{43}$/.test(login.ticket) || !/^[A-Za-z0-9_-]{43}$/.test(login.secret)) {
    throw new Error('رابط تفويض Google غير صالح');
  }
  PropertiesService.getUserProperties().setProperty('hzSharedTicket', JSON.stringify({ ticket: login.ticket, secret: login.secret }));
  return login.authorizationUrl;
}

function finishSharedLink_(account) {
  const props = PropertiesService.getUserProperties();
  const ticket = props.getProperty('hzSharedTicket');
  if (!ticket) {
    const saved = props.getProperty('hzSharedSession');
    const existing = saved && JSON.parse(saved);
    if (existing && existing.account && existing.account.id === account && existing.refreshToken && existing.linkedAt && (Date.now() - existing.linkedAt) < 180000) {
      return 'authorized';
    }
    throw new Error('ابدأ الربط من جديد');
  }
  const result = sharedBroker_('/oauth/poll', JSON.parse(ticket));
  if (result.status !== 'authorized') return result.status;
  const session = result.session;
  if (session?.account?.id !== account || typeof session.refreshToken !== 'string' || !session.refreshToken) {
    props.deleteProperty('hzSharedTicket');
    throw new Error('اختَر نفس حساب Google المفتوح في Apps Script');
  }
  props.setProperty('hzSharedSession', JSON.stringify(Object.assign({}, session, { linkedAt: Date.now() })));
  props.deleteProperty('hzSharedTicket');
  return 'authorized';
}

function sharedSession_(account) {
  const stored = PropertiesService.getUserProperties().getProperty('hzSharedSession');
  const session = stored && JSON.parse(stored);
  if (!session || session.account.id !== account || !session.refreshToken) throw new Error('اربط مساحة Cloud Run من الإعدادات');
  return session;
}

function sharedAccess_(account) {
  const session = sharedSession_(account);
  return sharedBroker_('/oauth/refresh', { refreshToken: session.refreshToken });
}

function activateSharedLink_(account) {
  sharedAccess_(account);
  PropertiesService.getUserProperties().setProperty('hzSharedActive', '1');
  return true;
}

function retireLegacyWorkspace_(account) {
  const props = PropertiesService.getUserProperties();
  if (props.getProperty('hzSharedActive') !== '1') throw new Error('فعّل المساحة المشتركة أولًا');
  const sharedOptions = { headers: { Authorization: 'Bearer ' + sharedAccess_(account).accessToken } };
  const lock = LockService.getUserLock();
  lock.waitLock(15000);
  try {
    if (props.getProperty('hzLegacyRetired') === '1') return { retired: true };
    const legacy = findWorkspaceFolder_();
    const shared = findWorkspaceFolder_(sharedOptions);
    if (!legacy || !shared || legacy === shared) throw new Error('تعذّر تحديد المجلد القديم ومجلد المزامنة المشتركة بشكل منفصل');
    const metadata = json_('/drive/v3/files/' + legacy, { fields: 'ownedByMe,capabilities(canTrash),trashed' });
    if (!metadata.ownedByMe || !metadata.capabilities?.canTrash || metadata.trashed) throw new Error('مجلد Apps Script القديم غير متاح للنقل إلى السلة');
    const originalFiles = children_(legacy);
    const originalRecords = originalFiles.filter(isWorkspaceFile_);
    const sharedRecords = driveList_(shared, sharedOptions);
    const current = new Map(sharedRecords.map(file => [file.path, file.text]));
    if (originalRecords.some(file => {
      const path = filePath_(file);
      return !current.has(path) || current.get(path) !== fileContents_(path, driveRead_(file.id));
    })) {
      throw new Error('فيه سجلات مختلفة أو ناقصة في المساحة المشتركة. راجعها قبل نقل المجلد القديم للسلة.');
    }
    const extraFiles = originalFiles.filter(file => !isWorkspaceFile_(file));
    for (const file of extraFiles) {
      if (file.mimeType === FOLDER_TYPE || sharedRecords.some(record => record.text.includes(file.id))) {
        throw new Error('فيه مجلد فرعي أو ملف قديم مرتبط بسجل في المساحة المشتركة. راجعه قبل النقل إلى السلة.');
      }
    }
    const result = json_('/drive/v3/files/' + legacy, { fields: 'id,trashed' }, {
      method: 'patch', contentType: 'application/json', payload: '{"trashed":true}',
    });
    if (result.id !== legacy || result.trashed !== true) throw new Error('لم يؤكد Google Drive نقل المجلد القديم إلى السلة');
    props.setProperty('hzLegacyRetired', '1');
    return { retired: true, verifiedRecords: originalRecords.length };
  } finally {
    lock.releaseLock();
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

function pages_(path, query, field, options) {
  let pageToken;
  const all = [];
  do {
    const result = json_(path, Object.assign({}, query, pageToken ? { pageToken: pageToken } : {}), options);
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

function findWorkspaceFolder_(options) {
  const found = pages_('/drive/v3/files', {
    q: "trashed = false and mimeType = '" + FOLDER_TYPE + "' and appProperties has { key='hzRole' and value='" + FOLDER_ROLE + "' }",
    fields: 'files(id,createdTime),nextPageToken', orderBy: 'createdTime', pageSize: 100,
  }, 'files', options);
  if (found.length > 1) throw new Error('يوجد أكثر من مجلد HZ Life OS. يلزم تسوية المجلدات في Drive.');
  return found[0]?.id;
}

function folderUnlocked_() {
  if (PropertiesService.getUserProperties().getProperty('hzLegacyRetired') === '1') {
    throw new Error('مجلد Apps Script القديم موجود في سلة Google Drive. افتح المساحة المشتركة.');
  }
  const found = findWorkspaceFolder_();
  if (found) return found;
  return json_('/drive/v3/files', { fields: 'id' }, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ name: 'HZ Life OS', mimeType: FOLDER_TYPE, appProperties: { hzRole: FOLDER_ROLE } }),
  }).id;
}

function children_(folder, options) {
  return pages_('/drive/v3/files', {
    q: quoted_(folder) + ' in parents and trashed = false',
    fields: 'files(id,name,appProperties,mimeType,version),nextPageToken', pageSize: 1000,
  }, 'files', options);
}

function isWorkspaceFile_(file) {
  return file.appProperties?.hzRole !== PHOTO_ROLE && (file.name.endsWith('.md') || attachmentId_(filePath_(file)));
}

function driveMetadata_(folder, options) {
  return children_(folder, options).filter(isWorkspaceFile_);
}

function filePath_(file) {
  const saved = file.appProperties && file.appProperties.hzDirectory;
  const directory = saved ? saved + '/' : '';
  return directory + file.name;
}

function driveRead_(id, options) {
  return api_('/drive/v3/files/' + encodeURIComponent(id), { alt: 'media' }, options);
}

function uploadJournalPhoto_(photo) {
  if (!photo || !/^image\/(?:webp|jpeg|png)$/.test(photo.mime) || typeof photo.data !== 'string' ||
      !photo.data.length || photo.data.length > 2800000 || photo.data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo.data)) {
    throw new Error('ملف الصورة غير صالح');
  }
  const name = String(photo.name || 'Journal photo').slice(0, 160).replace(/\.[^.]+$/, '') + '.' + photo.mime.slice(6);
  const blob = Utilities.newBlob(Utilities.base64Decode(photo.data), photo.mime, name);
  return Drive.Files.create({ name: name, parents: [folder_()], mimeType: photo.mime, appProperties: { hzRole: PHOTO_ROLE } }, blob, { fields: 'id' }).id;
}

function readJournalPhoto_(id) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{12,150}$/.test(id)) throw new Error('مرجع الصورة غير صالح');
  const file = json_('/drive/v3/files/' + id, { fields: 'mimeType,size,appProperties,trashed' });
  if (file.trashed || file.appProperties?.hzRole !== PHOTO_ROLE || !/^image\/(?:webp|jpeg|png)$/.test(file.mimeType) ||
      !Number(file.size) || Number(file.size) > 2100000) throw new Error('صورة التدوينة غير متاحة');
  return { mime: file.mimeType, data: Utilities.base64Encode(driveRead_(id).getContent()) };
}

function photosAuthorized_() {
  try {
    return ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL, [PHOTOS_SCOPE]).getAuthorizationStatus() === ScriptApp.AuthorizationStatus.NOT_REQUIRED;
  } catch (_) { return false; }
}

function photosSessionPath_(id) {
  if (typeof id !== 'string' || !id || id.length > 512 || /[/?#]/.test(id)) throw new Error('مرجع جلسة Google Photos غير صالح');
  return '/sessions/' + encodeURIComponent(id);
}

function photosResponse_(url, options) {
  const response = UrlFetchApp.fetch(url, Object.assign({
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true, followRedirects: false,
  }, options || {}));
  if (response.getResponseCode() >= 300) throw new Error('تعذر الوصول إلى Google Photos (' + response.getResponseCode() + ')');
  return response;
}

function photosJson_(path, options) {
  if (!photosAuthorized_()) throw new Error('فعّل صلاحية Google Photos ضمن تفويض حساب Google');
  const response = photosResponse_(PHOTOS_ROOT + path, options);
  return JSON.parse(response.getContentText() || '{}');
}

function importPhotosSelection_(id) {
  photosSessionPath_(id);
  const selected = photosJson_('/mediaItems?pageSize=1&sessionId=' + encodeURIComponent(id)).mediaItems?.[0];
  const photo = selected?.mediaFile;
  if (selected?.type !== 'PHOTO' || !/^https:\/\/[a-z\d.-]+\.googleusercontent\.com\//i.test(photo?.baseUrl || '')) {
    throw new Error('اختر صورة من Google Photos');
  }
  const response = photosResponse_(photo.baseUrl + '=w1800-h1800');
  const blob = response.getBlob();
  const mime = blob.getContentType();
  if (!/^image\/(?:webp|jpeg|png)$/.test(mime) || blob.getBytes().length > 2100000) throw new Error('صيغة أو حجم الصورة غير مدعوم للمعاينة');
  const name = String(photo.filename || 'Google Photos').slice(0, 160);
  const file = Drive.Files.create({ name: name, parents: [folder_()], mimeType: mime, appProperties: { hzRole: PHOTO_ROLE } }, blob.setName(name), { fields: 'id' });
  return { driveFileId: file.id, label: name };
}

function attachmentId_(path) {
  const match = /^Attachments\/(crop-[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})\.jpg$/.exec(path);
  return match && match[1];
}

function fileContents_(path, response) {
  return attachmentId_(path) ? Utilities.base64Encode(response.getContent()) : response.getContentText('UTF-8');
}

function driveList_(folder, options) {
  return driveMetadata_(folder, options).map(file => {
    const path = filePath_(file);
    return { path: path, text: fileContents_(path, driveRead_(file.id, options)) };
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

function pdfHeaders_(file) {
  if (!file || !/^[a-zA-Z0-9_-]{12,150}$/.test(file.id) ||
      (file.resourceKey && !/^[a-zA-Z0-9_-]{1,200}$/.test(file.resourceKey))) throw new Error('رابط PDF غير صالح');
  return file.resourceKey ? { 'X-Goog-Drive-Resource-Keys': file.id + '/' + file.resourceKey } : {};
}

function pdfGrant_(file) {
  if (typeof file === 'string') file = { id: file };
  const headers = pdfHeaders_(file);
  const info = json_('/drive/v3/files/' + file.id, { fields: 'mimeType,size,trashed,capabilities(canDownload)' }, { headers: headers });
  if (info.trashed || info.mimeType !== 'application/pdf' || info.capabilities?.canDownload === false || !Number(info.size)) {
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
    headers: Object.assign(pdfHeaders_(request), { Range: 'bytes=' + request.begin + '-' + (request.end - 1) }),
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
