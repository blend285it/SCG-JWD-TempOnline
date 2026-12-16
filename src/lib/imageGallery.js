const DATABASE_NAME = 'temperature-online-gallery'
const STORE_NAME = 'images'
const DATABASE_VERSION = 1

function openGalleryDatabase() {
  if (!window.indexedDB) {
    return Promise.reject(new Error('Browser image storage is unavailable.'))
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Unable to open image storage.'))
    request.onblocked = () => reject(new Error('Image storage is blocked by another browser tab.'))
  })
}

export async function readGalleryImages() {
  const database = await openGalleryDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly')
    const request = transaction.objectStore(STORE_NAME).getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Unable to read stored images.'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to read stored images.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('Reading stored images was cancelled.'))
    }
  })
}

export async function saveGalleryImages(files) {
  const database = await openGalleryDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const uploadTimestamp = Date.now()

    store.clear()
    files.forEach((file, index) => {
      store.add({
        id: `${uploadTimestamp}-${String(index).padStart(6, '0')}`,
        name: file.name,
        type: file.type,
        blob: file,
        addedAt: uploadTimestamp,
      })
    })

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to save the selected images.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('Saving the selected images was cancelled.'))
    }
  })
}

