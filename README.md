> **Note:** This project is no longer actively developed. The code and releases stay available.

# sub-tracker

[![CI](https://github.com/z00mggwp/sub-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/z00mggwp/sub-tracker/actions/workflows/ci.yml)

**See what your subscriptions cost a year, and get a reminder before each one renews. No bank login.**

**[Open sub-tracker →](https://z00mggwp.github.io/sub-tracker/)**

Subscription apps often want access to your bank account, or are a subscription themselves. This is a page with a list.

- One big number: your yearly total
- **Pause** an entry to leave it out of the totals without deleting it. **Resume** adds it back. Calendar reminders stay unchanged.
- Next charge for every subscription, soonest first
- **Calendar file** with repeating events and reminders, for any calendar app that imports `.ics`
- Weekly, monthly, 3 and 6 monthly, and yearly plans; plans that charge on the 31st land on the last day of short months
- Several currencies, kept separate instead of converted with a guessed rate
- Data stays in your browser; save and open a JSON backup

## Develop

```sh
npm test
npm run serve   # http://localhost:8124
```

Dates, totals and the calendar file are in `site/subs.js`. No dependencies.

## License

MIT
