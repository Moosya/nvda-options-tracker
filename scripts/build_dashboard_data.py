#!/usr/bin/env python3
"""Build dashboard-data.json + dashboard-history-13.csv for the 13-contract NVDA paper tracker.

Source: history-raw-13/yahoo_<SYM>.json = Yahoo Finance chart v8 daily bars fetched fresh.
Option 'close' = Yahoo daily close (last trade of the day), NOT a bid/ask mid.
No synthetic or interpolated values: a missing Yahoo close stays missing (null).
"""
import csv, datetime as dt, json, os, importlib.util
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(HERE, "scripts", "history-raw-13")
ET = ZoneInfo("America/New_York")
START, END = dt.date(2026, 11, 3), dt.date(2026, 12, 10)
NOV20, DEC9 = dt.date(2026, 11, 20), dt.date(2026, 12, 9)

spec = importlib.util.spec_from_file_location("u", os.path.join(HERE, "scripts", "update.py"))
u = importlib.util.module_from_spec(spec); spec.loader.exec_module(u)
cfg = json.load(open(os.path.join(HERE, "data", "contracts-13.json")))
R = cfg["iv_assumptions"]["risk_free_rate"]; Q = cfg["iv_assumptions"]["dividend_yield"]

OURS = ["NVDA270115C00150000", "NVDA270319C00150000", "NVDA270617C00150000",
        "NVDA280121C00150000", "NVDA290119C00150000"]
ALEK = ["NVDA261224C00145000", "NVDA261224C00160000", "NVDA270219C00150000", "NVDA270219C00160000",
        "NVDA280121C00150000", "NVDA280121C00155000", "NVDA280121C00160000",
        "NVDA281215C00150000", "NVDA281215C00160000"]
ALL = OURS + [s for s in ALEK if s not in OURS]


def meta_of(occ):
    e = dt.date(2000 + int(occ[4:6]), int(occ[6:8]), int(occ[8:10]))
    k = int(occ[-8:]) / 1000
    return e, k


def label(occ):
    e, k = meta_of(occ)
    return f"{e:%b} {e.day}, {e.year} ${k:g} call"


def load(sym):
    d = json.load(open(os.path.join(RAW, f"yahoo_{sym}.json")))["chart"]["result"][0]
    q = d["indicators"]["quote"][0]
    out = {}
    for i, t in enumerate(d["timestamp"]):
        day = dt.datetime.fromtimestamp(t, ET).date()
        if q["close"][i] is None or not (START <= day <= END):
            continue  # null = Yahoo placeholder / no bar; never filled
        out[day] = {k: q[k][i] for k in ("open", "high", "low", "close", "volume")}
    m = d["meta"]
    ft = dt.datetime.fromtimestamp(m["firstTradeDate"], ET).date() if m.get("firstTradeDate") else None
    return out, ft


nv, _ = load("NVDA"); sp, _ = load("GSPC")
days = sorted(nv)
assert sorted(sp) == days, "NVDA / S&P date mismatch"

data, first_trade = {}, {}
for s in ALL:
    data[s], first_trade[s] = load(s)


def r4(x):
    return None if x is None else round(float(x), 4)


def pct(a, b):
    return None if a is None or not b else round((a / b - 1) * 100, 2)


def under_series(sym, d_):
    return [{"date": str(d), "close": r4(d_[d]["close"]), "volume": d_[d]["volume"],
             "pct_from_nov3": pct(d_[d]["close"], d_[START]["close"]),
             "pct_from_nov20": pct(d_[d]["close"], d_[NOV20]["close"]),
             "pct_from_dec9": pct(d_[d]["close"], d_[DEC9]["close"])} for d in days]


# Nasdaq mids recorded by the daily tracker for our 5 (Dec 9-10), for reference only
mids = {}
daily_csv_path = os.path.join(HERE, "scripts", "daily.csv")
if os.path.exists(daily_csv_path):
    for row in csv.DictReader(open(daily_csv_path)):
        if row["kind"] == "call" and row["mid"]:
            mids[(row["date"], row["instrument"])] = float(row["mid"])

