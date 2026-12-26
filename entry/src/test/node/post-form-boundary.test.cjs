const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(process.argv[2]);
const root = path.resolve(__dirname, '../../main/ets');
const compile = code => ts.transpileModule(code, { compilerOptions: {
  target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS
} }).outputText;
const boundary = {};
vm.runInNewContext(compile(fs.readFileSync(path.join(root, 'domain/composer/FourD4yPostFormBoundary.ets'), 'utf8')),
  { exports: boundary });
function method(file, begin, end) {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const start = text.indexOf(begin), stop = text.indexOf(end, start);
  assert.ok(start >= 0 && stop > start);
  return text.slice(start, stop);
}
const output = {};
vm.runInNewContext(compile('class Writer {' +
  method('presentation/thread/ThreadDetailPage.ets', '  private getReplySubmissionScript(',
    '  private getReplySubmissionResultScript(') +
  method('presentation/composer/ForumComposerPage.ets', '  private getSubmissionScript(',
    '  private getSubmissionResultScript(') + '} exports.Writer = Writer;'),
  { exports: output, ...boundary, QuickReplyMode:{ Reply:"reply", Quote:"quote" }, ForumComposerMode: { Reply:'reply', NewThread:'newThread', Edit:'edit', Quote:'quote' } });
function environment(mode = 'reply', changes = {}) {
  const action = mode === 'edit' ? 'edit' : 'reply';
  const suffix = mode === 'edit' ? '&pid=456' : '';
  const marker = mode === 'quick' ? 'oh_reply_prepare' : 'oh_compose';
  const pageUrl = 'https://www.4d4y.com/forum/post.php?action=' + action + '&tid=123' + suffix + '&' + marker + '=12';
  let submissions = [];
  const field = (name, value) => ({ name, value, type:'hidden', getAttribute(key) { return this[key] || ''; },
    remove() { form.fields = form.fields.filter(item => item !== this); } });
  const message = field('message', '[quote]synthetic quote[/quote]');
  const form = { method: 'post', fields: [field('tid','123'), field('pid','456'), field('formhash','synthetic-token'),
    field('posttime','1'), field('wysiwyg','0'), field('attachnew[][description]','999'), field('attachdel[]','888'),
    field('Filedata','unused')],
    getAttribute(name) { return name === 'action' ? (changes.target || pageUrl.split('&' + marker)[0]) : this[name] || ''; },
    querySelector(selector) {
      if (selector.includes('textarea')) return message;
      if (selector.includes('name=formhash')) return this.fields.find(item => item.name === 'formhash');
      if (selector.includes('submit')) return { value:'yes', getAttribute: () => action === 'edit' ? 'editsubmit':'replysubmit' };
      return null;
    }, querySelectorAll: function(selector) { return selector === 'input[name]' ? this.fields : []; },
    appendChild: function(child) { this.fields.push(child); }
  };
  if (changes.bodyTid) form.fields[0].value = changes.bodyTid;
  if (changes.noToken) form.fields = form.fields.filter(item => item.name !== 'formhash');
  if (changes.method) form.method = changes.method;
  const globals = { URL, window:{}, location:{href: changes.page || pageUrl},
    document: { forms:[form], querySelectorAll: () => [],
      createElement: tag => tag === 'form' ? { fields:[], style:{}, appendChild: function(child) { this.fields.push(child); } } : field('', ''),
      body:{appendChild: () => {}} },
    FormData: class { constructor(value) { this.form = value; } entries() {
      return this.form.fields.map(item => [item.name,item.value]).concat([['message', message.value]]);
    } },
    HTMLFormElement:{prototype:{submit: function() { submissions.push(this); }}}
  };
  const writer = Object.assign(new output.Writer(), { route:{ mode, threadId:'123', postId:mode === 'edit' || changes.key ? '456' : '' }, quickReplyMode:changes.key === 'reppost' ? 'reply' : changes.key ? 'quote' : 'thread', quickReplyTargetPostId:changes.key ? '456' : '',
    replyPreflightSequence:12, formSequence:12, categoryFieldName:'', tagsFieldName:'' });
  const script = mode === 'quick' ? writer.getReplySubmissionScript('synthetic draft', true) :
    writer.getSubmissionScript('', 'synthetic edited draft', '', '', ['10'], [], ['20'], []);
  return { globals, script, message, form, submissions };
}
for (const mode of ['quick','reply','edit']) {
  const current = environment(mode);
  vm.runInNewContext(current.script, current.globals);
  assert.equal(current.submissions.length,1);
  const fields = current.submissions[0].fields;
  assert.ok(!fields.some(field => field.value === '999' || field.value === '888'), 'old staged uploads/deletions must not leak');
  if (mode === 'quick') {
    assert.ok(!fields.some(field => /^(attachnew|attachdel|Filedata)/i.test(field.name)));
    assert.equal(fields.find(field => field.name === 'message').value, '[quote]synthetic quote[/quote]\n\nsynthetic draft');
  } else {
    assert.ok(fields.some(field => field.name === 'attachnew[][description]' && field.value === '10'));
  }
  assert.throws(() => vm.runInNewContext(current.script, current.globals), /post-document-not-current/);
  assert.equal(current.submissions.length,1,'same document cannot submit twice');
  const baseline = environment(mode);
  const pageUrl = baseline.globals.location.href;
  for (const changes of [
    {page:pageUrl.replace('www.4d4y.com','evil.test')}, {page:pageUrl.replace('tid=123','tid=124')},
    {page:pageUrl.replace(/(oh_compose|oh_reply_prepare)=12/, '$1=123')}, {page:pageUrl+'&tid=123'},
    {target:pageUrl.replace('www.4d4y.com','evil.test')},
    {target:pageUrl.replace('post.php','post.php/extra')}, {target:pageUrl.replace('tid=123','tid=124')},
    {bodyTid:'124'}, {noToken:true}, {method:'get'}
  ]) {
    const rejected = environment(mode, changes);
    assert.throws(() => vm.runInNewContext(rejected.script, rejected.globals), /post-(document-not-current|form-not-ready)/);
    assert.equal(rejected.submissions.length,0);
  }
}
console.log('PASS: quick/advanced/edit actual submit scripts bind document, form and one shot; only selected attachments.');
for (const action of ['reply','edit','newthread']) {
  const current = 'https://www.4d4y.com/forum/post.php?action=' + action + '&tid=123&pid=456&fid=51&oh_compose=12';
  const check = value => boundary.isCurrentFourD4yPostPreflightUrl(value, action, '123', '456', 'oh_compose', 12, '51');
  assert.equal(check(current),true);
  for (const value of [current.replace('oh_compose=12','oh_compose=123'), current + '&oh_compose=12',
    current.replace('www.4d4y.com','evil.test'), current + '#fake', current.replace('post.php','post.php/extra'),
    current.replace(action, 'wrong'), action === 'newthread' ? current.replace('fid=51','fid=52') :
      current.replace('tid=123','tid=124')]) assert.equal(check(value), false);
}

