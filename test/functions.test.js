// The function list. Behaviour is BI's (report-engine/formulaFunctions.js),
// whose test cases are carried over here so the move can't change an answer.
// Run: node --test

var test = require('node:test');
var assert = require('node:assert');
var xf = require('../index');

var ROW = { revenue: 100, cost: 40, city: '  Delhi  ', d: '2026-07-29', blank: null, zero: 0 };
function val(text, row) { return xf.compile(text)(row || ROW); }

test('round — two arguments, nothing is 0, text is null', function () {
  assert.strictEqual(val('round(revenue * 0.1234, 2)'), 12.34);
  assert.strictEqual(val('round(1.6)'), 2);
  assert.strictEqual(val('round(blank)'), 0);
  assert.strictEqual(val('round("abc")'), null);
});

test('math', function () {
  assert.strictEqual(val('abs(-3)'), 3);
  assert.strictEqual(val('ceil(1.2) + floor(1.8)'), 3);
  assert.strictEqual(val('sqrt(9)'), 3);
  assert.strictEqual(val('min(5, 2, 9)'), 2);
  assert.strictEqual(val('max(5, 2, 9)'), 9);
  assert.strictEqual(val('pow(2, 10)'), 1024);
  assert.strictEqual(val('trunc(-1.7)'), -1);
  assert.strictEqual(val('log(exp(2))'), 2);          // natural log, as expr-eval
  assert.strictEqual(val('abs("x")'), null);          // nonsense → null, not NaN
});

test('text', function () {
  assert.strictEqual(val('upper(city)'), '  DELHI  ');
  assert.strictEqual(val('trim(city)'), 'Delhi');
  assert.strictEqual(val('upper(trim(city))'), 'DELHI');
  assert.strictEqual(val('left(trim(city), 3)'), 'Del');
  assert.strictEqual(val('right(trim(city), 3)'), 'lhi');
  assert.strictEqual(val('substring(trim(city), 1, 3)'), 'Del');     // counts from 1
  assert.strictEqual(val('substring(trim(city), 3)'), 'lhi');
  assert.strictEqual(val('replace(trim(city), "l", "L")'), 'DeLhi');
  assert.strictEqual(val('contains(city, "elh")'), true);
  assert.strictEqual(val('startsWith(trim(city), "De") and endsWith(trim(city), "hi")'), true);
  assert.strictEqual(val('concat(trim(city), "-", revenue)'), 'Delhi-100');
  assert.strictEqual(val('length(trim(city))'), 5);
});

test('text of nothing is empty, never "null"', function () {
  assert.strictEqual(val('upper(blank)'), '');
  assert.strictEqual(val('concat(trim(city), blank)'), 'Delhi');
  assert.strictEqual(val('length(blank)'), 0);
});

test('dates', function () {
  assert.strictEqual(val('year(d)'), 2026);
  assert.strictEqual(val('month(d)'), 7);                           // 1–12
  assert.strictEqual(val('day(d)'), 29);
  assert.strictEqual(val('quarter(d)'), 3);
  assert.strictEqual(val('weekday(d)'), 'Wednesday');
  assert.strictEqual(val('datediff("2026-07-01", d)'), 28);
  assert.strictEqual(val('datediff(d, "2026-07-01")'), -28);
  assert.strictEqual(val('dateadd("2026-07-29", 3)'), '2026-08-01');
  assert.strictEqual(val('dateadd("2026-08-01", -3)'), '2026-07-29');
  assert.strictEqual(val('monthname("2026-05-17")'), 'May');
  assert.strictEqual(val('monthname(5)'), 'May');
  assert.strictEqual(val('monthname(13)'), null);
  assert.strictEqual(val('monthkey(d) || " " || quarterkey(d) || " " || daykey(d)'), '2026-07 2026-Q3 2026-07-29');
});

