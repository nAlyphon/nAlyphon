import {makerRun, monteCarlo, sampleBook} from "./models.js";

const byId = id => document.getElementById(id);
const value = id => Number(byId(id).value);
const text = (id, value) => { byId(id).textContent = value; };
const fmt = n => n.toFixed(2);
const charts = new Map();

function draw(canvas, series, xLimit, xUnit) {
  const {width, height} = canvas.getBoundingClientRect();
  if (width < 80 || height < 80) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const c = canvas.getContext("2d");
  c.scale(ratio, ratio);
  const padding = {left:52, right:14, top:15, bottom:29};
  const xStart = padding.left;
  const xEnd = width - padding.right;
  const yStart = padding.top;
  const yEnd = height - padding.bottom;
  const points = series.flatMap(({data}) => data);
  const min = Math.min(...points);
  const max = Math.max(...points);
  const margin = Math.max(0.25, (max - min) * .06);
  const low = min - margin;
  const high = max + margin;
  const y = number => yEnd - (number - low) / (high - low) * (yEnd - yStart);
  c.font = "11px system-ui, sans-serif";
  c.textAlign = "right";
  for (let row = 0; row <= 4; row++) {
    const level = yStart + row * (yEnd - yStart) / 4;
    c.beginPath();
    c.strokeStyle = "#2a4052";
    c.moveTo(xStart, level);
    c.lineTo(xEnd, level);
    c.stroke();
    c.fillStyle = "#a1bbca";
    c.fillText(fmt(high - row * (high - low) / 4), xStart - 6, level + 4);
  }
  c.textAlign = "left";
  c.fillText("0", xStart, height - 8);
  c.textAlign = "right";
  c.fillText(xLimit + " " + xUnit, xEnd, height - 8);
  for (const {data, color, weight} of series) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = weight;
    data.forEach((point, index) => {
      const x = xStart + index / (data.length - 1) * (xEnd - xStart);
      if (index === 0) c.moveTo(x, y(point));
      else c.lineTo(x, y(point));
    });
    c.stroke();
  }
}

function chart(id, series, xLimit, unit) {
  charts.set(id, [series, xLimit, unit]);
  draw(byId(id), series, xLimit, unit);
}

const resize = new ResizeObserver(entries => {
  for (const {target} of entries) {
    const options = charts.get(target.id);
    if (options) draw(target, ...options);
  }
});
["mc-chart", "mm-chart"].forEach(id => resize.observe(byId(id)));

let mcSeed = 41;
function runPricing() {
  const vol = value("mc-vol");
  const strike = value("mc-strike");
  text("mc-vol-value", vol + "%");
  text("mc-strike-value", strike);
  const result = monteCarlo({kind: byId("mc-kind").value, vol: vol / 100, strike,
    count: value("mc-count"), antithetic: byId("mc-antithetic").checked, seed: mcSeed});
  text("mc-estimate", fmt(result.mean));
  text("mc-reference", fmt(result.reference));
  text("mc-interval", fmt(result.lower) + "–" + fmt(result.upper));
  chart("mc-chart", result.lines.map((data, i) => ({
    data, color: i % 4 === 0 ? "#68dcc2b0" : "#83cbf27a", weight: i % 4 === 0 ? 1.3 : 1,
  })), 1, "year");
}

let mmSeed = 73;
function runMarketMaking() {
  const vol = value("mm-vol") / 100;
  const gamma = value("mm-gamma") / 100;
  const cap = value("mm-cap");
  text("mm-vol-value", fmt(vol));
  text("mm-gamma-value", fmt(gamma));
  text("mm-cap-value", cap);
  const fixed = makerRun({vol, gamma, cap, seed: mmSeed, policy: "fixed"});
  const skew = makerRun({vol, gamma, cap, seed: mmSeed, policy: "skew"});
  text("mm-fixed", fmt(fixed.terminal));
  text("mm-skew", fmt(skew.terminal));
  text("mm-exposure", fixed.maxInventory + " / " + skew.maxInventory);
  const key = byId("mm-display").value;
  chart("mm-chart", [
    {data:fixed.history.map(row => row[key]), color:"#83cbf2", weight:1.75},
    {data:skew.history.map(row => row[key]), color:"#68dcc2", weight:1.75},
  ], 15, "s");
}

function activeForm(id, render, newSeed) {
  const form = byId(id);
  let pending = null;
  form.addEventListener("input", () => {
    if (pending !== null) cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => { pending = null; render(); });
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (pending !== null) {
      cancelAnimationFrame(pending);
      pending = null;
    }
    newSeed();
    render();
  });
  render();
}

activeForm("mc-form", runPricing, () => { mcSeed++; });
activeForm("mm-form", runMarketMaking, () => { mmSeed++; });

let book = sampleBook();
function cell(row, value) {
  const target = row.insertCell();
  target.textContent = value;
  return target;
}

function emptyTable(table, columns, message) {
  const slot = cell(table.insertRow(), message);
  slot.colSpan = columns;
}

function updateBook() {
  for (const [id, side] of [["book-bids", book.bids], ["book-asks", book.asks]]) {
    const table = byId(id);
    table.replaceChildren();
    if (side.length === 0) emptyTable(table, 4, "No resting orders");
    for (const order of side) {
      const row = table.insertRow();
      cell(row, "#" + order.id);
      cell(row, order.price);
      cell(row, order.size);
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "secondary";
      cancel.textContent = "Cancel";
      cancel.setAttribute("aria-label", "Cancel order " + order.id);
      cancel.addEventListener("click", () => {
        if (book.cancel(order.id)) {
          text("book-status", "Canceled order #" + order.id + ".");
          updateBook();
          byId("book-side").focus({preventScroll:true});
        }
      });
      cell(row, "").append(cancel);
    }
  }
  const tape = byId("book-tape");
  tape.replaceChildren();
  if (book.trades.length === 0) emptyTable(tape, 5, "No executions yet");
  for (const trade of book.trades) {
    const row = tape.insertRow();
    [trade.side, "#" + trade.maker, "#" + trade.taker, trade.price, trade.quantity]
      .forEach(item => cell(row, item));
  }
}

byId("book-type").addEventListener("change", () => {
  byId("book-price").disabled = byId("book-type").value === "market";
});
byId("book-form").addEventListener("submit", event => {
  event.preventDefault();
  try {
    const result = book.submit({side: byId("book-side").value, type: byId("book-type").value,
      price: value("book-price"), size: value("book-size")});
    text("book-status", "Order #" + result.id + " · Filled " + result.filled +
      " · Resting " + result.resting + " · Canceled " + result.canceled);
    updateBook();
  } catch (error) {
    text("book-status", error.message);
  }
});
byId("book-reset").addEventListener("click", () => {
  book = sampleBook();
  updateBook();
  text("book-status", "Restored the sample book.");
});
updateBook();
