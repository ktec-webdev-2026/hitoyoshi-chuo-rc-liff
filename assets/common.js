/* 共通処理 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var App = { idToken: null, page: null };
  var TIMEOUT_MS = 25000;

  /* 画面部品 */
  App.$ = function (id) { return document.getElementById(id); };

  App.el = function (tag, opts, children) {
    var e = document.createElement(tag);
    opts = opts || {};
    if (opts.cls) e.className = opts.cls;
    if (opts.text !== undefined && opts.text !== null) e.textContent = String(opts.text);
    if (opts.attrs) Object.keys(opts.attrs).forEach(function (k) { e.setAttribute(k, opts.attrs[k]); });
    if (opts.on) Object.keys(opts.on).forEach(function (k) { e.addEventListener(k, opts.on[k]); });
    (children || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  };

  App.clear = function (node) { while (node.firstChild) node.removeChild(node.firstChild); return node; };
  App.show = function (id, on) { App.$(id).hidden = !on; };

  /* お知らせ */
  App.msg = function (text, kind, action) {
    var box = App.$('msg');
    App.clear(box);
    if (!text) { box.hidden = true; return; }
    box.hidden = false;
    box.className = 'msg ' + (kind || 'info');
    box.appendChild(App.el('div', { text: text }));
    if (action) {
      var a = action.href
        ? App.el('a', { cls: 'btn secondary', text: action.label, attrs: { href: action.href } })
        : App.el('button', { cls: 'btn secondary', text: action.label, attrs: { type: 'button' }, on: { click: action.onClick } });
      box.appendChild(App.el('div', { cls: 'msg-action' }, [a]));
    }
    if ((kind === 'err' || kind === 'ok') && box.scrollIntoView) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  App.liffUrl = function (page) {
    var id = (CFG.LIFF_IDS || {})[page];
    return id ? 'https://liff.line.me/' + id : '';
  };

  App.close = function () {
    if (window.liff && liff.isInClient && liff.isInClient()) liff.closeWindow();
    else App.msg('このタブを閉じてください。', 'info');
  };

  App.authError = function (text) {
    App.idToken = null;
    App.msg(text || '認証の有効期限が切れました。画面を閉じて、もう一度メニューから開いてください。', 'err',
      { label: '閉じる', onClick: App.close });
  };

  /* API呼び出し */
  App.call = function (action, params) {
    if (!App.idToken) return Promise.reject(new Error('LINEの認証情報がありません。画面を開き直してください。'));
    var body = {};
    Object.keys(params || {}).forEach(function (k) { body[k] = params[k]; });
    body.action = action;
    body.idToken = App.idToken;

    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;

    return fetch(CFG.WEBAPP_URL, {
      method: 'POST',
      body: JSON.stringify(body),
      credentials: 'omit',
      redirect: 'follow',
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.text().then(function (t) {
        try { return JSON.parse(t); } catch (e) {
          throw new Error('サーバーから正しい返事がありませんでした。事務局にご連絡ください。');
        }
      });
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw new Error(err && err.name === 'AbortError'
        ? '応答に時間がかかっています。電波の良い場所で、もう一度お試しください。'
        : '通信に失敗しました。電波の良い場所で、もう一度お試しください。');
    }).then(function (res) {
      if (res && res.code === 'AUTH') {
        App.authError(res.error);
        var e = new Error(res.error); e.handled = true; throw e;
      }
      if (res && res.error) throw new Error(res.error);
      return res;
    });
  };

  App.fail = function (err) {
    if (err && err.handled) return;
    App.msg((err && err.message) || 'エラーが発生しました。', 'err');
  };

  App.lock = function (buttons, locked) {
    Array.prototype.forEach.call(buttons, function (b) { b.disabled = !!locked; });
  };

  /* 初期化 */
  App.start = function (page, onReady) {
    App.page = page;
    var liffId = (CFG.LIFF_IDS || {})[page];
    var urlOk = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(CFG.WEBAPP_URL || '');
    if (!liffId || !urlOk) {
      App.msg('この画面はまだ準備中です。事務局にご連絡ください。', 'err');
      return;
    }
    if (typeof liff === 'undefined') {
      App.msg('LINEの部品を読み込めませんでした。電波の良い場所で、画面を開き直してください。', 'err');
      return;
    }

    var slow = setTimeout(function () {
      App.msg('LINEの読み込みに時間がかかっています。画面を閉じて、もう一度メニューから開いてください。', 'err');
    }, 15000);

    liff.init({ liffId: liffId }).then(function () {
      if (!liff.isLoggedIn()) {
        clearTimeout(slow);
        liff.login({ redirectUri: location.href });
        return;
      }
      var token = liff.getIDToken();
      clearTimeout(slow);
      if (!token) {
        App.msg('LINEの認証情報を取得できませんでした。事務局にご連絡ください。', 'err');
        return;
      }
      var decoded = liff.getDecodedIDToken ? liff.getDecodedIDToken() : null;
      if (decoded && decoded.exp && decoded.exp * 1000 < Date.now() + 30000) {
        if (!liff.isInClient()) {
          liff.logout();
          liff.login({ redirectUri: location.href });
          return;
        }
        App.authError();
        return;
      }
      App.idToken = token;
      onReady();
    }).catch(function (e) {
      clearTimeout(slow);
      console.error(e);
      App.msg('LINEとの接続でエラーが発生しました。画面を閉じて、もう一度メニューから開いてください。' +
        (e && e.code ? '（' + e.code + '）' : ''), 'err');
    });
  };

  window.App = App;
})();
