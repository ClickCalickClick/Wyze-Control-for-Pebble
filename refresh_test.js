const https = require('https');
const crypto = require('crypto');

// --- Credentials via env vars (never commit secrets) ---
const KEY_ID = process.env.WYZE_KEY_ID || 'YOUR_KEY_ID';
const API_KEY = process.env.WYZE_API_KEY || 'YOUR_API_KEY';
const EMAIL = process.env.WYZE_EMAIL || 'YOUR_EMAIL@example.com';
const PASSWORD = process.env.WYZE_PASSWORD || 'YOUR_PASSWORD';

const WYZE_APP_NAME = 'com.hualai';
const WYZE_APP_VERSION = '2.19.14';
const WYZE_PHONE_ID = 'wyze_developer_api';
const WYZE_SC = 'a626948714654991afd3c0dbd7cdb901';
const WYZE_SV_REFRESH_TOKEN = 'd91914dd28b7492ab9dd17f7707d35a3';
// --------------------------------------------------------

/**
 * Diagnostic for the auth-caching investigation.
 *
 * Goal: determine why sessions die after a few hours. Specifically:
 *   1. What does the developer-API login response actually contain? Does it return a
 *      `refresh_token` and/or any expiry hint (`expires_in`, `access_token_expire`)?
 *   2. Does the legacy refresh endpoint (api.wyzecam.com/app/user/refresh_token, what
 *      the app currently uses) accept a developer-API token?
 *   3. Does the developer-auth host (auth-prod.api.wyze.com) offer a working refresh?
 *
 * Run: WYZE_KEY_ID=... WYZE_API_KEY=... WYZE_EMAIL=... WYZE_PASSWORD=... node refresh_test.js
 */

function tripleMd5(s) {
  return crypto.createHash('md5').update(
    crypto.createHash('md5').update(
      crypto.createHash('md5').update(s).digest('hex')
    ).digest('hex')
  ).digest('hex');
}

function postJson(hostname, path, body, headers) {
  return new Promise((resolve) => {
    const postData = JSON.stringify(body);
    const req = https.request({
      hostname: hostname,
      path: path,
      method: 'POST',
      headers: Object.assign({
        'Content-Type': 'application/json;charset=utf-8',
        'Content-Length': Buffer.byteLength(postData)
      }, headers || {})
    }, (res) => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(data); } catch (e) { /* leave raw */ }
        resolve({ status: res.statusCode, parsed: parsed, raw: data });
      });
    });
    req.on('error', (e) => resolve({ status: 0, parsed: null, raw: 'ERR ' + e.message }));
    req.write(postData);
    req.end();
  });
}

function buildBasePayload(token) {
  return {
    access_token: token,
    app_name: WYZE_APP_NAME,
    app_ver: WYZE_APP_NAME + '___' + WYZE_APP_VERSION,
    app_version: WYZE_APP_VERSION,
    phone_id: WYZE_PHONE_ID,
    phone_system_type: '2',
    sc: WYZE_SC,
    ts: Date.now()
  };
}

async function main() {
  // 1) Login and inspect the response shape.
  console.log('=== 1) Login (auth-prod.api.wyze.com/api/user/login) ===');
  const login = await postJson('auth-prod.api.wyze.com', '/api/user/login', {
    email: EMAIL,
    password: tripleMd5(PASSWORD),
    nonce: String(Date.now())
  }, {
    'x-api-key': 'RckMFKbsds5p6QY3COEXc2ABwNTYY0q18ziEiSEm',
    'apikey': API_KEY,
    'keyid': KEY_ID,
    'User-Agent': 'wyze_android_2.49.0'
  });

  console.log('status:', login.status);
  if (!login.parsed) { console.log('raw:', login.raw); return; }

  const keys = Object.keys(login.parsed);
  console.log('response keys:', keys.join(', '));
  console.log('has access_token:', !!login.parsed.access_token);
  console.log('has refresh_token:', !!login.parsed.refresh_token,
    '(type:', typeof login.parsed.refresh_token + ')');
  // Surface any field that looks like an expiry hint.
  keys.filter(k => /expire|expir|ttl|valid/i.test(k))
    .forEach(k => console.log('expiry-ish field:', k, '=', login.parsed[k]));

  const accessToken = login.parsed.access_token;
  const refreshToken = login.parsed.refresh_token;
  if (!accessToken) {
    console.log('No access_token — cannot test refresh. mfa_options:',
      JSON.stringify(login.parsed.mfa_options));
    return;
  }
  if (!refreshToken) {
    console.log('\n>>> Developer-API login returned NO refresh_token. ' +
      'The app cannot refresh — it must rely on the saved password hash. <<<');
  }

  // 2) Legacy refresh endpoint (what the app currently calls).
  console.log('\n=== 2) Refresh via api.wyzecam.com/app/user/refresh_token (current app endpoint) ===');
  const legacyPayload = buildBasePayload(accessToken);
  legacyPayload.sv = WYZE_SV_REFRESH_TOKEN;
  legacyPayload.refresh_token = refreshToken || '';
  const legacy = await postJson('api.wyzecam.com', '/app/user/refresh_token', legacyPayload);
  console.log('status:', legacy.status,
    '| code:', legacy.parsed && legacy.parsed.code,
    '| msg:', legacy.parsed && legacy.parsed.msg);
  console.log('got new access_token:',
    !!(legacy.parsed && legacy.parsed.data && legacy.parsed.data.access_token));
  if (!legacy.parsed) console.log('raw:', legacy.raw);

  // 3) Developer-auth host refresh (per API_FEASIBILITY_REPORT, refresh lives here).
  console.log('\n=== 3) Refresh via auth-prod.api.wyze.com (developer-auth host) ===');
  const altHeaders = {
    'x-api-key': 'RckMFKbsds5p6QY3COEXc2ABwNTYY0q18ziEiSEm',
    'apikey': API_KEY,
    'keyid': KEY_ID,
    'User-Agent': 'wyze_android_2.49.0'
  };
  const alt = await postJson('auth-prod.api.wyze.com', '/api/user/refresh_token', {
    refresh_token: refreshToken || ''
  }, altHeaders);
  console.log('status:', alt.status,
    '| keys:', alt.parsed ? Object.keys(alt.parsed).join(', ') : '(unparsed)');
  console.log('got new access_token:', !!(alt.parsed && alt.parsed.access_token));
  if (!alt.parsed) console.log('raw:', alt.raw);

  console.log('\n=== Summary ===');
  console.log('login refresh_token present :', !!refreshToken);
  console.log('legacy refresh worked       :',
    !!(legacy.parsed && legacy.parsed.data && legacy.parsed.data.access_token));
  console.log('auth-prod refresh worked    :', !!(alt.parsed && alt.parsed.access_token));
}

main();
