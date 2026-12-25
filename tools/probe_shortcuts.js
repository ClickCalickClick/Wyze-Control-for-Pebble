#!/usr/bin/env node
/*
 * Finds which Wyze cloud call returns an account's shortcuts.
 *
 * Read-only: every request below is a list call. Nothing here runs a shortcut
 * or changes a device. run_action_list and run_action are deliberately absent,
 * because those EXECUTE actions.
 *
 * Usage, from the repo root, with .env filled in (see .env.example):
 *   node --env-file=.env tools/probe_shortcuts.js
 *
 * Needs Node 20.6+ and at least one Shortcut in the Wyze app. The output shows
 * field names and value types, plus the names of your shortcuts and automations.
 * Tokens, IDs, MACs and other values are not printed.
 *
 * A new login can invalidate the watch app's session; "Stay Signed In" recovers.
 */
const crypto = require('crypto');

const API = process.env.PROBE_API_BASE || 'https://api.wyzecam.com';
const LOGIN = process.env.PROBE_LOGIN_URL || 'https://auth-prod.api.wyze.com/api/user/login';

// sv values: device list is the one the app already uses. The automation and
// scene ones come from an old decompiled Wyze app (nblavoie/wyzecam-api).
const SV_DEVICE_LIST = 'c417b62d72ee44bf933054bdca183e77';
const SV_AUTOMATIONS = '46d88bb23b724ba9978a8f5476140143';
const SV_SCENES = 'bc885febd79046ad924705abab1055cc';

const CANDIDATES = [
  ['/app/v2/home_page/get_object_list', SV_DEVICE_LIST],
  ['/app/v2/auto_group/get_list', undefined],
  ['/app/v2/auto_group/get_list', SV_AUTOMATIONS],
  ['/app/v2/auto/get_auto_action_list', SV_AUTOMATIONS],
  ['/app/auto/get_auto_action_list', SV_AUTOMATIONS],
  ['/app/scene/get_scene_info_list', SV_SCENES],
];

const NAME_KEY = /^(auto|action|scene|rule|group|shortcut|auto_group)_?name$/i;
const AUTO_KEY = /auto|scene|rule|shortcut|favou?rite/i;

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

async function post(url, body, headers) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json;charset=utf-8', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* reported as non-JSON below */ }
  return { status: res.status, json };
}

function describe(value, key, depth) {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) {
    if (!value.length) return '[] (empty)';
    const names = value
      .map((v) => v && typeof v === 'object' && Object.keys(v).find((k) => NAME_KEY.test(k) && v[k]))
      .map((k, i) => k && value[i][k])
      .filter(Boolean);
    return `[${value.length} items]` + (names.length ? ` names: ${JSON.stringify(names)}` : '') +
      `, first: ${describe(value[0], key, depth)}`;
  }
  if (value && typeof value === 'object') {
    if (depth > 5) return '{...}';
    return '{\n' + Object.keys(value)
      // An object keyed by device MAC would leak it through the key itself.
      .map((k) => `${pad}  ${/^[0-9A-F]{12}$/i.test(k) ? '<mac>' : k}: ${describe(value[k], k, depth + 1)}`)
      .join('\n') + `\n${pad}}`;
  }
  if (value === null) return 'null';
  if (typeof value === 'string') return `string(${value.length})`;
  return typeof value;
}

async function main() {
  const { WYZE_EMAIL, WYZE_PASSWORD, WYZE_API_KEY, WYZE_KEY_ID } = process.env;
  if (!WYZE_EMAIL || !WYZE_PASSWORD || !WYZE_API_KEY || !WYZE_KEY_ID) {
    throw new Error('Fill in WYZE_EMAIL, WYZE_PASSWORD, WYZE_API_KEY and WYZE_KEY_ID in .env');
  }

  const login = await post(LOGIN, {
    email: WYZE_EMAIL,
    password: md5(md5(md5(WYZE_PASSWORD))),
    nonce: String(Date.now()),
  }, {
    'x-api-key': process.env.WYZE_X_API_KEY || 'RckMFKbsds5p6QY3COEXc2ABwNTYY0q18ziEiSEm',
    apikey: WYZE_API_KEY,
    keyid: WYZE_KEY_ID,
    'User-Agent': 'wyze_android_2.49.0',
  });
  const token = login.json && login.json.access_token;
  if (!token) {
    const mfa = login.json && login.json.mfa_options && login.json.mfa_options.length;
    throw new Error(`Login failed (HTTP ${login.status})${mfa ? ': account requires 2FA' : ''}`);
  }
  console.log('Login OK\n');

  for (const [path, sv] of CANDIDATES) {
    console.log(`=== ${path}${sv ? '' : ' (no sv)'}`);
    try {
      const { status, json } = await post(API + path, {
        access_token: token,
        app_name: 'com.hualai',
        app_ver: 'com.hualai___2.19.14',
        app_version: '2.19.14',
        phone_id: 'wyze_developer_api',
        phone_system_type: '2',
        sc: 'a626948714654991afd3c0dbd7cdb901',
        sv,
        ts: Date.now(),
      });
      console.log(`HTTP ${status} code=${json ? json.code : 'non-JSON'} msg=${json ? json.msg : ''}`);
      let data = json && json.data;
      if (data && path.endsWith('get_object_list')) {
        console.log(`all keys: ${Object.keys(data).join(', ')}`);
        data = Object.fromEntries(Object.entries(data).filter(([k]) => AUTO_KEY.test(k)));
      }
      if (data) console.log(describe(data, 'data', 0));
    } catch (e) {
      console.log(`request failed: ${e.message}`);
    }
    console.log('');
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
