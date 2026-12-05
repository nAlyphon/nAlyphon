![nAlyphon, with an illustration of simulated paths](assets/profile-banner.png)

# Hi, I'm nAlyphon

I build numerical tools for quantitative finance in **Python** and **C++20**. I'm interested in how financial models behave in simulation and how matching engines behave under load.

## Featured project

**[Quant Monte Carlo Simulation](https://github.com/nAlyphon/Quant-Monte-Carlo-Simulation)**

A Python desktop app for pricing European, Asian, lookback, and barrier options under Black–Scholes dynamics. It visualizes simulated paths, supports antithetic sampling, and runs on NumPy or optionally on a GPU with CuPy.

## Try the Quant Lab

[![Quant Lab tests](https://github.com/nAlyphon/nAlyphon/actions/workflows/quant-lab.yml/badge.svg)](https://github.com/nAlyphon/nAlyphon/actions/workflows/quant-lab.yml)

[![Animation of simulated Monte Carlo price paths over one year](assets/monte-carlo-preview.gif)](https://nalyphon.github.io/nAlyphon/#monte-carlo)

- **[Price an option](https://nalyphon.github.io/nAlyphon/#monte-carlo)** · Change volatility, strike and sampling. Compare the estimate with Black–Scholes.
- **[Match an order](https://nalyphon.github.io/nAlyphon/#order-book)** · Place or cancel orders and watch fills follow price–time priority.
- **[Manage inventory](https://nalyphon.github.io/nAlyphon/#market-making)** · Compare fixed and inventory-aware quotes on the same simulated path.

<details>
<summary>How the demonstrations work</summary>

The option demo uses seeded price paths and optional antithetic pairs. The order book uses integer ticks and trades at the resting order's price. The market-making demo uses synthetic prices and fills to show how quote skew and inventory limits affect exposure.

Run the numerical tests with `npm test`. Regenerate the profile preview with `python tools/render-preview.py` (requires Pillow).

</details>

## Current interests

- **Quantitative modeling** · Stochastic simulation, option pricing, and variance reduction.
- **Market microstructure** · Order books, price–time priority, and market-making models.
- **Research engineering** · Reproducible experiments, numerical tests, and latency benchmarks.

[Browse my public repositories →](https://github.com/nAlyphon?tab=repositories)