test('the hour of a date and time', function () {
  assert.strictEqual(val('hour("2016-02-08 05:46:00")'), 5);
  assert.strictEqual(val('hour("2016-02-08 23:59:59")'), 23);
  assert.strictEqual(val('hourkey("2016-02-08 05:46:00")'), '2016-02-08 05');
  // A Date by its UTC clock, as a database driver hands a timestamp over —
  // never the server's zone.
  var at = new Date(Date.UTC(2016, 1, 8, 23, 30));
  assert.strictEqual(val('hour(t)', { t: at }), 23);
  assert.strictEqual(val('hourkey(t)', { t: at }), '2016-02-08 23');
  // Text by its own digits, a zone written on it included.
  assert.strictEqual(val('hour("2016-02-08T05:46:00+05:30")'), 5);
  // Other ways of writing a date still give an hour.
  assert.strictEqual(typeof val('hour("Feb 8, 2016 05:46:00 GMT")'), 'number');
  assert.strictEqual(val('hour(t)', { t: 1454910360000 }), 5);
  assert.strictEqual(val('hour(t)', { t: new Date('nonsense') }), null);
  // A date with no time is its midnight; nothing is nothing.
  assert.strictEqual(val('hour("2016-02-08")'), 0);
  assert.strictEqual(val('hourkey("2016-02-08")'), '2016-02-08 00');
  assert.strictEqual(val('hour(blank)'), null);
  assert.strictEqual(val('hourkey("nonsense")'), null);
  // Keys sort as time does.
  assert.ok(val('hourkey("2016-02-08 09:00")') < val('hourkey("2016-02-08 10:00")'));
});

test('a date-only string is that calendar day in any time zone', function () {
  // Built from its parts — "2026-05-01" must never read as April 30th.
  assert.strictEqual(val('day("2026-05-01")'), 1);
  assert.strictEqual(val('month("2026-05-01")'), 5);
});

test('a date function on nothing or nonsense is null', function () {
  assert.strictEqual(val('year(blank)'), null);
  assert.strictEqual(val('year("not a date")'), null);
  assert.strictEqual(val('monthname(blank)'), null);
});

test('ytd / fytd — predicates, up to today, from the run context', function () {
  var ctx = { today: '2026-09-19' };
  function on(text, row, extra) { return xf.compile(text, Object.assign({}, ctx, extra))(row); }
  assert.strictEqual(on('ytd(x)', { x: '2026-09-19' }), true);
  assert.strictEqual(on('ytd(x)', { x: '2026-12-31' }), false);        // later this year is not "so far"
  assert.strictEqual(on('ytd(x)', { x: '2025-06-01' }), false);
  assert.strictEqual(on('ytd(x)', { x: null }), false);                // false, not null
  assert.strictEqual(on('fytd(x)', { x: '2026-04-01' }), true);        // April start (default)
  assert.strictEqual(on('fytd(x)', { x: '2026-03-31' }), false);
  assert.strictEqual(on('fytd(x)', { x: '2026-06-30' }, { fiscalYearStart: 7 }), false);   // July start
  assert.strictEqual(on('fytd(x)', { x: '2026-07-01' }, { fiscalYearStart: 7 }), true);
  // January to March belong to the financial year that began LAST calendar year.
  assert.strictEqual(xf.compile('fytd(x)', { today: '2026-02-10' })({ x: '2025-04-01' }), true);
});

test('the run context is checked', function () {
  assert.throws(function () { xf.compile('fytd(x)', { fiscalYearStart: 13 }); }, /fiscalYearStart must be a month/);
  assert.throws(function () { xf.compile('fytd(x)', { today: 'soon' }); }, /context.today is not a date/);
});

test('null handling', function () {
  assert.strictEqual(val('coalesce(blank, cost)'), 40);
  assert.strictEqual(val('coalesce("", "x")'), 'x');                  // empty counts as missing
  assert.strictEqual(val('coalesce(zero, "x")'), 0);                  // zero does not
  assert.strictEqual(val('ifnull(blank, 0)'), 0);
  assert.strictEqual(val('isnull(blank) and not isnull(cost)'), true);
});

