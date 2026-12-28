# PropAgent Penang

An Android-friendly web app (PWA) that helps a first-time buyer in Penang judge a home's price from official past sales, plan an offer, set a budget and follow homes over time.

It is not a valuation, a loan approval, or legal or financial advice.

## What it does

- **Plan**: a first-home adviser. From the buyer's own details it gives a price limit, the government help that fits, a dated to-do list, a payment timeline and a down-payment comparison.
- **Prices**: search 2,000+ schemes and see what homes sold for since 2021.
- **Offer**: enter a listing's size and asking price. The app weighs past sales and your own budget together: whether to pursue it, an opening offer, a target and a walk-away price, the monthly and upfront cost, and messages to copy.
- **Saved**: log asking-price changes, tick off checks, and see new recorded sales in the same scheme.
- **Guide**: the buying steps and property terms in plain words.

## Privacy

Everything typed in stays in the browser's local storage on that device. There is no account, server, analytics or cookie, and the page's Content-Security-Policy blocks requests to any other site and all form posts. Details leave the device only if the user copies a backup and pastes it somewhere; money details are left out of a backup unless ticked. Links to other sites carry the scheme name only.

Never put a real person's figures in code, tests, examples or issues.

## Run it

    npm start         # http://localhost:8080
    npm test
    npm run backtest  # how close the estimates get to real sales

No build step and no dependencies. Needs Node 20+ for the tests and Python 3 for the local server.

## Data

`app/data/penang.json` is made from the [NAPIC Open Sales Data](https://napic.jpph.gov.my/en/open-sales-data) dashboard (Pulau Pinang, residential). NAPIC, part of JPPH, is the source and holds the copyright; it has not reviewed or endorsed this project. Road names are left out.

`npm run update-data` downloads the latest records. The workflow in `.github/workflows/site.yml` does this monthly.

Limits: the source does not hold every sale, sales can appear months late, identical rows may be merged, and some low prices may be family transfers. It has no asking prices; the app never scrapes listing sites (EdgeProp's terms, for example, forbid it), so the user types those in.

## How the estimate works

1. Find sales of the same type in the same scheme with a similar size, from the last 24 months. Widen the size and period if there are too few, then fall back to the same mukim (sub-district).
2. Adjust each price for size (power 0.8 for high-rise, 0.6 for landed).
3. The estimate is the middle price. The range is the middle half of the sales, and at least 12% either side.

Back-test on the 12 months to September 2026, using only earlier sales: 2,794 sales tested, 429 had too little data. Typical miss 12.6% for high-rise and 10.5% for landed; 80% of estimates were within 24% and 19%. About 55% of sales fell inside the range.

## How the plan works

- Cash, fixed deposits and shares (counted 10% lower) can pay by signing day. EPF Akaun Sejahtera can only pay after signing, up to the gap between price and loan plus 10% of the price.
- An emergency fund, 6 months of living costs, loans and the new instalment, is never spent. Without a living-cost figure, half of take-home pay is assumed.
- The instalment must fit the chosen share of pay (40%) and what living costs leave. The app picks the smallest down payment that fits, from 10% to 50%.
- The loan ends by age 70 and lasts 35 years at most.

## Government help (checked 28 December 2026)

Rules, end dates and sources are in `app/js/help.js`; update them with `CHECKED` after each Budget. Open points:

- Stamp duty relief to RM500,000 is law for SPAs to 31 December 2027 and covers resale homes. The 2027 to 2030 relief to RM750,000 was announced; LHDN expected to publish the order by 31 December 2026. Whether it covers resale homes was not confirmed.
- Penang Rumah MutiaraKu pay limits come from a news report and an unofficial guide, because the board's own rule page would not load.
- The tax saving uses the lower income tax rates proposed for 2027 and assumes RM16,000 of other reliefs.

## Costs and rates (checked 28 December 2026)

- Transfer stamp duty 1/2/3/4%, loan duty 0.5%.
- First-home relief for 2027 to 2030 [as announced in Budget 2027](https://www.thestar.com.my/news/nation/2026/10/09/budget-2027-stamp-duty-exemption-for-first-time-homebuyers): full to RM500,000, half on the part up to RM750,000. The transfer duty matches [LHDN's example](https://www.malaymail.com/news/malaysia/2026/12/03/lhdn-first-home-stamp-duty-exemption-for-properties-up-to-rm750000-to-take-effect-jan-1/245747); the loan split below a 100% loan is our reading.
- Lawyer's fees at the [Solicitors' Remuneration Order 2023](https://conventuslaw.com/report/malaysia-the-solicitors-remuneration-order-2023/) scale, plus 8% service tax.
- 4% loan interest is an assumption the user can change.

Font: Schibsted Grotesk, SIL Open Font License (`app/font-LICENSE.txt`).
