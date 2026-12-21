// Резюме хранятся в IndexedDB расширения: только на этом устройстве, страницам недоступны.
const AF_DB = 'form-autofill';
const AF_STORE = 'resumes';
const AF_MAX_FILE = 5 * 1024 * 1024;
const AF_MAX_RESUMES = 10;
const AF_FILE_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  txt: 'text/plain',
};

function afDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(AF_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(AF_STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function afTx(mode, fn) {
  const db = await afDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AF_STORE, mode);
    const req = fn(tx.objectStore(AF_STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

const afResumes = {
  async list() {
    const all = (await afTx('readonly', (s) => s.getAll())) || [];
    return all
      .map(({ id, title, name, type, size, added }) => ({ id, title, name, type, size, added }))
      .sort((a, b) => a.added - b.added);
  },
  get(id) {
    return typeof id === 'string' && id ? afTx('readonly', (s) => s.get(id)) : Promise.resolve(undefined);
  },
  async add(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!AF_FILE_TYPES[ext]) throw new Error('подходят файлы PDF, DOC, DOCX, ODT, RTF и TXT');
    if (file.size > AF_MAX_FILE) throw new Error('файл больше 5 МБ');
    if (!file.size) throw new Error('файл пустой');
    if ((await this.list()).length >= AF_MAX_RESUMES) throw new Error('можно хранить не больше 10 резюме');
    const name = file.name.slice(0, 150);
    const record = {
      id: crypto.randomUUID(),
      title: name.replace(/\.[^.]+$/, '').slice(0, 100),
      name,
      type: AF_FILE_TYPES[ext],
      size: file.size,
      added: Date.now(),
      data: await file.arrayBuffer(),
    };
    await afTx('readwrite', (s) => s.put(record));
    return record.id;
  },
  async rename(id, title) {
    const record = await this.get(id);
    if (!record) return;
    record.title = String(title).trim().slice(0, 100) || record.name;
    await afTx('readwrite', (s) => s.put(record));
  },
  remove(id) {
    return afTx('readwrite', (s) => s.delete(id));
  },
};

function afB64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
