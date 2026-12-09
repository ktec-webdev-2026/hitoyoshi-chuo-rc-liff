/* 事務局ダッシュボード */
(function () {
  'use strict';
  var $ = App.$, el = App.el;
  var LOW = 70;

  App.start('admin', load);

  function load() {
    $('loading').hidden = false;
    App.call('admin.init').then(function (d) {
      $('loading').hidden = true;
      App.show('dash', true);
      render(d);
    }).catch(function (e) { $('loading').hidden = true; App.fail(e); });
  }

  function render(d) {
    $('kMembers').textContent = d.memberCount;
    $('kAttend').textContent = d.next ? d.next.counts['出席'] : '-';
    $('kNoResp').textContent = d.next ? d.next.counts['未回答'] : '-';

    var next = App.clear($('next'));
    if (!d.next) {
      next.appendChild(el('div', { cls: 'muted', text: '次回の予定はありません。' }));
    } else {
      var c = d.next.counts;
      next.appendChild(el('div', { cls: 'm-date', text: '次回 ' + d.next.label + (d.next.time ? ' ' + d.next.time + '〜' : '') }));
      if (d.next.deadlineLabel) next.appendChild(el('div', { cls: 'muted', text: '出欠の締切：' + d.next.deadlineLabel }));
      next.appendChild(el('div', { cls: 'counts' }, ['出席', '欠席', '未定', '未回答'].map(function (k) {
        return el('span', { text: k + ' ' + c[k] });
      })));
      if (d.next.undecided.length) next.appendChild(el('div', { cls: 'muted', text: '未定：' + d.next.undecided.join('、') }));
      next.appendChild(d.next.noResponse.length
        ? el('div', { cls: 'alert' }, [el('b', { text: '未回答（' + d.next.noResponse.length + '名）' }),
            document.createTextNode(d.next.noResponse.join('、'))])
        : el('div', { cls: 'muted', text: '全員回答済み' }));
    }

    var alerts = App.clear($('alerts'));
    if (d.pendingMakeups) {
      alerts.appendChild(el('div', { cls: 'card' }, [el('div', { cls: 'alert' }, [
        el('b', { text: '要確認のメークアップ届 ' + d.pendingMakeups + '件' }),
        document.createTextNode('スプレッドシートで確認してください。')])]));
    }
    if (d.unlinked.length) {
      alerts.appendChild(el('div', { cls: 'card' }, [
        el('b', { text: 'LINE連携がまだの会員（' + d.unlinked.length + '名）' }),
        el('div', { cls: 'muted', text: d.unlinked.map(function (u) {
          return u.name + (u.hasCode ? '' : '（招待コード未発行）');
        }).join('、') })]));
    }

    var r = d.rates;
    $('rateTitle').textContent = '今月の出席率（' + r.month.replace('-', '年') + '月・今日までの例会' + r.meetingCount + '回）';
    var rates = App.clear($('rates'));
    if (!r.meetingCount) {
      rates.appendChild(el('div', { cls: 'muted', text: '今月はまだ例会がありません。' }));
    } else {
      rates.appendChild(el('div', { cls: 'muted', text: r.average === null ? '対象者なし' : '平均 ' + r.average + '%（' + LOW + '%未満は赤）' }));
      r.rows.forEach(function (m) {
        var fill = el('div', { cls: 'bar-fill' + (m.rate !== null && m.rate < LOW ? ' low' : '') });
        fill.style.width = Math.max(0, Math.min(100, m.rate || 0)) + '%';
        rates.appendChild(el('div', { cls: 'bar-row' }, [
          el('div', { cls: 'bar-name', text: m.name }),
          el('div', { cls: 'bar-track' }, [fill]),
          el('div', { cls: 'bar-pct', text: m.rate === null ? '免除' : m.rate + '%' })
        ]));
      });
    }

    fill($('member'), d.memberOptions, 'name', 'memberId');
    fill($('meeting'), d.meetingOptions, 'label', 'meetingId');
    $('date').max = d.today;

    renderLinked(d.linkedMembers || []);

    $('quota').textContent = d.quota && d.quota.limit
      ? '今月のLINE送信数 ' + d.quota.used + '／' + d.quota.limit + '通' : '';
  }

  function renderLinked(list) {
    var box = App.clear($('linked'));
    if (!list.length) {
      box.appendChild(el('div', { cls: 'muted', text: '連携済みの会員はまだいません。' }));
      return;
    }
    list.forEach(function (m) {
      var btn = el('button', { cls: 'btn secondary small', text: '解除', attrs: { type: 'button' } });
      var row = el('div', { cls: 'link-row' }, [
        el('div', { cls: 'link-name' }, [
          el('div', { text: m.name }),
          el('div', { cls: 'muted', text: m.linkedAt ? '連携 ' + m.linkedAt : '' })
        ]),
        btn
      ]);
      btn.addEventListener('click', function () {
        if (btn.dataset.armed !== '1') {
          btn.dataset.armed = '1';
          btn.textContent = '本当に解除する';
          btn.className = 'btn danger small';
          return;
        }
        App.lock([btn], true);
        App.call('admin.unlink', { memberId: m.memberId }).then(function (res) {
          App.msg(res.name + ' 様の連携を解除しました。' +
            (res.code ? '新しい招待コード：' + res.code + '（ご本人にお渡しください）' : ''), 'ok');
          load();
        }).catch(function (e) { App.fail(e); App.lock([btn], false); });
      });
      box.appendChild(row);
    });
  }

  function fill(sel, list, labelKey, idKey) {
    var keep = sel.value;
    App.clear(sel);
    if (!list.length) sel.appendChild(el('option', { text: '（対象がありません）', attrs: { value: '' } }));
    list.forEach(function (x) { sel.appendChild(el('option', { text: x[labelKey], attrs: { value: x[idKey] } })); });
    if (keep) sel.value = keep;
  }

  $('submit').addEventListener('click', function () {
    var p = {
      memberId: $('member').value, meetingId: $('meeting').value,
      makeupDate: $('date').value, destination: $('destination').value.trim()
    };
    if (!p.memberId || !p.meetingId || !p.makeupDate || !p.destination) {
      App.msg('すべての項目を入力してください。', 'err');
      return;
    }
    App.lock([$('submit')], true);
    App.call('admin.makeup', p).then(function (res) {
      $('date').value = '';
      $('destination').value = '';
      App.msg(res.name + ' 様のメークアップ届を登録しました（判定：' + res.judgement + '）', 'ok');
      load();
    }).catch(App.fail).then(function () { App.lock([$('submit')], false); });
  });

  $('reload').addEventListener('click', function () { App.msg(''); load(); });
})();
