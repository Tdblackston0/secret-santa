/**
 * Blackston Secret Santa: saves everyone's list in this Google Sheet.
 * Paste into Extensions > Apps Script, then run setup() once.
 *
 * Passcodes live in the "People" tab, column B. Never put them in this file.
 */

const SHEET_NAME = 'People';
const PEOPLE = ['Mom', 'Dad', 'Terrel', 'Kayla', 'Daquan', 'Lauryn'];
const MAX_ITEMS = 30;
const MAX_TRIES = 25;       // wrong passcodes, all phones together, before a pause
const PAUSE_SECONDS = 600;

/** Run once. Creates the People tab with everyone's name. Safe to run again. */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (book.getSheetByName(SHEET_NAME)) return;
  const sheet = book.insertSheet(SHEET_NAME, 0);
  sheet.getRange(1, 1, PEOPLE.length + 1, 3).setNumberFormat('@');  // plain text keeps 0412 as 0412
  sheet.getRange(1, 1, 1, 3)
    .setValues([['Name', 'Passcode (birthday, MMDD)', 'List (saved by the website)']])
    .setFontWeight('bold');
  sheet.getRange(2, 1, PEOPLE.length, 1).setValues(PEOPLE.map(function (n) { return [n]; }));
  sheet.setFrozenRows(1);
}