test('between — numbers as numbers, anything else as text; nothing is never between', function () {
  assert.strictEqual(val('between(5, 1, 10)'), true);
  assert.strictEqual(val('between("5", 1, 10)'), true);
  assert.strictEqual(val('between(d, "2026-07-01", "2026-07-31")'), true);
  assert.strictEqual(val('between(blank, 1, 10)'), false);
});

test('only the branch taken is evaluated', function () {
  var calls = 0;
  xf.registerFunction({ name: 'countCalls', category: 'Custom', args: '', description: 'test', example: 'countCalls()', min: 0, max: 0, volatile: true, fn: function () { calls++; return 1; } });
  xf.compile('if(true, 1, countCalls())')({});
  xf.compile('false and countCalls() = 1')({});
  xf.compile('true or countCalls() = 1')({});
  xf.compile('true ? 1 : countCalls()')({});
  assert.strictEqual(calls, 0);
  // …so a branch that would be nonsense can't poison the answer.
  assert.strictEqual(val('if(isnull(blank), 0, year(blank))'), 0);
  assert.strictEqual(val('if(zero != 0, revenue / zero, -1)'), -1);
});

test('fixed parts are worked out once, at compile time', function () {
  assert.strictEqual(xf.compile('upper("pune") || "-" || 2 * 3').isConst, true);
  assert.strictEqual(xf.compile('upper(city)').isConst, false);
  assert.strictEqual(xf.compile('ytd("2026-01-01")').isConst, false);     // depends on today
});

// ── the list itself ──
test('every entry has what the reference panel shows', function () {
  var list = xf.functions();
  list.forEach(function (f) {
    assert.ok(f.name && f.category && f.description && f.example !== undefined, f.name);
    assert.ok(xf.CATEGORIES.indexOf(f.category) !== -1 || f.category === 'Custom', f.name);
  });
  var names = list.map(function (f) { return f.name.toLowerCase(); });
  assert.strictEqual(new Set(names).size, names.length, 'no duplicate names');
  assert.ok(names.indexOf('monthnum') === -1, '1.x alias is accepted but not listed');
});

test('every listed example compiles', function () {
  xf.functions().forEach(function (f) {
    if (f.name.charAt(0) === '$') return;                       // a reference, not a call
    var opts = f.aggregate ? { aggregate: function () { return function () { return 0; }; } } : undefined;
    var r = xf.check(f.example, opts);
    assert.ok(r.ok, f.name + ': ' + r.error);
  });
});

test('registerFunction adds to the list; built-in syntax can\'t be replaced', function () {
  xf.registerFunction({ name: 'initials', category: 'Text', args: 'text', description: 'First letters', example: 'initials(name)', min: 1, max: 1,
    fn: function (v) { return String(v || '').split(/\s+/).map(function (w) { return w.charAt(0); }).join(''); } });
  assert.strictEqual(val('initials(name)', { name: 'Ada King Lovelace' }), 'AKL');
  assert.ok(xf.functions().some(function (f) { return f.name === 'initials'; }));
  assert.throws(function () { xf.registerFunction('if', function () {}); }, /built into the language/);
  assert.throws(function () { xf.registerFunction('sum', function () {}); }, /built into the language/);
});

test('today() and yesterday(): dates from the run, not the clock, when pinned', function () {
  // A scheduled run or a replay pins today, so what it filtered is a fact
  // about when it ran. Month and year boundaries are calendar days.
  assert.equal(xf.compile('today()', { today: '2026-03-01' })({}), '2026-03-01');
  assert.equal(xf.compile('yesterday()', { today: '2026-03-01' })({}), '2026-02-28');
  assert.equal(xf.compile('yesterday()', { today: '2026-01-01' })({}), '2025-12-31');
  assert.equal(xf.compile('datediff(due, today())', { today: '2026-01-20' })({ due: '2026-01-12' }), 8);
  assert.equal(xf.compile('due >= yesterday()', { today: '2026-02-02' })({ due: '2026-02-01' }), true);
});

