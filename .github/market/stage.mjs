// Only the copy staged for Workers is split. Pages, Git and the signed
// market index always describe the complete original tarball.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const packages = 'site/plugins/packages'
const archives = {}
const partSize = 20 * 1024 * 1024
for (const file of readdirSync(packages)) {
  const source = join(packages, file)
  if (!file.endsWith('.tgz') || statSync(source).size <= 25 * 1024 * 1024) continue
  const data = readFileSync(source)
  const hash = createHash('sha256').update(data).digest('hex')
  const dir = '/archive-parts/' + hash
  mkdirSync('site' + dir, { recursive: true })
  const parts = []
  for (let offset = 0; offset < data.length; offset += partSize) {
    const path = dir + '/' + parts.length + '.bin'
    writeFileSync('site' + path, data.subarray(offset, offset + partSize))
    parts.push(path)
  }
  archives['/plugins/packages/' + file] = { parts, size: data.length, hash }
  unlinkSync(source)
  console.log('Staged', file, 'in', parts.length, 'parts')
}
writeFileSync(new URL('./archives.json', import.meta.url), JSON.stringify(archives))
