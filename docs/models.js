function randomSource(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return (((bits ^ (bits >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
}

function normal(random) {
  return Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
}

function normalCdf(x) {
  const y = Math.abs(x);
  const t = 1 / (1 + 0.2316419 * y);
  const tail = Math.exp(-y * y / 2) / Math.sqrt(2 * Math.PI) *
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x < 0 ? tail : 1 - tail;
}

function checkOption(kind, strike, vol, years) {
  if (!["call", "put"].includes(kind) || !(strike > 0) || !(vol > 0 && vol <= 1) ||
      !(years > 0 && years <= 5)) {
    throw new RangeError("Choose a valid option type, strike, volatility and maturity.");
  }
}

export function blackScholes({kind, strike, vol, years}) {
  checkOption(kind, strike, vol, years);
  const width = vol * Math.sqrt(years);
  const d1 = (Math.log(100 / strike) + (0.02 + vol * vol / 2) * years) / width;
  const d2 = d1 - width;
  const discountedStrike = strike * Math.exp(-0.02 * years);
  return kind === "call" ? 100 * normalCdf(d1) - discountedStrike * normalCdf(d2)
    : discountedStrike * normalCdf(-d2) - 100 * normalCdf(-d1);
}

export function monteCarlo({kind = "call", strike = 100, vol = 0.25, years = 1,
  count = 2000, antithetic = true, seed = 41} = {}) {
  checkOption(kind, strike, vol, years);
  const groupSize = antithetic ? 2 : 1;
  if (!Number.isInteger(count) || count < 10 || count > 10000 || count % groupSize !== 0 ||
      !Number.isSafeInteger(seed)) {
    throw new RangeError("Use 10–10,000 paths and an even count for antithetic sampling.");
  }
  const rng = randomSource(seed);
  const dt = years / 48;
  const scale = vol * Math.sqrt(dt);
  const drift = (0.02 - vol * vol / 2) * dt;
  const discount = Math.exp(-0.02 * years);
  const payoff = x => Math.max(0, kind === "call" ? x - strike : strike - x);
  const lines = [];
  let mean = 0;
  let m2 = 0;
  for (let group = 1; group <= count / groupSize; group++) {
    let a = 100;
    let b = 100;
    const show = lines.length < 24;
    const path = show ? [a] : null;
    for (let step = 0; step < 48; step++) {
      const innovation = scale * normal(rng);
      a *= Math.exp(drift + innovation);
      if (antithetic) b *= Math.exp(drift - innovation);
      if (path) path.push(a);
    }
    if (path) lines.push(path);
    const estimate = discount * (antithetic ? (payoff(a) + payoff(b)) / 2 : payoff(a));
    const error = estimate - mean;
    mean += error / group;
    m2 += error * (estimate - mean);
  }
  const groups = count / groupSize;
  const error = Math.sqrt(m2 / (groups - 1) / groups);
  return {lines, mean, lower: Math.max(0, mean - 1.96 * error), upper: mean + 1.96 * error,
    reference: blackScholes({kind, strike, vol, years})};
}

export class OrderBook {
  constructor() {
    this.bids = [];
    this.asks = [];
    this.trades = [];
    this.nextId = 1;
  }

  submit({side, type = "limit", price, size}) {
    if (!["buy", "sell"].includes(side) || !["limit", "market"].includes(type) ||
        !Number.isSafeInteger(size) || size < 1 || size > 100 ||
        (type === "limit" && (!Number.isSafeInteger(price) || price < 1 || price > 10000))) {
      throw new RangeError("Enter a whole quantity from 1 to 100 and a valid integer price.");
    }
    const id = this.nextId++;
    const opposing = side === "buy" ? this.asks : this.bids;
    const own = side === "buy" ? this.bids : this.asks;
    const trades = [];
    let remaining = size;
    while (remaining > 0 && opposing.length > 0) {
      const maker = opposing[0];
      if (type === "limit" && (side === "buy" ? maker.price > price : maker.price < price)) break;
      const quantity = Math.min(remaining, maker.size);
      trades.push({maker: maker.id, taker: id, quantity, price: maker.price, side});
      remaining -= quantity;
      maker.size -= quantity;
      if (maker.size === 0) opposing.shift();
    }
    if (remaining > 0 && type === "limit") {
      own.push({id, price, size: remaining});
      own.sort((a, b) => (side === "buy" ? b.price - a.price : a.price - b.price) || a.id - b.id);
    }
    this.trades = [...trades.reverse(), ...this.trades].slice(0, 12);
    return {id, filled: size - remaining, resting: type === "limit" ? remaining : 0,
      canceled: type === "market" ? remaining : 0};
  }

  cancel(id) {
    for (const side of [this.bids, this.asks]) {
      const position = side.findIndex(order => order.id === id);
      if (position === -1) continue;
      side.splice(position, 1);
      return true;
    }
    return false;
  }
}

export function sampleBook() {
  const book = new OrderBook();
  for (const [side, price, size] of [
    ["sell", 101, 3], ["sell", 101, 4], ["sell", 103, 6], ["buy", 99, 5], ["buy", 98, 8],
  ]) {
    book.submit({side, price, size});
  }
  return book;
}

export function makerRun({vol = 0.5, gamma = 0.14, cap = 4, seed = 73, policy = "skew"} = {}) {
  if (!(vol >= 0.1 && vol <= 1.5) || !(gamma >= 0 && gamma <= 1) ||
      !Number.isInteger(cap) || cap < 1 || cap > 12 || !Number.isSafeInteger(seed) ||
      !["fixed", "skew"].includes(policy)) {
    throw new RangeError("Choose an inventory limit and model parameters in range.");
  }
  const rng = randomSource(seed);
  const dt = 0.1;
  let mid = 100;
  let inventory = 0;
  let cash = 0;
  let fills = 0;
  let peak = 0;
  let drawdown = 0;
  let maxInventory = 0;
  const history = [{time: 0, mid, inventory, equity: 0}];
  for (let step = 0; step < 150; step++) {
    const remaining = (150 - step) * dt;
    const offset = policy === "skew" ? inventory * gamma * vol ** 2 * remaining : 0;
    const half = policy === "skew" ? 0.6 + gamma * vol ** 2 * remaining / 2 : 0.6;
    const bid = Math.min(mid - 0.05, mid - offset - half);
    const ask = Math.max(mid + 0.05, mid - offset + half);
    const bidRoll = rng();
    const askRoll = rng();
    const innovation = normal(rng);
    const bidProbability = -Math.expm1(-6 * Math.exp(-1.5 * (mid - bid)) * dt);
    const askProbability = -Math.expm1(-6 * Math.exp(-1.5 * (ask - mid)) * dt);
    if (inventory < cap && bidRoll < bidProbability) {
      inventory++;
      cash -= bid + 0.01;
      fills++;
    }
    if (inventory > -cap && askRoll < askProbability) {
      inventory--;
      cash += ask - 0.01;
      fills++;
    }
    mid += vol * Math.sqrt(dt) * innovation;
    const equity = cash + inventory * mid;
    peak = Math.max(peak, equity);
    drawdown = Math.max(drawdown, peak - equity);
    maxInventory = Math.max(maxInventory, Math.abs(inventory));
    history.push({time: (step + 1) * dt, mid, inventory, equity});
  }
  return {history, fills, drawdown, maxInventory, terminal: history.at(-1).equity};
}