for (const key of ['reppost','repquote']) {
  for (const mode of ['quick', key === 'reppost' ? 'reply' : 'quote']) {
    for (const query of ['', '&'+key+'=457', '&repquote=456&reppost=456', '&'+key+'=456']) {
      const e = environment(mode, {key});
      e.globals.location.href += query;
      if (query === '&'+key+'=456') {
        vm.runInNewContext(e.script,e.globals);
        assert.equal(e.submissions.length,1);
      } else {
        assert.throws(() => vm.runInNewContext(e.script,e.globals), /post-document-not-current/);
        assert.equal(e.submissions.length,0);
      }
    }
  }
}
const composer = 'presentation/composer/ForumComposerPage.ets';
const helpers = {};
vm.runInNewContext(compile('class Forms {' +
  method('presentation/thread/ThreadDetailPage.ets','  private prepareReplyForm(', '  private isCurrentReplyPreflightRequest(') +
  method(composer,'  private getPreflightUrl(', '  private isCurrentPreflightRequest(') +
  method(composer,'  private getOutgoingMessage(', '  private submit():') +
  '} exports.Forms = Forms;'), { exports: helpers, QuickReplyMode: { Thread:'thread', Reply:'reply', Quote:'quote' },
  ForumComposerMode:{ Reply:'reply', Quote:'quote', Edit:'edit', NewThread:'newthread' } });
for (const [mode,key] of [['thread',''],['reply','reppost'],['quote','repquote']]) {
  const draft = 'start\n\n' + '长文😀'.repeat(3000) + 'end';
  const prefix = key === 'reppost' ? '回复 97# example' : '[quote]example[/quote]';
  const page = Object.assign(new helpers.Forms(), {
    isThreadPageAlive:true, isReplyComposerVisible:true, quickReplyMode:mode, quickReplyTargetPostId:key?'456':'',
    replyPreflightSequence:0, clearReplyPreflightWatchdog(){}, startReplyPreflightWatchdog(){},
    route:{ mode:mode==='quote'?'quote':'reply', threadId:'123', postId:key?'456':'', forumId:'2' },
    messageDraft:draft, quoteMessagePrefix:prefix
  });
  page.prepareReplyForm('preflight');
  for (const url of [page.replyFormUrl,page.getPreflightUrl(1)]) {
    for (const name of ['repquote','reppost']) {
      assert.deepEqual(new URL(url).searchParams.getAll(name), key===name?['456']:[]);
    }
  }
  assert.equal(page.getOutgoingMessage(draft),(key?prefix+'\n\n':'')+draft);
}

for (const quick of [false,true]) {
  for (const key of ['', 'reppost', 'repquote']) {
    const other = key === 'reppost' ? 'repquote' : 'reppost';
    const same = key || 'reppost';
    for (const [query,fields,ok] of [
      ['',[],true], [same+'=456',[],!!key], ['',[[same,'456']],!!key],
      [same+'=457',[],false], ['',[[same,'457']],false], [other+'=456',[],false],
      ['',[[other,'456']],false], [same+'=456&'+same+'=456',[],false],
      ['',[[same,'456'],[same,'456']],false], [same+'=456',[[same,'456']],false],
      [same+'=456',[[other,'456']],false], [same+'=456',[[same,'457']],false]
    ]) {
      const target = 'https://www.4d4y.com/forum/post.php?action=reply&tid=123&'+query;
      const e = environment(quick?'quick':key==='repquote'?'quote':'reply',{key,target});
      if (key) e.globals.location.href += '&'+key+'=456';
      for (const [name,value] of fields) e.form.fields.push({name,value,getAttribute:k=>k==='name'?name:''});
      if (ok) vm.runInNewContext(e.script,e.globals);
      else assert.throws(()=>vm.runInNewContext(e.script,e.globals),/post-form-not-ready/);
      assert.equal(e.submissions.length,Number(ok));
    }
  }
}
