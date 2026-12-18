const NEWS_FEED_ENDPOINT =
  import.meta.env.VITE_API_NEWS_FEED_ENDPOINT || '/api/news-feed/images'

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  return typeof payload.message === 'string' ? payload.message : ''
}

async function readJson(response) {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    return null
  }

  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function fetchNewsFeed(token) {
  if (!token) throw new Error('A login token is required to load the News Feed.')

  const response = await fetch(NEWS_FEED_ENDPOINT, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  })
  const payload = await readJson(response)

  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error(getServerMessage(payload) || `Unable to load News Feed (HTTP ${response.status}).`)
  }
  if (payload?.success !== true) {
    throw new Error(getServerMessage(payload) || 'Unable to load News Feed.')
  }

  const metadata = payload.data
  if (!metadata || typeof metadata !== 'object') return null

  const fileUrl = typeof metadata.url === 'string' && metadata.url
    ? metadata.url
    : `${NEWS_FEED_ENDPOINT}/file`
  const fileResponse = await fetch(fileUrl, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!fileResponse.ok) {
    throw new Error(`Unable to load the News Feed image (HTTP ${fileResponse.status}).`)
  }

  const blob = await fileResponse.blob()
  return {
    metadata,
    src: URL.createObjectURL(blob),
  }
}

export async function saveNewsFeedImage(token, file) {
  if (!token) throw new Error('A login token is required to save a News Feed image.')
  if (!file) throw new Error('A News Feed image is required.')

  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(NEWS_FEED_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  })
  const payload = await readJson(response)
  if (!response.ok || payload?.success !== true) {
    throw new Error(getServerMessage(payload) || `Unable to save the News Feed image (HTTP ${response.status}).`)
  }
  return payload.data
}

export async function deleteNewsFeedImage(token) {
  if (!token) throw new Error('A login token is required to delete a News Feed image.')

  const response = await fetch(NEWS_FEED_ENDPOINT, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  const payload = await readJson(response)
  if (!response.ok || payload?.success !== true) {
    throw new Error(getServerMessage(payload) || `Unable to delete the News Feed image (HTTP ${response.status}).`)
  }
}
