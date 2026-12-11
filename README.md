# NVDA Call Options Paper Tracker

A clean, responsive GitHub Pages dashboard for paper-tracking 13 unique NVDA call option contracts alongside NVDA stock and the S&P 500.

**Live Dashboard:** [View Dashboard](https://moosya.github.io/nvda-options-tracker/)

## Overview

This dashboard tracks the performance of 13 NVDA call option contracts across two baskets:
- **Our 5**: Five $150 strike calls with varying expirations
- **Alek's 9**: Nine calls with mixed strikes ($145-$160) and expirations

Historical data covers November 3 – December 10, 2026 (27 trading days), capturing key NVDA volatility events including:
- Nov 5: 9.26% drop to $181.60
- Nov 12: Huang resignation, 4.34% drop to $166.19
- Nov 20: Crisis low at $125.53 (-14.01%) — Alek's pick date
- Nov 23: Reinstatement rebound, 31.48% surge to $165.05
- Dec 9: Baseline date (NVDA $132.82)

## Features

### Interactive Charts
- **Multi-Contract Performance Chart**: Compare all 13 contracts with basket filtering and contract-level selection
  - Toggle between baskets: All 13, Our 5, Alek's 9
  - Multiple metrics: % Change from key dates, Option Close ($), Computed IV (%)
  - Overlay NVDA and S&P 500 for reference
  - Event markers for key crisis dates

- **Basket Comparison Chart**: Side-by-side view of Our 5 vs Alek's 9 basket values
  - Switch between $ value and % change views

### Contract Details Table
- Sortable columns with filtering by basket
- Real-time metrics: Latest Close, Day %, vs Nov 20 %, vs Nov 3 %, IV %, DTE, Volume
- Flags for zero-volume days and missing data
- Color-coded basket tags

### KPI Summary Cards
- Real-time NVDA and S&P 500 prices with daily % change
- Basket values (1 of each contract × 100 shares)
- Color-coded positive/negative indicators

## Data Sources

- **Stock & Index Data**: Yahoo Finance Chart API v8 daily closes (NVDA, ^GSPC)
- **Options Data**: Yahoo Finance Chart API v8 daily closes per OCC symbol
  - Option "close" = last trade of the day (not bid/ask mid)
  - Zero-volume days may show stale prices
- **Implied Volatility**: Black-Scholes computed (European approximation)
  - Risk-free rate: 4.243%
  - Dividend yield: 0.75%

## Repository Structure

```
├── index.html              # Main dashboard page
├── styles.css              # Responsive styling
├── app.js                  # Dashboard logic and Chart.js integration
├── data/
│   ├── dashboard-data.json     # Historical data (Nov 3 - Dec 10, 2026)
│   └── contracts-13.json       # Contract configuration
├── scripts/
│   ├── build_dashboard_data.py # Data refresh script
│   └── requirements.txt        # Python dependencies (stdlib only)
└── .github/workflows/
    ├── pages.yml               # GitHub Pages deployment
    └── update-data.yml         # Automated data updates
```

## Local Development

1. Clone the repository:
```bash
git clone https://github.com/Moosya/nvda-options-tracker.git
cd nvda-options-tracker
```

2. Serve locally (any method works):
```bash
# Python
python -m http.server 8000

# Node.js
npx http-server

# VS Code Live Server extension
# Right-click index.html > "Open with Live Server"
```

3. Open `http://localhost:8000` in your browser

## Data Updates

The dashboard data can be refreshed using the Python script:

```bash
cd scripts
python build_dashboard_data.py
```

**Note**: The script requires:
- Raw Yahoo Finance data files in `scripts/history-raw-13/`
- Helper module `scripts/update.py` with Black-Scholes IV calculation
- Optional: `scripts/daily.csv` for Nasdaq mid reference data

The GitHub Action workflow automatically runs the script on weekdays at 4:30 PM ET (21:30 UTC) and can be manually triggered via workflow_dispatch.

## GitHub Pages Deployment

The site automatically deploys to GitHub Pages on every push to `main`. To enable:

1. Go to repository **Settings > Pages**
2. Set **Source** to "GitHub Actions"
3. The `.github/workflows/pages.yml` workflow handles deployment

## Technology Stack

- **Frontend**: Vanilla HTML, CSS, JavaScript (ES6+)
- **Charting**: Chart.js 4.4.0 with date-fns adapter
- **Styling**: Custom responsive CSS with CSS Grid and Flexbox
- **Deployment**: GitHub Pages with GitHub Actions
- **Data Processing**: Python 3.11+ (stdlib only)

## Important Notes

- **Paper Trading Only**: This dashboard is for educational purposes and learning. No real positions or money involved. Not investment advice.
- **Data Accuracy**: Historical prices are Yahoo Finance daily closes (last trade). They may differ from bid/ask midpoints, especially on low-volume days.
- **Missing Data**: Dec 24, 2026 contracts were listed Nov 9–10, so earlier dates show null values. No interpolation is performed.
- **Strike Selection**: The $150 strike was chosen from Dec 9's NVDA close ($132.82). Earlier in the window, NVDA traded much higher ($206.69 on Nov 3), so these calls were deep in the money until around Nov 19.

## Contributing

This is a personal learning project. Feel free to fork and adapt for your own use.

## License

MIT License - See LICENSE file for details

---

**Disclaimer**: Paper tracking for learning only. No real positions or money. Not investment advice.
