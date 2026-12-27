function bytes(str) {
  const data = atob(str)
  const out = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) out[i] = data.charCodeAt(i)
  return out
}
export async function decrypt(envelope, password, token) {
  if (envelope.v !== 1 || envelope.mode !== 'encrypted') throw Error('格式错误')
  const subtle = globalThis.crypto.subtle
  const encoder = new TextEncoder()
  const passwordKey = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(envelope.salt), iterations: 600000 },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  const raw = await subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: bytes(envelope.iv),
      additionalData: encoder.encode('wonderland:v1:' + token),
    },
    key,
    bytes(envelope.data),
  )
  return JSON.parse(new TextDecoder().decode(raw))
}

// Only build-produced Markdown HTML with raw HTML disabled enters this inert template.
export function materialize(payload) {
  const template = document.createElement('template')
  template.innerHTML = payload.html
  const urls = new Map()
  function dispose() {
    for (const url of urls.values()) URL.revokeObjectURL(url)
    urls.clear()
  }
  try {
    for (const image of template.content.querySelectorAll('img')) {
      const index = image.dataset.picture
      if (!urls.has(index)) {
        const { data, mime } = payload.images[index]
        if (!/^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/.test(mime)) throw Error('格式错误')
        urls.set(index, URL.createObjectURL(new Blob([bytes(data)], { type: mime })))
      }
      image.src = urls.get(index)
      image.removeAttribute('data-picture')
    }
    for (const link of template.content.querySelectorAll('a')) link.rel = 'noreferrer noopener'
    return {
      title: payload.title,
      updated: payload.updated,
      minutes: payload.minutes,
      html: template.innerHTML,
      dispose,
    }
  } catch (error) {
    dispose()
    throw error
  }
}
