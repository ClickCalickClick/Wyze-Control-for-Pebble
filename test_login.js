// Offline test of the sign-in flow in src/pkjs/index.js. Wyze, the phone and the watch
// are all simulated; no real credentials or network are used. Run: node test_login.js
var assert = require('assert');
var Module = require('module');
var path = require('path');
var md5 = require('./src/pkjs/md5.js');
var hash = function(p) { return md5(md5(md5(p))); };
var INDEX = path.join(__dirname, 'src/pkjs/index.js');

// Clay's stored-settings behaviour: the whole object is replaced on every save.
function FakeClay() {}
FakeClay.prototype.generateUrl = function() { return ''; };
FakeClay.prototype.getSettings = function(r) { localStorage.setItem('clay-settings', r); };
var realLoad = Module._load;
Module._load = function(name) {
  return name === '@rebble/clay' ? FakeClay : realLoad.apply(this, arguments);
};

function start(stored, login) {
  var app = { on: {}, watch: { status: null, message: '' }, logins: [], store: stored };
  global.localStorage = {
    getItem: function(k) { return k in stored ? stored[k] : null; },
    setItem: function(k, v) { stored[k] = String(v); },
    removeItem: function(k) { delete stored[k]; }
  };
  global.Pebble = {
    addEventListener: function(n, f) { app.on[n] = f; },
    openURL: function() {},
    sendAppMessage: function(m) { // same rules as in_recv_handler in WyzeControl.c
      if (m.AuthMessage !== undefined) {
        assert(Buffer.byteLength(m.AuthMessage) <= 31, 'too long for watch: ' + m.AuthMessage);
        app.watch.message = m.AuthMessage;
      } else if (m.AuthStatus !== undefined) {
        app.watch.status = m.AuthStatus;
        if (m.AuthStatus !== 1) app.watch.message = '';
      }
    }
  };
  global.XMLHttpRequest = function() { this.headers = {}; };
  global.XMLHttpRequest.prototype = {
    open: function(m, url) { this.url = url; },
    setRequestHeader: function(k, v) { this.headers[k] = v; },
    send: function(body) {
      if (this.url.indexOf('/api/user/login') < 0) return;
      var sent = JSON.parse(body);
      app.logins.push({ email: sent.email, password: sent.password,
                        key: this.headers.apikey, id: this.headers.keyid });
      var res = login(sent, this.headers);
      if (!res) { this.onerror(); return; }
      this.readyState = 4; this.status = res[0]; this.responseText = JSON.stringify(res[1]);
      this.onload();
    }
  };
  delete require.cache[INDEX];
  require(INDEX);
  app.on.ready({});
  app.save = function(o) { app.on.webviewclosed({ response: JSON.stringify(o) }); };
  app.saved = function() { return JSON.parse(stored['clay-settings']); };
  return app;
}
function form(o) {
  var f = { WyzeEmail: 'a@b.c', WyzePassword: '', WyzeKeyID: 'id', WyzeAPIKey: 'key', WyzeAutoReauth: true };
  Object.keys(o || {}).forEach(function(k) { f[k] = o[k]; });
  return f;
}
var ok = function() { return [200, { access_token: 't', refresh_token: 'r', mfa_options: null }]; };
var bad = function() { return [400, { errorCode: 1000, description: 'Invalid credentials' }]; };

var tests = {
  'stray spaces are removed from email and keys, never from the password': function() {
    var app = start({}, ok);
    app.save(form({ WyzeEmail: ' a@b.c ', WyzePassword: 'pw ', WyzeKeyID: 'id\n', WyzeAPIKey: ' key' }));
    assert.deepStrictEqual(app.logins, [{ email: 'a@b.c', password: hash('pw '), key: 'key', id: 'id' }]);
    assert.strictEqual(app.store.wyze_access_token, 't');
    assert.strictEqual(app.saved().WyzePassword, undefined);
  },
  'changing only the API key signs in without retyping the password': function() {
    var app = start({}, function(b, h) { return h.apikey === 'good' ? ok() : bad(); });
    app.save(form({ WyzePassword: 'pw', WyzeAPIKey: 'wrong' }));
    assert(!app.store.wyze_access_token);
    app.save(form({ WyzeAPIKey: 'good' }));
    assert.strictEqual(app.logins[1].password, hash('pw'));
    assert.strictEqual(app.store.wyze_access_token, 't');
  },
  'saving settings keeps Stay Signed In working': function() {
    var app = start({}, ok);
    app.save(form({ WyzePassword: 'pw' }));
    app.save(form());
    assert.strictEqual(app.saved().WyzePasswordHash, hash('pw'));
  },
  'the saved hash is dropped for another email, on opt-out and on logout': function() {
    [{ WyzeEmail: 'x@y.z' }, { WyzeAutoReauth: false }, { WyzeLogout: true }].forEach(function(o) {
      var app = start({}, ok);
      app.save(form({ WyzePassword: 'pw' }));
      app.save(form(o));
      assert.strictEqual(app.saved().WyzePasswordHash, undefined, JSON.stringify(o));
    });
  },
  'a failed login is explained on the watch and in Settings': function() {
    [[bad, 'Login failed, see Settings', /Google or Apple/],
     [function() { return [429, {}]; }, 'Too many tries, wait', /Too many/],
     [function() { return [503, {}]; }, 'Wyze is down, try later', /having trouble/],
     [function() { return null; }, 'Cannot reach Wyze', /Network error/],
     [function() { return [200, { access_token: null, mfa_options: ['TotpVerificationCode'] }]; },
      'Wyze wants a 2FA code', /two-factor/]
    ].forEach(function(c) {
      var app = start({}, c[0]);
      app.save(form({ WyzePassword: 'pw' }));
      assert.deepStrictEqual(app.watch, { status: 0, message: c[1] });
      assert(c[2].test(app.store.wyze_auth_message), app.store.wyze_auth_message);
    });
  },
  'a failed automatic sign-in at launch keeps its reason': function() {
    var app = start({ 'clay-settings': JSON.stringify(form({ WyzePasswordHash: 'h' })) }, bad);
    assert.deepStrictEqual(app.watch, { status: 0, message: 'Login failed, see Settings' });
    app.on.appmessage({ payload: { AppReady: 1 } });
    assert.deepStrictEqual(app.watch, { status: 0, message: 'Login failed, see Settings' });
  }
};
var log = console.log, failed = 0;
Object.keys(tests).forEach(function(name) {
  console.log = function() {};
  var err = null;
  try { tests[name](); } catch (e) { err = e; }
  console.log = log;
  if (err) failed++;
  console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n' + err.stack : ''));
});
process.exit(failed ? 1 : 0);
