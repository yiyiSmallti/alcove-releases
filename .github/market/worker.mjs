import archives from './archives.json' with { type: 'json' }

// The asset binding sees only paths generated from the release tarballs.
// Stream one part at a time so a large package never occupies the isolate heap.
async function streamPackage (assets, parts, output) {
  try {
    for (const part of parts) {
      const response = await assets.fetch('https://assets.local' + part)
      if (response.status !== 200 || !response.body) throw new Error('Missing package part')
      await response.body.pipeTo(output, { preventClose: true })
    }
    await output.close()
  } catch (err) {
    await output.abort(err).catch(() => {})
    throw err
  }
}

export default {
  fetch (request, env, ctx) {
    const archive = archives[new URL(request.url).pathname]
    if (!archive) return env.ASSETS.fetch(request)
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
    }
    const headers = {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(archive.size),
      'Cache-Control': 'public, max-age=31536000, immutable, no-transform',
      ETag: '"' + archive.hash + '"'
    }
    if (request.method === 'HEAD') return new Response(null, { headers })
    const { readable, writable } = new FixedLengthStream(archive.size)
    ctx.waitUntil(streamPackage(env.ASSETS, archive.parts, writable))
    return new Response(readable, { headers })
  }
}