test('today() unpinned is the local date, and is never folded at compile time', function () {
  var d = new Date();
  var local = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  assert.equal(xf.compile('today()')({}), local);
  assert.match(xf.check('today(1)').error, /^today\(\) needs/);
});

test('today and yesterday are in the reference, under Date', function () {
  var names = xf.functions().filter(function (f) { return f.category === 'Date'; }).map(function (f) { return f.name; });
  assert.ok(names.indexOf('today') >= 0 && names.indexOf('yesterday') >= 0);
});

// Cutting text up and reading file paths — what a step between two others
// needs when one gives a full path and the next wants the file's name.
test('find — position from 1, 0 when absent, follows ignoreCase', function () {
  assert.strictEqual(val('find("asha@x.com", "@")'), 5);
  assert.strictEqual(val('find("abc", "z")'), 0);
  assert.strictEqual(val('find("abc", "")'), 0);
  assert.strictEqual(xf.compile('find("ABC", "b")', { ignoreCase: true })({}), 2);
});

test('textBefore / textAfter — first, nth and last occurrence', function () {
  var row = { p: '/uploads/2026/oct/report.xlsx', e: 'asha@x.com' };
  assert.strictEqual(val('textBefore(e, "@")', row), 'asha');
  assert.strictEqual(val('textAfter(e, "@")', row), 'x.com');
  assert.strictEqual(val('textAfter(p, "/", -1)', row), 'report.xlsx');
  assert.strictEqual(val('textBefore(p, "/", -1)', row), '/uploads/2026/oct');
  assert.strictEqual(val('textAfter(p, "/", 3)', row), 'oct/report.xlsx');
  assert.strictEqual(val('textAfter(p, "/", 9)', row), '');
  assert.strictEqual(val('textBefore(e, "#")', row), '');
});

test('split — a part, the last part, or the whole list', function () {
  var row = { n: 'Asha Kumar Rao' };
  assert.strictEqual(val('split(n, " ", 1)', row), 'Asha');
  assert.strictEqual(val('split(n, " ", -1)', row), 'Rao');
  assert.strictEqual(val('split(n, " ", 7)', row), null);
  assert.deepStrictEqual(val('split(n, " ")', row), ['Asha', 'Kumar', 'Rao']);
  assert.strictEqual(val('length(split(n, " "))', row), 3);
});

test('extract — first match or its group; a bad pattern says so', function () {
  var row = { t: 'paid INV-2041 and INV-2042' };
  assert.strictEqual(val('extract(t, "INV-[0-9]+")', row), 'INV-2041');
  assert.strictEqual(val('extract(t, "INV-([0-9]+)")', row), '2041');
  assert.strictEqual(val('extract(t, "XYZ")', row), '');
  assert.throws(function () { val('extract(t, "(")', row); }, /is not a pattern/);
});

test('toNumber — text from a file as a number', function () {
  assert.strictEqual(val('toNumber(" 1,200.50 ")'), 1200.5);
  assert.strictEqual(val('toNumber("abc")'), null);
  assert.strictEqual(val('toNumber("")'), null);
  assert.strictEqual(val('toNumber(7)'), 7);
});

test('fileName / fileExtension / folder — either slash', function () {
  var row = { p: '/uploads/2026/report.final.xlsx', w: 'C:\\data\\in\\a.csv', bare: 'README' };
  assert.strictEqual(val('fileName(p)', row), 'report.final.xlsx');
  assert.strictEqual(val('fileExtension(p)', row), 'xlsx');
  assert.strictEqual(val('folder(p)', row), '/uploads/2026');
  assert.strictEqual(val('fileName(w)', row), 'a.csv');
  assert.strictEqual(val('folder(w)', row), 'C:\\data\\in');
  assert.strictEqual(val('fileName(bare)', row), 'README');
  assert.strictEqual(val('fileExtension(bare)', row), '');
  assert.strictEqual(val('folder(bare)', row), '');
});
