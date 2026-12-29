const DB_NAME = 'file-studio-db';
const STORE_NAME = 'open_tabs';
const DB_VERSION = 1;
const MAX_PERSISTED_FILE_SIZE = 250 * 1024 * 1024;

let databasePromise;
const tabOperationQueues = new Map();

function openDatabase() {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = undefined;
      };
      resolve(database);
    };
    request.onerror = () => {
      databasePromise = undefined;
      reject(request.error || new Error('Could not open the session database.'));
    };
  });

  return databasePromise;
}

async function runTransaction(mode, operation) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    let result;

    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => {
      reject(transaction.error || new Error('The session database transaction failed.'));
    };
    transaction.onabort = () => {
      reject(transaction.error || new Error('The session database transaction was aborted.'));
    };

    try {
      const request = operation(store);
      if (request) {
        request.onsuccess = () => {
          result = request.result;
        };
      }
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

function enqueueTabOperation(tabId, operation) {
  const previous = tabOperationQueues.get(tabId) || Promise.resolve();
  const current = previous.then(operation, operation);
  tabOperationQueues.set(tabId, current);
  current.then(
    () => {
      if (tabOperationQueues.get(tabId) === current) tabOperationQueues.delete(tabId);
    },
    () => {
      if (tabOperationQueues.get(tabId) === current) tabOperationQueues.delete(tabId);
    }
  );
  return current;
}

export function persistTab(tab) {
  const order = Date.now();
  return enqueueTabOperation(tab.id, async () => {
    if (!tab.adapter) throw new Error(`Cannot persist ${tab.name}: its file adapter is missing.`);

    const isNative = Boolean(tab.adapter.isNative);
    const canStoreFile = !isNative && tab.size <= MAX_PERSISTED_FILE_SIZE;
    const file = canStoreFile ? await tab.adapter.getFile() : null;

    if (!isNative && !canStoreFile) {
      console.warn(`The contents of ${tab.name} exceed the 250 MiB persistence limit and will not be restored.`);
    }

    const record = {
      id: tab.id,
      name: tab.name,
      size: tab.size,
      engineType: tab.engineType,
      isNative,
      handle: tab.adapter.handle || null,
      file,
      order
    };

    await runTransaction('readwrite', (store) => store.put(record));
  });
}

export function deletePersistedTab(tabId) {
  return enqueueTabOperation(tabId, () =>
    runTransaction('readwrite', (store) => store.delete(tabId))
  );
}

export async function getPersistedTabs() {
  const records = await runTransaction('readonly', (store) => store.getAll());
  return records.sort((first, second) => first.order - second.order);
}
