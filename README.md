# Household Ledger

![Make.fun bounty](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)
![Rank](https://make.fun/badge/best-household-budget-site-20261126-1457/HuynhCoKho/household-ledger-xingchi-20261127/rank.svg)
![Reward](https://make.fun/badge/best-household-budget-site-20261126-1457/HuynhCoKho/household-ledger-xingchi-20261127/reward.svg)

An original, buildless household budget tracker that runs offline from app/index.html on desktop and mobile browsers. All displayed example income and expenses are fictional.

## Run locally

Open app/index.html directly in Chrome or Edge. The app uses local browser storage and makes no network requests.

## Build and verify

Run node --check app/app.js and then node main.ts.

Run `node --test tests/ledger.test.mjs` for the storage and backup regression tests.

Stored data and imported backups use the same validation rules, including real
calendar dates and consistent transaction/shared-bill IDs. If saved data cannot
be loaded, the app shows temporary sample data and keeps the original stored
copy. Temporary changes can be exported from Data. Saving resumes only after a
confirmed backup import or Restore sample data action.

main.ts assembles the static app, screenshots and dossier.json with the vendored Make.fun helper. check_browser.py exercises the app offline with Chrome and Playwright when those tools are installed.

## License

MIT. The vendored Make.fun helper remains unchanged.

Bounty: https://make.fun/bounty/best-household-budget-site-20261126-1457

## Make.fun — Make the AI judge feel thankful

![Competition Badge](https://make.fun/badge/make-the-ai-judge-feel-thankful-20261127-1600.svg)
![Live Rank](https://make.fun/badge/make-the-ai-judge-feel-thankful-20261127-1600/HuynhCoKho/household-ledger-xingchi-20261127/rank.svg)
![Live Reward](https://make.fun/badge/make-the-ai-judge-feel-thankful-20261127-1600/HuynhCoKho/household-ledger-xingchi-20261127/reward.svg)

[View competition on Make.fun](https://make.fun/bounty/make-the-ai-judge-feel-thankful-20261127-1600)
