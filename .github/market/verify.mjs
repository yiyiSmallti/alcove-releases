// Validate the staged downloads against the signed index before deploying.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { Readable } from 'node:stream'
import archives from './archives.json' with { type: 'json' }
import worker from './worker.mjs'

globalThis.FixedLengthStream = class extends TransformStream { constructor () { super() } }
const env = { ASSETS: {
  fetch (url) {
    const file = 'site' + new URL(url).pathname
    assert.ok(statSync(file).size <= 25 * 1024 * 1024)
    return new Response(Readable.toWeb(createReadStream(file)))
  }
} }
const index = JSON.parse(readFileSync('site/plugins/index.json'))
const versions = new Map(index.plugins.flatMap(pkg => pkg.versions.map(v => ['/plugins/' + v.url, v])))
for (const path of Object.keys(archives)) {
  const version = versions.get(path)
  assert.ok(version, 'Missing signed index entry for ' + path)
  const url = 'https://market.precinct.cloud' + path + '?verify=1'
  let done
  const res = worker.fetch(new Request(url), env, { waitUntil (job) { done = job } })
  assert.equal(res.status, 200)
  assert.equal(Number(res.headers.get('content-length')), version.size)
  const hash = createHash('sha256')
  for await (const block of res.body) hash.update(block)
  await done
  assert.equal(hash.digest('hex'), version.sha256)
  assert.equal(worker.fetch(new Request(url, { method: 'HEAD' }), env).body, null)
  console.log('Verified', path, version.size, 'bytes')
}