contracts_out, coverage = [], {}
iv_missing_reasons = {}
for s in ALL:
    e, k = meta_of(s)
    series = []
    c = lambda d: data[s][d]["close"] if d in data[s] else None
    for d in days:
        x = data[s].get(d)
        T = u.years_to_expiry(d, e)
        if x is None:
            series.append({"date": str(d), "close": None, "missing": True,
                           "missing_reason": ("no Yahoo data before first trade date " + str(first_trade[s]))
                           if first_trade[s] and d < first_trade[s] else "Yahoo returned no close for this session",
                           "days_to_expiry": (e - d).days})
            continue
        iv = u.implied_vol(x["close"], nv[d]["close"], k, T, R, Q)
        intrinsic = max(nv[d]["close"] - k, 0.0)
        row = {"date": str(d), "close": r4(x["close"]),
               "pct_from_nov3": pct(x["close"], c(START)),
               "pct_from_nov20": pct(x["close"], c(NOV20)),
               "pct_from_dec9": pct(x["close"], c(DEC9)),
               "iv_computed": None if iv is None else round(iv * 100, 2),
               "days_to_expiry": (e - d).days,
               "volume": x["volume"],
               "zero_volume_flag": not x["volume"],
               "nvda_close": r4(nv[d]["close"]),
               "intrinsic_value": r4(intrinsic),
               "moneyness": "ITM" if nv[d]["close"] > k else ("ATM" if nv[d]["close"] == k else "OTM")}
        if iv is None:
            row["iv_note"] = "IV not computed (price at/below model intrinsic or no solution)"
        if (str(d), s) in mids:
            row["nasdaq_mid_snapshot"] = mids[(str(d), s)]
        series.append(row)
    have = [r for r in series if not r.get("missing")]
    missing = [r["date"] for r in series if r.get("missing")]
    zero_vol = [r["date"] for r in have if r["zero_volume_flag"]]
    no_iv = [r["date"] for r in have if r["iv_computed"] is None]
    coverage[s] = {"days_with_close": len(have), "trading_days_in_window": len(days),
                   "missing_dates": missing, "zero_volume_dates": zero_vol,
                   "iv_not_computed_dates": no_iv, "first_trade_date_yahoo": str(first_trade[s])}
    contracts_out.append({
        "occ_symbol": s, "label": label(s), "expiry": str(e), "strike": k, "type": "call",
        "in_our_5": s in OURS, "in_alek_9": s in ALEK,
        "shared": s in OURS and s in ALEK,
        "coverage": coverage[s], "series": series})


