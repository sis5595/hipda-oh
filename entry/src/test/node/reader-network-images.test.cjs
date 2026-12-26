const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

for (const [page, reader, read] of [
  ['home/HomePage', 'forumWebController', 'readThreadsFromWeb'],
  ['thread/ThreadDetailPage', 'threadWebController', 'readThreadFromWeb']
]) {
  const source = fs.readFileSync(path.join(__dirname, '../../main/ets/presentation', page + '.ets'), 'utf8');
  const web = source.split('Web({ src: \'\', controller: this.' + reader + ' })')[1].split('Web({')[0];
  // Only the read-only extraction surface may defer images. The same Web can become interactive.
  assert.equal(source.match(/\.onlineImageAccess\(/g)?.length, 1);
  assert.match(web, /\.onlineImageAccess\(this\.needsWebVerification\)/);
  assert.ok(web.includes('.onPageEnd(') && web.includes('this.' + read + '()'));
  const method = source.split('private async ' + read + '()')[1].split('\n  private ')[0];
  assert.match(method, /FourD4yReaderOutcome\.VerificationRequired\)\s*\{\s*this\.needsWebVerification = true/);
  assert.ok(source.includes('this.buildVerificationHeader()'));
  if (page.startsWith('thread')) {
    assert.ok(source.includes('Image(this.getPostImagePreviewUrl(content))'));
  } else {
    assert.ok(web.includes('.cacheMode(CacheMode.Online)'));
  }
}
