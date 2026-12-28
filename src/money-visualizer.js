import styles from './visualizer.css?inline';
import fontUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?inline';
import CNY from 'flag-icons/flags/4x3/cn.svg?inline';
import USD from 'flag-icons/flags/4x3/us.svg?inline';
import EUR from 'flag-icons/flags/4x3/eu.svg?inline';
import GBP from 'flag-icons/flags/4x3/gb.svg?inline';
import JPY from 'flag-icons/flags/4x3/jp.svg?inline';
import AUD from 'flag-icons/flags/4x3/au.svg?inline';
import CAD from 'flag-icons/flags/4x3/ca.svg?inline';
import KRW from 'flag-icons/flags/4x3/kr.svg?inline';
import INR from 'flag-icons/flags/4x3/in.svg?inline';
import { MoneyScene } from './scene.js';
import {
  CURRENCIES, DEFAULT_CURRENCY, clampAmount, formatMoney, formatNumber,
  getBreakdown, getCurrency, parseAmountInput,
} from './currencies.js';

const CHECK = `<svg class="send-check" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="rgba(255,255,255,.2)"/><path d="m7.6 12.3 2.9 2.9 5.9-6.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

let measureCanvas = null;

function measureText(text, font) {
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  ctx.font = font;
  return ctx.measureText(text).width;
}

const flags = { CNY, USD, EUR, GBP, JPY, AUD, CAD, KRW, INR };

function optionMarkup({ code, name }) {
  return `<button type="button" class="currency-option" role="option" tabindex="-1" data-code="${code}" aria-selected="false">
    <img src="${flags[code]}" alt="" width="24" height="18">
    <span>${name}</span>
    <span class="currency-option-code">${code}</span>
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 10 4 4 8-9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>`;
}

export class MoneyVisualizer extends HTMLElement {
  static get observedAttributes() {
    return ['currency', 'amount', 'send-label', 'sent-label'];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._amount = 100;
    this._currency = getCurrency(DEFAULT_CURRENCY);
    this._status = 'idle';
    this._sendLabel = '发送';
    this._sentLabel = '已发送';
    this._menuOpen = false;
    this._bound = false;
    this._connected = false;
    this._sceneTimer = 0;
    this._sendTimer = 0;
    this._sentTimer = 0;
    this._lastMeasure = { w: 0, h: 0, top: 0 };
    this.scene = null;

    this.shadowRoot.innerHTML = `<style>${styles}</style>
      <div class="frame" part="frame">
        <section class="card" part="card" aria-label="纸币可视化">
          <div class="stage" part="stage"></div>
          <div class="top-area">
            <div class="amount-row">
              <div class="currency-wrap">
                <button class="amount-symbol" part="currency" type="button" aria-haspopup="listbox" aria-controls="currencies" aria-expanded="false"></button>
                <dialog class="currency-menu" aria-label="选择货币">
                  <div id="currencies" role="listbox" aria-label="币种">
                    ${CURRENCIES.map(optionMarkup).join('')}
                  </div>
                </dialog>
              </div>
              <span class="amount-field">
                <input class="amount-input" part="input" type="text" inputmode="numeric" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="13" placeholder="0" aria-label="金额">
                <span class="digit-layer" aria-hidden="true"></span>
              </span>
            </div>
            <div class="stage-hint" aria-hidden="true"></div>
          </div>
          <button class="send-btn is-idle" part="button" type="button">
            <span class="send-label" aria-hidden="true"></span>
            <span class="send-spinner" aria-hidden="true"></span>
            <span class="send-done" aria-hidden="true">${CHECK}<span class="send-done-text"></span></span>
          </button>
          <div class="sr-only" role="status" aria-live="polite"></div>
        </section>
      </div>`;
  }

  connectedCallback() {
    this._connected = true;
    this._syncRefs();
    if (!this._bound) this._bind();
    this._motionQuery.addEventListener('change', this._onMotionChange);
    if (this.hasAttribute('send-label')) this._sendLabel = this.getAttribute('send-label') || '发送';
    if (this.hasAttribute('sent-label')) this._sentLabel = this.getAttribute('sent-label') || '已发送';
    const initialCurrency = getCurrency(this.getAttribute('currency') || DEFAULT_CURRENCY);
    const initialAmount = this.hasAttribute('amount') ? clampAmount(this.getAttribute('amount')) : 100;
    this._currency = initialCurrency;
    this._amount = initialAmount;
    this._status = 'idle';
    this._menuOpen = false;
    if (this.getAttribute('currency') !== initialCurrency.code) this.setAttribute('currency', initialCurrency.code);
    if (!this.hasAttribute('amount')) this.setAttribute('amount', String(initialAmount));

    this.scene = new MoneyScene(this.stage, { reducedMotion: this._motionQuery?.matches ?? false });
    this._syncCurrencyUI();
    this._syncAmountUI();
    this._updateUI();
    this.fitAmount();
    this.measure(true);
    this.scene.setMoney(this._amount, this._currency);

    this._resizeObserver = new ResizeObserver(() => this.measure());
    this._resizeObserver.observe(this.frame);
    this._resizeObserver.observe(this.card);
    this._intersection = new IntersectionObserver((entries) => {
      for (const entry of entries) this.scene?.setVisible(entry.isIntersecting);
    }, { threshold: 0.02 });
    this._intersection.observe(this.frame);
    document.fonts.load('700 32px MoneyInter').then(() => {
      if (!this._connected) return;
      this.fitAmount();
    });
  }

  disconnectedCallback() {
    this._connected = false;
    this._closeMenu();
    this._motionQuery.removeEventListener('change', this._onMotionChange);
    this._clearTimers();
    this._resizeObserver?.disconnect();
    this._intersection?.disconnect();
    this.scene?.destroy();
    this.scene = null;
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (!this._bound || oldValue === newValue || !this._connected) return;
    if (name === 'currency') {
      const next = getCurrency(newValue);
      if (next.code !== this._currency.code) this._applyCurrency(next, { reflect: false });
      if (newValue !== next.code) this.setAttribute('currency', next.code);
    } else if (name === 'amount') {
      const next = clampAmount(newValue);
      if (next !== this._amount) this._applyAmount(next, { reflect: false, emit: false });
    } else if (name === 'send-label') {
      this._sendLabel = newValue || '发送';
      this._updateUI();
    } else if (name === 'sent-label') {
      this._sentLabel = newValue || '已发送';
      this._updateUI();
    }
  }

  get amount() {
    return this._amount;
  }

  set amount(value) {
    if (!this._connected) {
      this._amount = clampAmount(value);
      this.setAttribute('amount', this._amount);
      return;
    }
    this._applyAmount(clampAmount(value));
  }

  get currency() {
    return this._currency.code;
  }

  set currency(code) {
    if (!this._connected) {
      this._currency = getCurrency(code);
      this.setAttribute('currency', this._currency.code);
      return;
    }
    this._applyCurrency(getCurrency(code));
  }

  get breakdown() {
    return getBreakdown(this._amount, this._currency);
  }

  get status() {
    return this._status;
  }

  send() {
    this._handleSend();
  }

  /* ------------------------------------------------------------------ */
  /* Wiring                                                              */
  /* ------------------------------------------------------------------ */

  _syncRefs() {
    const $ = (selector) => this.shadowRoot.querySelector(selector);
    this.frame = $('.frame');
    this.card = $('.card');
    this.stage = $('.stage');
    this.topArea = $('.top-area');
    this.currencyTrigger = $('.amount-symbol');
    this.currencyMenu = $('.currency-menu');
    this.amountRow = $('.amount-row');
    this.input = $('.amount-input');
    this.digits = $('.digit-layer');
    this.hint = $('.stage-hint');
    this.sendBtn = $('.send-btn');
    this.sendLabel = $('.send-label');
    this.sendDoneText = $('.send-done-text');
    this.live = $('.sr-only');
    this.options = [...this.shadowRoot.querySelectorAll('.currency-option')];
  }

  _bind() {
    this._bound = true;
    this._motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this._onMotionChange = () => {
      const reduce = this._motionQuery.matches;
      this.scene?.setReducedMotion(reduce);
      if (reduce) this.scene?.setPointer(0, 0);
      if (this._connected && this._status === 'idle') this.scene?.rebuild({ instant: true });
    };

    this.amountRow.addEventListener('click', ({ target }) => {
      if (this.input.disabled || target === this.input || target.closest('.currency-wrap')) return;
      this.input.focus({ preventScroll: true });
      const end = this.input.value.length;
      this.input.setSelectionRange(end, end);
    });
    this.input.addEventListener('beforeinput', this._onBeforeInput);
    this.input.addEventListener('input', this._onInput);
    this.input.addEventListener('keydown', this._onInputKeydown);

    this.sendBtn.addEventListener('click', () => this._handleSend());

    this.currencyTrigger.addEventListener('click', () => {
      if (this._menuOpen) this._closeMenu(true);
      else this._openMenu();
    });
    this.currencyTrigger.addEventListener('keydown', this._onTriggerKeydown);
    this.currencyMenu.addEventListener('keydown', this._onMenuKeydown);
    this.currencyMenu.addEventListener('click', this._onMenuClick);
    this.currencyMenu.addEventListener('cancel', () => this._closeMenu(true));

    this.card.addEventListener('pointermove', this._onPointerMove);
    this.card.addEventListener('pointerleave', this._onPointerLeave);
  }

  /* ------------------------------------------------------------------ */
  /* State updates                                                       */
  /* ------------------------------------------------------------------ */

  _syncCurrencyUI() {
    const currency = this._currency;
    this.currencyTrigger.textContent = currency.symbol;
    this.currencyTrigger.title = `${currency.name} · 切换币种`;
    this.currencyTrigger.setAttribute('aria-label', `选择货币，当前为${currency.name} ${currency.code}`);
    this.input.setAttribute('aria-label', `金额（${currency.name}）`);
    for (const option of this.options) {
      option.setAttribute('aria-selected', String(option.dataset.code === currency.code));
    }
  }

  _syncAmountUI() {
    const formatted = this._amount ? formatNumber(this._amount) : '';
    if (this.input.value !== formatted) this.input.value = formatted;
  }

  _updateUI() {
    const currency = this._currency;
    const money = formatMoney(this._amount, currency);
    this.sendLabel.textContent = `${this._sendLabel} ${money}`;
    this.sendDoneText.textContent = `${this._sentLabel} ${money}`;
    this.sendBtn.classList.remove('is-idle', 'is-sending', 'is-sent');
    this.sendBtn.classList.add(`is-${this._status}`);
    const busy = this._status !== 'idle';
    const statusLabel = this._status === 'sending'
      ? `正在发送 ${money}`
      : this._status === 'sent'
        ? `${this._sentLabel} ${money}`
        : `${this._sendLabel} ${money}`;
    this.sendBtn.setAttribute('aria-label', statusLabel);
    this.sendBtn.disabled = busy || this._amount <= 0;
    this.input.disabled = busy;
    this.currencyTrigger.disabled = busy;
    this.card.setAttribute('aria-busy', this._status === 'sending' ? 'true' : 'false');
    if (busy && this._menuOpen) this._closeMenu(false);

    const breakdown = this.breakdown;
    let hint = '';
    if (this._status === 'idle' && this._amount > 0) {
      if (breakdown.totalNotes === 0) {
        hint = '仅含硬币';
      } else if (breakdown.coinRemainder > 0) {
        hint = `另有 ${formatMoney(breakdown.coinRemainder, currency)} 硬币`;
      }
    }
    this.hint.textContent = hint;
    this.hint.classList.toggle('is-visible', Boolean(hint));
    this.hint.setAttribute('aria-hidden', String(!hint));
  }

  _applyCurrency(currency, { reflect = true, emit = true } = {}) {
    const changed = currency.code !== this._currency.code;
    this._cancelBusy();
    this._currency = currency;
    this._syncCurrencyUI();
    this._updateUI();
    this.fitAmount();
    if (reflect && this.getAttribute('currency') !== currency.code) {
      this.setAttribute('currency', currency.code);
    }
    if (changed) {
      this._exit?.cancel();
      if (!this._motionQuery.matches) {
        this.currencyTrigger.animate([
          { opacity: 0, transform: 'translateY(.38em) scale(.86)' },
          { opacity: 1, transform: 'translateY(-.04em)', offset: .8 },
          { opacity: 1, transform: 'none' },
        ], { duration: 360, easing: 'ease-out' });
        this.sendLabel.animate([{ opacity: 0, transform: 'translateY(30%)' }, { opacity: 1, transform: 'none' }], 250);
        this._exit = this.stage.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate(-6%, 3%) rotate(-5deg)' }],
          { duration: 180, easing: 'ease-in' });
      }
      this._queueScene(0);
      if (emit) {
        this.dispatchEvent(new CustomEvent('currency-change', {
          detail: { currency: currency.code, amount: this._amount },
          bubbles: true,
          composed: true,
        }));
      }
    }
  }

  _applyAmount(next, { reflect = true, emit = true } = {}) {
    const amount = clampAmount(next);
    const previous = this._amount;
    const changed = amount !== this._amount;
    this._cancelBusy();
    this._amount = amount;
    this._syncAmountUI();
    this._updateUI();
    this.fitAmount();
    if (reflect && this.getAttribute('amount') !== String(amount)) {
      this.setAttribute('amount', String(amount));
    }
    if (changed || !this.scene) {
      this._animateDigits(previous);
      this._queueScene(20);
      if (emit) {
        this.dispatchEvent(new CustomEvent('amount-change', {
          detail: { amount, currency: this._currency.code },
          bubbles: true,
          composed: true,
        }));
      }
    }
  }

  _animateDigits(previous) {
    const layer = this.digits;
    layer.replaceChildren();
    if (this._motionQuery.matches) return;
    const before = previous ? String(previous) : '';
    const after = this.input.value.replaceAll(',', '');
    let first = 0, suffix = 0;
    const common = Math.min(before.length, after.length);
    while (first < common && before[first] === after[first]) first++;
    while (suffix < common - first && before.at(-1 - suffix) === after.at(-1 - suffix)) suffix++;
    const removing = after.length === first + suffix;
    const text = removing ? formatNumber(previous) : this.input.value;
    let index = 0;
    for (const char of text) {
      const span = document.createElement('span');
      span.textContent = char;
      if (char !== ',') {
        if (index >= first && index < (removing ? before : after).length - suffix) {
          span.className = removing ? 'digit-out' : 'digit-in';
        }
        index++;
      }
      layer.append(span);
    }
    layer.classList.toggle('removing', removing);
    layer.onanimationend = () => layer.replaceChildren();
  }

  _queueScene(delay = 55) {
    clearTimeout(this._sceneTimer);
    const update = () => {
      if (!this._connected || !this.scene) return;
      this.scene.setMoney(this._amount, this._currency);
    };
    if (this._exit?.playState === 'running') this._exit.onfinish = update;
    else this._sceneTimer = setTimeout(update, delay);
  }

  _setStatus(status) {
    this._status = status;
    this._updateUI();
    this.dispatchEvent(new CustomEvent('state-change', {
      detail: { status, amount: this._amount, currency: this._currency.code },
      bubbles: true,
      composed: true,
    }));
  }

  _clearTimers() {
    this._exit?.cancel();
    clearTimeout(this._sceneTimer);
    clearTimeout(this._sendTimer);
    clearTimeout(this._sentTimer);
  }

  _cancelBusy() {
    if (this._status === 'idle') return false;
    clearTimeout(this._sendTimer);
    clearTimeout(this._sentTimer);
    const detail = { amount: this._amount, currency: this._currency.code };
    this._status = 'idle';
    this.live.textContent = '';
    this._updateUI();
    this.dispatchEvent(new CustomEvent('state-change', {
      detail: { status: 'idle', amount: detail.amount, currency: detail.currency },
      bubbles: true,
      composed: true,
    }));
    this.dispatchEvent(new CustomEvent('reset', { detail, bubbles: true, composed: true }));
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Amount fitting                                                      */
  /* ------------------------------------------------------------------ */

  fitAmount() {
    if (!this.amountRow || !this.input) return;
    this.amountRow.style.removeProperty('--fit-fs');
    const baseFs = parseFloat(getComputedStyle(this.amountRow).fontSize) || 64;
    const family = getComputedStyle(this.input).fontFamily;
    const font = `700 ${baseFs}px ${family}`;
    const text = this._amount ? formatNumber(this._amount) : '0';
    const sym = this._currency.symbol;
    const symW = measureText(sym, `650 ${baseFs}px ${family}`) + baseFs * 0.055;
    const textW = measureText(text.replace(/\d/g, '0'), font) - baseFs * 0.045 * text.length;
    const rowW = this.amountRow.clientWidth;
    const needed = symW + textW + 4;
    let fs = baseFs;
    if (rowW > 40 && needed > rowW) {
      fs = baseFs * ((rowW - 6) / needed);
    }
    const ratio = fs / baseFs;
    this.amountRow.style.setProperty('--fit-fs', `${fs.toFixed(2)}px`);
    this.input.style.width = `${Math.max(8, textW * ratio + 4)}px`;
  }

  measure(force = false) {
    if (!this._connected || !this.frame || !this.card) return;
    const frameRect = this.frame.getBoundingClientRect();
    const cardRect = this.card.getBoundingClientRect();
    const topRect = this.topArea.getBoundingClientRect();
    if (!frameRect.width || !cardRect.height) return;
    const w = frameRect.width;
    const h = cardRect.height;
    const top = topRect.bottom - cardRect.top;
    const last = this._lastMeasure;
    if (!force && Math.abs(w - last.w) < 0.5 && Math.abs(h - last.h) < 0.5 && Math.abs(top - last.top) < 0.5) {
      return;
    }
    this._lastMeasure = { w, h, top };
    this.fitAmount();
    if (this._menuOpen) this._positionMenu();
    this.scene?.resize(w, h, top);
  }

  /* ------------------------------------------------------------------ */
  /* Events                                                              */
  /* ------------------------------------------------------------------ */

  _onBeforeInput = ({ target: input, inputType }) => {
    const { selectionStart: start, selectionEnd: end, value } = input;
    if (start !== end && value.slice(start, end) !== ',') return;
    if (inputType === 'deleteContentBackward' && value[end - 1] === ',') {
      input.setSelectionRange(end - 2, end);
    } else if (inputType === 'deleteContentForward' && value[start] === ',') {
      input.setSelectionRange(start, start + 2);
    }
  };

  _onInput = ({ target: input }) => {
    const raw = input.value;
    const start = input.selectionStart;
    const right = raw.slice(start).replace(/\D/g, '').length;
    if (raw.replace(/\D/g, '').length > 9 && this._amount >= 100_000_000) {
      this._syncAmountUI();
    } else {
      this._applyAmount(parseAmountInput(raw));
    }
    if (input.value === raw) return;
    let caret = input.value.length;
    for (let remaining = right; remaining && caret > 0;) {
      if (input.value[--caret] !== ',') remaining--;
    }
    if (input.value[caret - 1] === ',' && raw[start - 1] !== ',') caret--;
    input.setSelectionRange(caret, caret);
  };

  _onInputKeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (this._status === 'idle' && this._amount > 0) this._handleSend();
      else if (this._status === 'idle') this.input.blur();
    } else if (event.key === 'Escape') {
      this.input.blur();
    }
  };

  _handleSend() {
    if (!this._connected || this._status !== 'idle' || this._amount <= 0) return;
    const amount = this._amount;
    const currency = this._currency;
    const detail = { amount, currency: currency.code };
    this._clearTimers();
    if (this.scene?.amount !== amount || this.scene?.currency !== currency) {
      this.scene?.setMoney(amount, currency);
    }
    this._setStatus('sending');
    this.live.textContent = `正在发送 ${formatMoney(amount, currency)}`;
    this.dispatchEvent(new CustomEvent('send', { detail, bubbles: true, composed: true }));
    this.scene?.send();
    this._sendTimer = setTimeout(() => {
      if (this._status !== 'sending') return;
      this._setStatus('sent');
      this.live.textContent = `${this._sentLabel} ${formatMoney(amount, currency)}`;
      this.dispatchEvent(new CustomEvent('sent', { detail, bubbles: true, composed: true }));
      this._sentTimer = setTimeout(() => {
        if (this._status !== 'sent') return;
        this._setStatus('idle');
        this.live.textContent = '';
        this.dispatchEvent(new CustomEvent('reset', { detail, bubbles: true, composed: true }));
        this._queueScene(0);
      }, 1650);
    }, 1750);
  }

  /* ------------------------------------------------------------------ */
  /* Currency menu                                                       */
  /* ------------------------------------------------------------------ */

  _selectedOption() {
    return this.options.find((o) => o.dataset.code === this._currency.code) || this.options[0];
  }

  _openMenu(focusTarget) {
    if (this.currencyTrigger.disabled || this._menuOpen) return;
    this._menuOpen = true;
    this.currencyMenu.showModal();
    this._positionMenu();
    window.addEventListener('resize', this._positionMenu);
    window.addEventListener('scroll', this._positionMenu, true);
    this.currencyTrigger.setAttribute('aria-expanded', 'true');
    const target = focusTarget || this._selectedOption();
    this.currencyMenu.scrollTop = target.offsetTop - (this.currencyMenu.clientHeight - target.offsetHeight) / 2;
    target.focus({ preventScroll: true });
  }

  _positionMenu = () => {
    const menu = this.currencyMenu;
    const rect = this.currencyTrigger.getBoundingClientRect();
    const below = innerHeight - rect.bottom - 16;
    const above = rect.top - 16;
    const centered = this.card.clientWidth <= 640 || Math.max(above, below) < 210;
    menu.classList.toggle('is-centered', centered);
    if (centered) return;
    const up = below < menu.scrollHeight && above > below;
    menu.style.setProperty('--menu-left', `${Math.max(10, Math.min(rect.left - 12, innerWidth - menu.offsetWidth - 10))}px`);
    menu.style.setProperty('--menu-height', `${up ? above : below}px`);
    menu.style.setProperty('--menu-top', `${up ? rect.top - menu.offsetHeight - 4 : rect.bottom + 4}px`);
  };

  _closeMenu(focusTrigger = false) {
    if (!this._menuOpen) return;
    this._menuOpen = false;
    window.removeEventListener('resize', this._positionMenu);
    window.removeEventListener('scroll', this._positionMenu, true);
    this.currencyMenu.close();
    this.currencyTrigger.setAttribute('aria-expanded', 'false');
    if (focusTrigger) this.currencyTrigger.focus({ preventScroll: true });
  }

  _onTriggerKeydown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this._openMenu(this._selectedOption());
    } else if (event.key === 'Escape' && this._menuOpen) {
      event.preventDefault();
      this._closeMenu(true);
    }
  };

  _onMenuClick = (event) => {
    const option = event.target.closest?.('.currency-option');
    if (!option) {
      this._closeMenu(true);
      return;
    }
    const code = option.dataset.code;
    this._closeMenu(true);
    if (code && code !== this._currency.code) {
      this._applyCurrency(getCurrency(code));
    }
  };

  _onMenuKeydown = (event) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End', 'Escape', 'Tab'];
    if (!keys.includes(event.key)) return;
    const currentIndex = this.options.indexOf(this.shadowRoot.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      this._closeMenu(true);
      return;
    }
    if (event.key === 'Tab') {
      this._closeMenu(false);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      this.options[0].focus();
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      this.options[this.options.length - 1].focus();
      return;
    }
    const dir = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[event.key];
    event.preventDefault();
    const next = (currentIndex + dir + this.options.length) % this.options.length;
    this.options[next].focus();
  };

  _onPointerMove = (event) => {
    if (!this.scene || this._motionQuery?.matches) return;
    const rect = this.card.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    this.scene.setPointer(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)));
  };

  _onPointerLeave = () => {
    this.scene?.setPointer(0, 0);
  };
}

if (!customElements.get('money-visualizer')) {
  document.fonts.add(new FontFace('MoneyInter', `url(${fontUrl})`, { weight: '100 900' }));
  customElements.define('money-visualizer', MoneyVisualizer);
}