def basket(members, name):
    out = []
    for d in days:
        closes = {s: (data[s][d]["close"] if d in data[s] else None) for s in members}
        miss = [s for s, v in closes.items() if v is None]
        prem = None if miss else sum(closes.values())
        out.append({"date": str(d), "premium_sum": r4(prem),
                    "value_1_each_usd": None if prem is None else round(prem * 100, 2),
                    "complete": not miss, "missing_contracts": miss,
                    "contracts_with_zero_volume": [s for s in members if d in data[s] and not data[s][d]["volume"]]})
    def val(day):
        return next(r["value_1_each_usd"] for r in out if r["date"] == str(day))
    anchors = {}
    for nm, day in (("nov3", START), ("nov20", NOV20), ("dec9", DEC9), ("dec10", END)):
        anchors[nm] = val(day)
    for r in out:
        r["pct_from_nov3"] = pct(r["value_1_each_usd"], anchors["nov3"])
        r["pct_from_nov20"] = pct(r["value_1_each_usd"], anchors["nov20"])
        r["pct_from_dec9"] = pct(r["value_1_each_usd"], anchors["dec9"])
    complete_days = [r for r in out if r["complete"]]
    first_complete = complete_days[0]["date"] if complete_days else None
    summary = {"anchors_usd": anchors, "first_complete_date": first_complete,
               "first_complete_value_usd": next((r["value_1_each_usd"] for r in out if r["date"] == first_complete), None)}
    for nm in ("nov3", "nov20", "dec9"):
        a = anchors[nm]
        summary[f"dec10_vs_{nm}"] = None if a is None or anchors["dec10"] is None else {
            "change_usd": round(anchors["dec10"] - a, 2), "change_pct": pct(anchors["dec10"], a)}
    if anchors["nov3"] is None and first_complete:
        fc = summary["first_complete_value_usd"]
        summary["dec10_vs_first_complete"] = {"from": first_complete, "change_usd": round(anchors["dec10"] - fc, 2),
                                              "change_pct": pct(anchors["dec10"], fc)}
    peak = max(complete_days, key=lambda r: r["value_1_each_usd"]) if complete_days else None
    low = min(complete_days, key=lambda r: r["value_1_each_usd"]) if complete_days else None
    summary["peak_complete_day"] = peak and {"date": peak["date"], "value_usd": peak["value_1_each_usd"]}
    return {"name": name, "contracts": members, "count": len(members),
            "definition": "1 of each listed contract; value = sum of closes x 100 shares",
            "summary": summary, "daily": out}


events = [
    {"date": "2026-11-05", "label": "Nov 5 drop", "detail": "NVDA fell 9.26% to 181.60."},
    {"date": "2026-11-12", "label": "Nov 12 Huang resignation", "detail": "NVDA fell 4.34% to 166.19."},
    {"date": "2026-11-20", "label": "Nov 20 crisis low / Alek's pick", "detail": "NVDA fell 14.01% to 125.53, the lowest close in this window. Alek picked his 9 calls around this date."},
    {"date": "2026-11-23", "label": "Nov 23 reinstatement rebound", "detail": "NVDA rose 31.48% to 165.05."},
    {"date": "2026-12-09", "label": "Dec 9 baseline", "detail": "Our 5 $150 calls baselined at the Dec 9 close (NVDA 132.82)."},
    {"date": "2026-12-10", "label": "Dec 10 close", "detail": "Latest session in this dataset (NVDA 125.57, -5.46%)."},
]
for ev in events:
    d = dt.date.fromisoformat(ev["date"])
    ev["nvda_close"] = r4(nv[d]["close"]); ev["sp500_close"] = r4(sp[d]["close"])

