# @xeplr/expression-handler — map

The one formula engine for xeplr: own tokenizer/parser (no eval, no deps) → stored JSON tree →
compiled-once closures; one function list; totals over lists (`sumif` …); 1.x `{ left, op, right }`
conditions. Runs in Node and the browser. Used by BI (report-engine, text templates, UI), workflow
engine/suite workflow, actions, actions-params. SQL translation of formulas is NOT here (BI owns it).

## Where things are
- `index.js` — public API + compile caches (`plainCache`, `textCache`, `treeCache`; `contextKey()`), `compile()`, `analyze()`, `check()` (never throws, for editors), `implementations()` (functions without the language), `registerFunction()` (clears caches), 1.x aliases (`formula.*`, `evaluate`, `toPredicate`, …)
- `lib/parse.js` → `tokenize()`, `parse(src, options)`; `BLOCKED` (`__proto__`/`constructor`/`prototype`). Header documents every tree node shape and precedence
- `lib/compile.js` → `compileTree(tree, options)`, `DEFAULTS` (run context + limits); inner `c()` dispatches on node keys; `getter()`, `callOf()`, `opOf()`, `aggregateOf()` (list form, or the caller's `options.aggregate` hook), constant folding via `konst()`
- `lib/functions.js` — `LIST` (every function: `name, category, args, min, max, fn, context, volatile, aggregate, shape, special`), `PARAMS` (per-argument help), `FUNCTIONS` (null-proto lookup), `lookup()`, `usage()`, `arityMessage()`, `registerFunction()`, `listFunctions()`, `CATEGORIES`
- `lib/operators.js` — 1.x word operators `OPERATORS`, `IGNORE_CASE` variants, `looseEq()`, `registerOperator()`
- `lib/evaluate.js` — 1.x `evaluate()`, `toPredicate()`, `validate()`, `resolveOperand()`, `getPath()` (own WeakMap cache)
- `lib/analyze.js` → `analyzeTree()` — fields, fieldsOutsideTotals, thisrow, params, functions, aggregates, levels
- `lib/text.js` → `toText()` — tree back to formula text (precedence-aware)
- `lib/dates.js` — `asDate()` (date-only strings = LOCAL midnight, bounded cache), `todayFor()` (now, recomputed ≤ once/min, or pinned `today`), fiscal year math
- `lib/nlp.js` — stub; `parse()` throws, `implemented: false`
- `bench/` — `bench.mjs`, `side-by-side.mjs`, `run.sh` (speed vs expr-eval / hand JS)

## Flow
`compile(text, ctx)` → cache lookup → `parse()` → `tokenize()` → tree → `compileTree()` → `c(node)` closures `(row, top) → value` → caller runs `f(row)` per row.
1.x: `evaluate(cond, row)` → `compiledFor()` → `compileTree()`.

## To change X, edit Y
- New function → one entry in `LIST` (`lib/functions.js`) + its argument help in `PARAMS`; it shows up in pickers via `listFunctions()`
- New total (aggregate) → `LIST` entry with `aggregate: true, shape` AND its loop in `lib/compile.js → aggregateOf()`; `analyzeTree()` reads `shape`
- New syntax / operator → `lib/parse.js` (tokenize + parse), `lib/compile.js → c()`/`opOf()`, `lib/text.js → toText()` (round-trip), `lib/analyze.js` (walk keys)
- New run-context key or limit → `DEFAULTS` in `lib/compile.js` (README → Run context / Limits)
- 1.x word operator → `lib/operators.js → OPERATORS` (+ `IGNORE_CASE` if text)
- Date / fiscal behaviour → `lib/dates.js`
- Error wording for arity → `arityMessage()` / `usage()`

## Rules and traps
- Every function is total: bad input returns `null`, never throws. BI's saved reports depend on exact behaviour moved from its old `formulaFunctions.js` — do not "fix" semantics silently.
- Operator semantics mirror expr-eval (`+` numeric, `||` text join) except forgiving `=` (`18 = "18"`) and null `< >` → false.
- `volatile` functions (dates) must never be constant-folded.
- Paths through `BLOCKED` names are refused in text and in stored trees; function lookup is null-prototype — keep both.
- Compile cache key includes the run context; a context holding a function is not cached.
- `registerFunction()` is process-global and cannot override `special`/`aggregate` built-ins. It clears `index.js` caches but not `lib/evaluate.js`'s `compiled` WeakMap.
- Totals: max 2 levels (`maxLevels`), `maxListItems`, `maxDistinct`, `maxSteps` — clear errors, not OOM.
- A list item is `rows[0]` or `rows.0` (the tokenizer reads `.0` as a number; `pathSegments()` takes it as an index right after a path). `toText()` writes `[0]`. `{…}` values in schema-handler read both too — keep the two in step.
- No Node-only APIs (browser bundle).

## Test
- `npm test` (`node --test`, picks up `test/*.test.js`) — no env. `language.test.js` (parse/compile/toText), `functions.test.js`, `aggregates.test.js` (totals, `$thisrow`, limits), `evaluate.test.js` (1.x API), `ignoreCase.test.js`, `params.test.js`, `usage.test.js`.
- Speed: `bench/run.sh [rows]` — the expr-eval cases need BI's report-engine checked out beside this repo or `BI_REPORT_ENGINE=/path`; otherwise they are skipped.
