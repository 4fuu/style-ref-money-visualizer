# Money Visualizer

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

[Open the demo](https://4fuu.github.io/style-ref-money-visualizer/) · [中文使用说明](docs/README.zh-CN.md)

Type `1` and add zeros to watch a single banknote turn into a stack, then a bundle. Click the currency symbol to switch between nine currencies without converting the amount. **Send only plays an animation. No money moves.**

<p align="center"><a href="examples/media/demo.mp4"><img src="examples/media/demo.gif" width="600" alt="A yuan note curls and flips as the amount changes from 1 to 10, 100 and 1,000"></a></p>

[Demo video](examples/media/demo.mp4) · [Still preview](examples/media/preview.png) · [Motion and layout notes](STYLE.md)

## Run locally

Use Node.js 22.12 or newer and a WebGL 2 browser. Run `npm ci`, then `npm run dev`. `npm test` checks the denomination rules and asset coverage. GitHub Actions tests and builds `main` before publishing `dist/` to GitHub Pages.

## Embed the component

Run `npm run build`. Copy `money-visualizer.js`, `notes/` and `licenses/` from `dist/` into a `widget/` directory on your web server. Keep the script and the notes directory together.

```html
<script type="module" src="./widget/money-visualizer.js"></script>
<money-visualizer currency="CNY" amount="100"></money-visualizer>
```

Set `amount` to a whole number from 0 to 999,999,999. Set `currency` to `CNY`, `USD`, `EUR`, `GBP`, `JPY`, `AUD`, `CAD`, `KRW` or `INR`. Each instance exposes `breakdown.totalNotes`, `breakdown.items` and `breakdown.coinRemainder`. Listen for `amount-change` and `currency-change` to read `event.detail.amount` and `event.detail.currency`.

The component uses the largest available notes first. Every 100 notes of the highest denomination form one bundle. The renderer caps the display at 1,000 bundles; the breakdown keeps the full count.

## License and images

Original code uses [MITNC-1.0](LICENSE), a modified MIT license with the exclusion in Section 2. Three.js, Inter and flag-icons retain their [own licenses](public/licenses/).

The project license does not cover the banknote images. Sources include the [People’s Bank of China](https://www.pbc.gov.cn/rmyh/xbrmb/index_english.html), [U.S. Currency Education Program](https://www.uscurrency.gov/denominations), [Bank of Japan](https://www.boj.or.jp/en/note_tfjgs/note/valid/issue.htm), [CurrencyGuide](https://currencyguide.eu/), Wikipedia and [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Banknotes). Check the issuing authorities’ reproduction rules before reusing the images.