gen = dt.datetime.now(ET)
out = {
    "metadata": {
        "title": "NVDA call options paper tracker: 13 unique contracts, Nov 3 - Dec 10, 2026",
        "generated_at_et": gen.strftime("%Y-%m-%d %H:%M ET"),
        "window": {"start": str(START), "end": str(END), "trading_days": len(days), "dates": [str(d) for d in days]},
        "sources": {
            "underlying_and_benchmark": "Yahoo Finance chart API v8 daily bars (NVDA, ^GSPC)",
            "options": "Yahoo Finance chart API v8 daily bars per OCC symbol; option close = last trade of the day",
            "raw_files": "history-raw-13/yahoo_<SYMBOL>.json (fetched " + gen.strftime("%Y-%m-%d %H:%M ET") + ")",
            "nasdaq_mid_reference": "daily.csv Nasdaq bid/ask mids for our 5 contracts on Dec 9-10 (reference only)",
        },
        "price_basis_notes": [
            "Historical option prices are Yahoo daily closes (last trade). They can differ from the bid/ask mid, especially on low-volume days; a close on a zero-volume day may be a stale last trade.",
            "The daily tracker (daily.csv) uses Nasdaq bid/ask mids for our 5 contracts from Dec 9 onward. Where both exist, nasdaq_mid_snapshot is carried alongside the Yahoo close.",
            "pct_from_* is null when the contract has no close on the anchor date. Missing closes are left null; nothing is interpolated.",
            "The $150 strike was chosen from the Dec 9 NVDA close (132.82). Earlier in the window NVDA traded much higher (206.69 on Nov 3), so the $150 calls were in the money until about Nov 19.",
        ],
        "iv": {"method": "Black-Scholes implied volatility computed from the Yahoo daily close (European approximation, no early-exercise adjustment); computed only where price > model intrinsic",
               "risk_free_rate": R, "dividend_yield": Q, "units": "percent",
               "note": "Our own calculation; not a published IV."},
        "days_to_expiry": "calendar days from session date to expiration date",
        "disclaimer": "Paper tracking for learning only. No real positions or money. Not investment advice.",
    },
    "baskets": {
        "our_5": {"label": "Our 5 ($150 calls)", "contracts": OURS},
        "alek_9": {"label": "Alek's 9 calls", "contracts": ALEK},
        "all_13": {"label": "All 13 unique", "contracts": ALL},
    },
    "underlying": {"symbol": "NVDA", "series": under_series("NVDA", nv)},
    "benchmark": {"symbol": "^GSPC", "name": "S&P 500", "series": under_series("^GSPC", sp)},
    "contracts": contracts_out,
    "basket_totals": {
        "our_5": basket(OURS, "Our 5 ($150 calls)"),
        "alek_9": basket(ALEK, "Alek's 9 calls"),
        "all_13": basket(ALL, "All 13 unique"),
    },
    "events": events,
    "coverage": coverage,
}
with open(os.path.join(HERE, "data", "dashboard-data.json"), "w") as f:
    json.dump(out, f, indent=1)

# tidy long CSV
fields = ["date", "instrument", "kind", "label", "close", "volume", "zero_volume_flag", "iv_computed",
          "days_to_expiry", "pct_from_nov3", "pct_from_nov20", "pct_from_dec9", "nasdaq_mid_snapshot",
          "missing", "price_basis", "source"]
with open(os.path.join(HERE, "data", "dashboard-history-13.csv"), "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=fields); w.writeheader()
    for key, kind in (("underlying", "stock"), ("benchmark", "index")):
        for r in out[key]["series"]:
            w.writerow({"date": r["date"], "instrument": out[key]["symbol"], "kind": kind, "label": out[key]["symbol"],
                        "close": r["close"], "volume": r["volume"], "pct_from_nov3": r["pct_from_nov3"],
                        "pct_from_nov20": r["pct_from_nov20"], "pct_from_dec9": r["pct_from_dec9"],
                        "price_basis": "daily close", "source": "Yahoo Finance chart v8"})
    for c in contracts_out:
        for r in c["series"]:
            w.writerow({"date": r["date"], "instrument": c["occ_symbol"], "kind": "call", "label": c["label"],
                        "close": "" if r.get("close") is None else r["close"],
                        "volume": "" if r.get("missing") else r["volume"],
                        "zero_volume_flag": "zero volume" if r.get("zero_volume_flag") else "",
                        "iv_computed": "" if r.get("iv_computed") is None else r["iv_computed"],
                        "days_to_expiry": r["days_to_expiry"],
                        "pct_from_nov3": "" if r.get("pct_from_nov3") is None else r["pct_from_nov3"],
                        "pct_from_nov20": "" if r.get("pct_from_nov20") is None else r["pct_from_nov20"],
                        "pct_from_dec9": "" if r.get("pct_from_dec9") is None else r["pct_from_dec9"],
                        "nasdaq_mid_snapshot": r.get("nasdaq_mid_snapshot", ""),
                        "missing": "MISSING" if r.get("missing") else "",
                        "price_basis": "MISSING" if r.get("missing") else "daily close (last trade)",
                        "source": "Yahoo Finance chart v8"})
print("wrote dashboard-data.json and dashboard-history-13.csv")
