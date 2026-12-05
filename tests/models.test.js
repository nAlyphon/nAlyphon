import assert from "node:assert/strict";
import test from "node:test";
import {blackScholes, makerRun, monteCarlo, OrderBook, sampleBook} from "../docs/models.js";

test("the European reference price satisfies put-call parity", () => {
  const params = {strike:100, vol:0.25, years:1};
  const call = blackScholes({...params, kind:"call"});
  const put = blackScholes({...params, kind:"put"});
  assert.ok(Math.abs((call - put) - (100 - 100 * Math.exp(-0.02))) < 1e-10);
  assert.ok(Math.abs(call - 10.87055849) < 0.00002);
});

test("a repeatable antithetic estimate approaches the reference", () => {
  const options = {count:10000, seed:41, antithetic:true};
  const report = monteCarlo(options);
  assert.deepEqual(report, monteCarlo(options));
  assert.equal(report.lines.length, 24);
  assert.ok(report.lines.every(path => path[0] === 100 && path.length === 49));
  assert.ok(Math.abs(report.mean - report.reference) < 0.6);
  assert.ok(report.lower < report.mean && report.mean < report.upper);
  assert.throws(() => monteCarlo({count:101}), RangeError);
});

test("orders trade at maker prices in price-time order", () => {
  const book = sampleBook();
  const fill = book.submit({side:"buy", price:101, size:5});
  assert.equal(fill.filled, 5);
  assert.deepEqual(book.trades.map(trade => [trade.maker, trade.price, trade.quantity]),
    [[2, 101, 2], [1, 101, 3]]);
  assert.deepEqual(book.asks[0], {id:2, price:101, size:2});
});

test("market residuals cancel, limit residuals rest, and active orders can be canceled", () => {
  const book = new OrderBook();
  assert.deepEqual(book.submit({side:"buy", type:"market", size:6}), {
    id:1, filled:0, resting:0, canceled:6,
  });
  book.submit({side:"sell", price:100, size:2});
  assert.deepEqual(book.submit({side:"buy", price:101, size:6}), {
    id:3, filled:2, resting:4, canceled:0,
  });
  assert.equal(book.cancel(3), true);
  assert.equal(book.cancel(3), false);
  assert.throws(() => book.submit({side:"buy", price:99.5, size:1}), RangeError);
});

test("liquidity policies share their price path and obey inventory limits", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const config = {seed, cap:2, vol:0.75};
    const fixed = makerRun({...config, policy:"fixed"});
    const skew = makerRun({...config, policy:"skew"});
    assert.deepEqual(fixed.history.map(row => row.mid), skew.history.map(row => row.mid));
    for (const result of [fixed, skew]) {
      assert.equal(result.history.length, 151);
      assert.ok(result.history.every(row => Math.abs(row.inventory) <= 2 && Number.isFinite(row.equity)));
      assert.ok(result.fills > 0);
    }
    assert.deepEqual(skew, makerRun({...config, policy:"skew"}));
  }
});