function doGet() {
  return json_({ ok: true, message: 'Working.' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const passcode = String(req.passcode || '').trim();
    const people = rows_();
    const cache = CacheService.getScriptCache();
    const tries = Number(cache.get('tries') || 0);
    if (tries >= MAX_TRIES) return fail_('paused', 'Too many wrong passcodes. Wait 10 minutes and try again.');

    // The passcode says who this is. Nothing is shown or saved without one.
    let matches = /^\d{4}$/.test(passcode)
      ? people.filter(function (p) { return p.passcode === passcode; }) : [];
    if (!matches.length) {
      cache.put('tries', String(tries + 1), PAUSE_SECONDS);
      return fail_('passcode', "That passcode isn't right. Use your birthday: 2 digits for the month, then 2 for the day.");
    }
    // Two people with the same birthday: ask which one.
    if (req.name) matches = matches.filter(function (p) { return p.name === req.name; });
    if (!matches.length) return fail_('name', 'Please type your passcode again.');
    if (matches.length > 1) {
      return json_({ ok: false, code: 'who', names: matches.map(function (p) { return p.name; }) });
    }
    const me = matches[0];
    if (req.action === 'save') return save_(me, req.items);
    if (req.action === 'title') return json_({ ok: true, title: findTitle_(text_(req.link, 1000)) });
    if (req.action === 'enter') {
      return json_({ ok: true, me: me.name, lists: people.map(function (p) { return { name: p.name, items: p.items }; }) });
    }
    return fail_('request', 'Unknown action.');
  } catch (err) {
    console.error(err);
    return fail_('server', 'Something went wrong. Please try again.');
  }
}

function save_(person, raw) {
  if (!Array.isArray(raw)) return fail_('request', 'Nothing to save.');
  const items = raw.slice(0, MAX_ITEMS).map(function (i) {
    const link = text_(i && i.link, 1000);
    return { title: text_(i && i.title, 200), link: /^https?:\/\//i.test(link) ? link : '' };
  }).filter(function (i) { return i.title || i.link; });

  // JSON starts with "[", so Sheets can never read it as a formula.
  sheet_().getRange(person.row, 3).setValue(JSON.stringify(items));
  SpreadsheetApp.flush();
  return json_({ ok: true });
}

function rows_() {
  const sheet = sheet_();
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, 3).getDisplayValues().map(function (r, i) {
    let items = [];
    try { items = JSON.parse(r[2]) || []; } catch (err) { /* empty list */ }
    return { row: i + 2, name: r[0].trim(), passcode: code_(r[1]), items: items };
  }).filter(function (r) { return r.name; });
}

/* ----- item names from links ----- */

/** Reads the store page's name. Falls back to the words in the link, then to ''. */
function findTitle_(link) {
  let url = link, html = '';
  try {
    for (let hop = 0; hop < 6 && /^https?:\/\//i.test(url); hop++) {
      const res = UrlFetchApp.fetch(url, {
        followRedirects: false, muteHttpExceptions: true,
        headers: { 'Accept': 'text/html', 'Accept-Language': 'en-US,en' }
      });
      const code = res.getResponseCode();
      const headers = res.getHeaders();
      const next = headers.Location || headers.location;
      if (code >= 300 && code < 400 && next) {
        const origin = url.match(/^https?:\/\/[^\/?#]+/i)[0];
        url = /^https?:/i.test(next) ? next : /^\/\//.test(next) ? 'https:' + next : origin + '/' + String(next).replace(/^\//, '');
        continue;
      }
      if (code === 200) html = res.getContentText().slice(0, 1500000);
      break;
    }
  } catch (err) { console.warn('Lookup failed: ' + err); }
  return titleFromPage_(html, url) || titleFromLink_(url) || titleFromLink_(link);
}

function titleFromPage_(html, url) {
  const found = [];
  (html.match(/<meta\b[^>]*>/gi) || []).forEach(function (tag) {
    if (!/(?:property|name)\s*=\s*["']?(?:og|twitter):title\b/i.test(tag)) return;
    const m = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (m) found.push(m[1] || m[2] || '');
  });
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (t) found.push(t[1]);
  for (let i = 0; i < found.length; i++) {
    const title = tidy_(found[i], url);
    if (title) return title;
  }
  return '';
}

function tidy_(raw, url) {
  const site = (url.match(/^https?:\/\/(?:www\.)?([^\/?#:]+)/i) || ['', ''])[1].toLowerCase();
  const brand = site.split('.').slice(-2)[0];
  const isStore = function (s) {
    const plain = s.toLowerCase().replace(/[^a-z0-9.]/g, '');
    return plain === site || plain.split('.')[0] === brand;
  };
  let s = unescape_(raw).replace(/\s+/g, ' ').trim();
  if (brand === 'amazon') s = s.replace(/^amazon\.[a-z.]+\s*:\s*/i, '').split(' : ')[0];
  const parts = s.split(/\s+[|\u2013\u2014-]\s+/);
  if (parts.length > 1 && isStore(parts[parts.length - 1])) {
    s = s.slice(0, s.lastIndexOf(parts[parts.length - 1])).replace(/\s*[|\u2013\u2014-]\s*$/, '');
  }
  s = s.trim();
  // Pages that stores show to automated visitors are not item names.
  if (!s || isStore(s) || /robot|captcha|access denied|just a moment|are you human|attention required|page not found|not found|^sorry|^error|^403|^404|^log ?in|^sign ?in|page unavailable/i.test(s)) return '';
  return shorten_(s);
}

/** ".../wool-blend-socks/p/123" becomes "Wool blend socks". Keep in step with nameFromLink in index.html. */
function titleFromLink_(url) {
  const path = url.replace(/^https?:\/\/[^\/?#]+/i, '').split(/[?#]/)[0];
  let best = [], bestReal = 0;
  path.split('/').forEach(function (part) {
    if (part.indexOf('=') !== -1) return;  // tracking, like Amazon's "ref=pd_..."
    let text = part;
    try { text = decodeURIComponent(part); } catch (err) { /* use as is */ }
    const words = text.replace(/\.(html?|php|aspx?)$/i, '').split(/[-_+\s]+/).filter(String);
    while (words.length && /\d{4,}/.test(words[words.length - 1])) words.pop();  // item numbers
    // The part with the most real words wins, as long as most of it is words.
    const real = words.filter(function (w) { return /^[a-z']{3,}$/i.test(w); }).length;
    if (real >= 2 && real * 2 >= words.length && real > bestReal) { best = words; bestReal = real; }
  });
  if (!best.length) return '';
  const s = best.join(' ');
  return shorten_(s.charAt(0).toUpperCase() + s.slice(1));
}

function shorten_(s) {
  return s.length <= 100 ? s : s.slice(0, 100).replace(/[\s,;:(-]+\S*$/, '') + '\u2026';
}

function unescape_(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', rsquo: '\u2019', lsquo: '\u2018', reg: '\u00ae', trade: '\u2122' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, code) {
    if (code.charAt(0) !== '#') return named[code.toLowerCase()] || all;
    const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}

/** Puts back a leading zero if Sheets dropped it (603 becomes 0603). */
function code_(s) {
  const digits = s.trim();
  return /^\d{3}$/.test(digits) ? '0' + digits : digits;
}

function sheet_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Run setup() first.');
  return sheet;
}

function text_(s, max) { return String(s == null ? '' : s).trim().slice(0, max); }
function fail_(code, message) { return json_({ ok: false, code: code, message: message }); }
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
