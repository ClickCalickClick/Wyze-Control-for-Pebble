// Runs the phone-side code against a stand-in for Wyze's cloud in which each bulb
// obeys only the commands the real one is documented to obey.
// Run with: node --test test/*.test.js
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var SOURCE = path.join(__dirname, '..', 'src', 'pkjs', 'index.js');

function start(device, options) {
  options = options || {};
  var props = { P3: '0' };
  var calls = [];
  var toWatch = [];
  var handlers = {};
  var store = { wyze_access_token: 'old', wyze_token_issued_at: String(Date.now()), wyze_refresh_token: 'r' };
  var expired = !!options.expired;

  function answer(url, body) {
    var where = url.replace('https://api.wyzecam.com', '');
    if (where === '/app/user/refresh_token') {
      expired = false;
      return { code: '1', msg: 'SUCCESS', data: { access_token: 'new', refresh_token: 'r2' } };
    }
    if (where === '/app/v2/home_page/get_object_list') {
      return { code: '1', msg: 'SUCCESS', data: { device_list: [{
        mac: 'MAC', product_model: device.model, product_type: device.type, nickname: 'Lamp',
        conn_state: 1, device_params: { switch_state: Number(props.P3) }
      }] } };
    }
    if (where === '/app/v2/auto/run_action_list' && !body.action_list) return { code: '1', msg: 'SUCCESS', data: {} };

    calls.push(where);
    if (expired) return { code: options.expired, msg: 'AccessTokenError' };
    var changes = body.property_list ||
      (body.device_list && body.device_list[0].property_list) ||
      (body.action_list && body.action_list[0].action_params.list[0].plist) ||
      [{ pid: body.pid, pvalue: body.pvalue }];
    var verdict = device.obeys(where, changes[0].pid);
    if (verdict === 'reject') return { code: '1001', msg: 'INVALID_PARAMETER' };
    if (verdict) props[changes[0].pid] = changes[0].pvalue;
    return { code: '1', msg: 'SUCCESS' }; // also when the bulb silently ignores it
  }

  function FakeXHR() {}
  FakeXHR.prototype = {
    open: function(method, url) { this.url = url; },
    setRequestHeader: function() {},
    send: function(body) {
      this.readyState = 4;
      this.status = 200;
      this.responseText = JSON.stringify(answer(this.url, JSON.parse(body)));
      this.onload();
    }
  };

  vm.runInNewContext(fs.readFileSync(SOURCE, 'utf8'), {
    console: { log: function() {} },
    XMLHttpRequest: FakeXHR,
    setTimeout: function(fn) { fn(); },
    localStorage: {
      getItem: function(k) { return k in store ? store[k] : null; },
      setItem: function(k, v) { store[k] = String(v); },
      removeItem: function(k) { delete store[k]; }
    },
    Pebble: {
      addEventListener: function(name, fn) { handlers[name] = fn; },
      sendAppMessage: function(msg, ok) { toWatch.push(msg); if (ok) ok(); }
    },
    require: function(name) {
      if (name === '@rebble/clay') return function() {};
      if (name === 'jpeg-js') return { decode: function() {} };
      return require(path.join(path.dirname(SOURCE), name));
    }
  });
  handlers.ready();
  calls.length = 0;

  return {
    props: props,
    calls: calls,
    press: function(payload) { handlers.appmessage({ payload: payload }); },
    watchState: function() {
      return toWatch.filter(function(m) { return m.DeviceState !== undefined; }).pop().DeviceState;
    }
  };
}

var SINGLE = '/app/v2/device/set_property';
var LIST = '/app/v2/device/set_property_list';
var BULK = '/app/v2/device_list/set_property_list';
var MESH = '/app/v2/auto/run_action_list';

var DEVICES = {
  'white bulb': { model: 'WLPA19', type: 'Light',
    obeys: function(where, pid) { return where === (pid === 'P3' ? BULK : LIST); } },
  'color bulb': { model: 'WLPA19C', type: 'MeshLight',
    obeys: function(where) { return where === MESH; } },
  'HL_A19C2 bulb': { model: 'HL_A19C2', type: 'MeshLight',
    obeys: function(where) { return where === SINGLE || 'reject'; } },
  'plug': { model: 'WLPP1', type: 'Plug',
    obeys: function(where) { return where === SINGLE; } }
};

Object.keys(DEVICES).forEach(function(name) {
  test(name + ' turns on and off', function() {
    var app = start(DEVICES[name]);
    app.press({ ActionToggle: 0 });
    assert.equal(app.props.P3, '1');
    assert.equal(app.watchState(), 1);
    app.press({ ActionToggle: 0 });
    assert.equal(app.props.P3, '0');
    assert.equal(app.watchState(), 0);
  });

  if (name === 'plug') return;
  test(name + ' changes brightness and color temperature', function() {
    var app = start(DEVICES[name]);
    app.press({ ActionToggle: 0, ActionType: 2, ActionValue: 40 });
    assert.equal(app.props.P1501, '40');
    app.press({ ActionToggle: 0, ActionType: 3, ActionValue: 1 });
    assert.equal(app.props.P1502, '6500');
  });
});

['color bulb', 'HL_A19C2 bulb'].forEach(function(name) {
  test(name + ' changes color', function() {
    var app = start(DEVICES[name]);
    app.press({ ActionToggle: 0, ActionType: 3, ActionValue: 4 });
    assert.equal(app.props.P1507, '0000ff');
  });
});

test('a rejected command falls back to the other endpoint', function() {
  var app = start({ model: 'NEW_MESH', type: 'MeshLight', obeys: DEVICES['HL_A19C2 bulb'].obeys });
  app.press({ ActionToggle: 0 });
  assert.deepEqual(app.calls, [MESH, SINGLE]);
  assert.equal(app.props.P3, '1');
});

test('when everything is rejected the watch shows the old state again', function() {
  var app = start({ model: 'WLPA19C', type: 'MeshLight', obeys: function() { return 'reject'; } });
  app.press({ ActionToggle: 0 });
  assert.equal(app.watchState(), 0);
});

[2001, '2001'].forEach(function(code) {
  test('brightness survives an expired session, code ' + JSON.stringify(code), function() {
    var app = start(DEVICES['color bulb'], { expired: code });
    app.press({ ActionToggle: 0, ActionType: 2, ActionValue: 60 });
    assert.equal(app.props.P1501, '60');
  });
});
