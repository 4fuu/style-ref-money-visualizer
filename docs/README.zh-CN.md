# 纸币金额输入组件

`<money-visualizer>` 把整数金额显示成纸币。点击数字编辑，点击金额前的货币符号切换币种。**发送只播放动画，不会转账，`sent` 也不代表支付成功。**

## 嵌入网页

把构建产物 `money-visualizer.js` 和 `notes/` 一起放入网站的 `widget/` 目录。在支持 WebGL 2 和 CSS 容器查询的浏览器中通过 HTTP 或 HTTPS 访问页面，无需另外安装 Three.js 或加载样式表。

```html
<script type="module" src="./widget/money-visualizer.js"></script>
<money-visualizer currency="CNY" amount="100"></money-visualizer>
```

默认显示一张百元人民币。输入 `10000` 会显示一捆 100 张钞票。组件根据容器宽度排版，同页多个实例独立运行。可在宿主元素设置 `max-width: 760px` 和 `--mv-blue`，或通过 `::part(card)`、`::part(button)`、`::part(input)`、`::part(currency)`、`::part(frame)`、`::part(stage)` 调整样式。

## 读取金额和张数

```js
await customElements.whenDefined('money-visualizer');
const cash = document.querySelector('money-visualizer');
cash.currency = 'CNY';
cash.amount = 12345;
console.log(cash.breakdown.totalNotes); // 126
cash.addEventListener('send', ({ detail }) => console.log(detail.amount, detail.currency));
```

`amount` 接受 0 到 999,999,999 的整数。`currency` 支持 CNY、USD、EUR、GBP、JPY、AUD、CAD、KRW 和 INR，切换时保留数字，不做汇率换算。按当前币种收录的最大面额优先拆分，每 100 张最大面额扎一捆。画面最多展示 1,000 捆，`breakdown` 始终返回完整的 `totalNotes`、`items`（每项含 `denom` 和 `count`）、`notesValue` 和 `coinRemainder`。

用 `send-label`、`sent-label` 修改按钮文案，调用 `send()` 播放动画。`status` 依次为 `idle`、`sending`、`sent`，随后回到 `idle`。`amount-change`（输入或设置 JS 属性）、`currency-change`、`send`、`sent` 和 `reset` 事件在 `detail` 中提供 `amount` 和 `currency`，`state-change` 还提供 `status`。

## 从源码构建

使用 Node.js 22.12+，运行 `npm ci` 后用 `npm run dev` 查看示例。`npm test` 检查拆额与资源，`npm run build` 输出 `dist/`，`npm run preview` 预览构建结果。

组件为 44 种面额分别提供正反面图片，保留原图中的样币标记。图片来自[中国人民银行](https://www.pbc.gov.cn/rmyh/xbrmb/index_english.html)、[美国货币教育计划](https://www.uscurrency.gov/denominations)、[日本银行](https://www.boj.or.jp/en/note_tfjgs/note/valid/issue.htm)、[CurrencyGuide](https://currencyguide.eu/)、维基百科和 [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Banknotes)。图像用于演示，发布前请核对各发行机构的图像使用规定。组件内含 Three.js、Inter 字体和 flag-icons，分发时请保留相应许可。
