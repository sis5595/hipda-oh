// Production field merging and storage failure/ordering with synthetic preferences.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(process.argv[2]);
const root = path.resolve(__dirname, '../../main/ets');
function load(relative, dependencies = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, relative + '.ets'), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
  }).outputText, { exports, require: name => {
    assert.ok(name in dependencies, name);
    return dependencies[name];
  } });
  return exports;
}
const catalog = load('domain/catalog/FourD4yForumCatalog');
const splitPane = load('domain/settings/FourD4ySplitPane');
const contracts = load('domain/settings/FourD4yUserSettings', { '../catalog/FourD4yForumCatalog': catalog,
  './FourD4ySplitPane': splitPane,
  './FourD4yPostTail': load('domain/settings/FourD4yPostTail') });
const baseline = contracts.createDefaultFourD4yUserSettings();
let memory = JSON.stringify(baseline), disk = memory, failRead = false, failFlush = false;
let flushGate;
const preferences = {
  getPreferences: async () => {
    if (failRead) throw new Error('synthetic read outage');
    return { getSync: () => memory, put: async (_key, value) => { memory = value; },
      flush: async () => { if (flushGate) await flushGate;
        if (failFlush) throw new Error('synthetic flush outage'); disk = memory; }
    };
  }
};
const store = load('data/local/FourD4yUserSettingsStore', {
  '@kit.AbilityKit': { ConfigurationConstant: { ColorMode: {} } },
  '@kit.ArkData': { preferences },
  '../../domain/settings/FourD4yUserSettings': contracts,
  '../../domain/settings/FourD4ySplitPane': splitPane
}).FourD4yUserSettingsStore;
(async () => {
  failRead = true;
  await assert.rejects(store.load({}), /user-settings-read-failed/);
  assert.equal(await store.save({}, { ...baseline, fontScale: 1.3 }, baseline), undefined);
  assert.equal(memory, disk, 'failed reads must not fabricate an empty writable baseline');
  failRead = false;
  const [appearance, board] = await Promise.all([
    store.save({}, { ...baseline, themeMode: 'dark', fontScale: 1.3 }, baseline),
    store.save({}, { ...baseline, showPinnedThreads: false }, baseline)
  ]);
  assert.equal(appearance.themeMode, 'dark');
  assert.equal(board.showPinnedThreads, false);
  assert.equal(board.themeMode, 'dark', 'stale board snapshot must preserve newly-saved appearance');
  assert.equal(board.fontScale, 1.3);
  failFlush = true;
  const previousDisk = disk;
  assert.equal(await store.save({}, { ...board, fontScale: 0.9 }, board), undefined);
  assert.equal(memory, previousDisk, 'unconfirmed put must not become the next cached baseline');
  assert.equal(disk, previousDisk);
  failFlush = false;
  const recovered = await store.save({}, { ...baseline, postLineSpacing: 1.4 }, baseline);
  assert.equal(recovered.postLineSpacing, 1.4);
  assert.equal(recovered.fontScale, 1.3, 'a failed write cannot poison subsequent saves');
  assert.equal(recovered.showPinnedThreads, false);
  assert.equal(JSON.parse(disk).postLineSpacing, 1.4);
  for (const fails of [false, true]) {
    let release;
    flushGate = new Promise(resolve => { release = resolve; });
    failFlush = fails;
    const confirmed = JSON.parse(disk);
    const pending = store.save({}, { ...confirmed, fontScale: fails ? 1 : 1.15 }, confirmed);
    for (let i = 0; i < 8; i++) await Promise.resolve();
    let hasRead = false;
    const read = store.load({}).then(value => { hasRead = true; return value; });
    for (let i = 0; i < 8; i++) await Promise.resolve();
    assert.equal(hasRead, false, 'a page must not restore settings from an unconfirmed put');
    release();
    await pending;
    const restored = await read;
    assert.equal(restored.fontScale, fails ? confirmed.fontScale : 1.15);
    assert.equal(restored.fontScale, JSON.parse(disk).fontScale);
    flushGate = undefined;
    failFlush = false;
  }
  const beforeDrags = JSON.parse(disk);
  await Promise.all([
    store.saveSplitPaneRatio({}, 0.55),
    store.save({}, { ...beforeDrags, themeMode: 'light' }, beforeDrags),
    store.saveSplitPaneRatio({}, 0.4)
  ]);
  assert.equal(JSON.parse(disk).splitPaneRatio, 0.4,
    'returning to the original default must win over an earlier queued drag');
  assert.equal(JSON.parse(disk).themeMode, 'light');
  await store.saveSplitPaneRatio({}, 0.6);
  await store.save({}, { ...beforeDrags, imageLoadPolicy: 'tap' }, beforeDrags);
  assert.equal(JSON.parse(disk).splitPaneRatio, 0.6, 'an old settings page must not reset the ratio');
  assert.equal(JSON.parse(disk).imageLoadPolicy, 'tap');
  const original = await store.load({});
  assert.equal(original.postSize, 16);
  assert.equal(original.postWeight, 400);
  await store.save({}, {...original,postSize:20}, original);
  await store.save({}, {...original,postWeight:700}, original);
  const updated = await store.load({});
  assert.equal(updated.postSize,20);
  assert.equal(updated.postWeight,700);
  await store.save({}, {...updated,postSize:99,postWeight:42},updated);
  assert.equal(JSON.parse(disk).postSize,16);
  assert.equal(JSON.parse(disk).postWeight,400);
  const confirmedSplit = disk;
  failFlush = true;
  assert.equal(await store.saveSplitPaneRatio({}, 0.5), undefined);
  assert.equal(memory, confirmedSplit);
  assert.equal(disk, confirmedSplit);
  failFlush = false;
  assert.equal((await store.load({})).splitPaneRatio, 0.6);
  console.log('User settings field merge, queued split intent, explicit flush and failure recovery passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
