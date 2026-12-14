/* 出欠回答 */
(function () {
  'use strict';
  var $ = App.$, el = App.el;
  var ANSWERS = ['出席', '欠席', '未定'];
  var GROUPS = ['出席', '欠席', '未定', '未回答'];
  var lateContact = '';

  App.start('attendance', load);

  function load() {
    App.call('attendance.init').then(render).catch(function (e) {
      $('loading').hidden = true;
      App.fail(e);
    });
  }

  function render(data) {
    $('loading').hidden = true;
    lateContact = data.lateContact || '';
    var list = App.clear($('list'));
    if (!data.linked) {
      var url = App.liffUrl('link');
      App.msg('LINE連携がまだ済んでいません。連携すると、例会の予定の確認と出欠の回答ができます。', 'info',
        url ? { label: 'LINE連携をする', href: url } : null);
      return;
    }
    if (!data.meetings.length) {
      list.appendChild(el('div', { cls: 'card muted', text: 'これから8週間の例会・行事の予定はありません。' }));
      return;
    }
    data.meetings.forEach(function (m) { list.appendChild(card(m)); });
  }

  function card(m) {
    var badge = m.cancelled
      ? el('span', { cls: 'badge cancel', text: '取り止め' })
      : el('span', { cls: 'badge' + (m.type === '特別行事' ? ' event' : ''), text: m.type });
    var c = el('div', { cls: 'card' + (m.cancelled ? ' cancelled' : '') }, [
      el('div', { cls: 'm-head' }, [
        el('span', { cls: 'm-date', text: m.dateLabel + (m.time ? ' ' + m.time + '〜' : '') }),
        badge
      ]),
      el('div', { cls: 'm-title' + (m.cancelled ? ' strike' : ''), text: m.title || '（タイトルなし）' })
    ]);
    if (m.cancelled) return c;

    var status = el('b', { cls: m.myAnswer, text: m.myAnswer });
    c.appendChild(el('div', { cls: 'status' }, [document.createTextNode('現在の回答：'), status]));
    if (m.closed) {
      c.appendChild(el('div', { cls: 'muted', text: '出欠の締切（' + m.deadlineLabel + '）を過ぎました。' + lateContact }));
      if (m.roster) c.appendChild(roster(m.roster));
      return c;
    }
    if (m.deadlineLabel) c.appendChild(el('div', { cls: 'muted deadline', text: '締切：' + m.deadlineLabel }));

    var row = el('div', { cls: 'answers' });
    ANSWERS.forEach(function (v) {
      row.appendChild(el('button', {
        text: v, cls: m.myAnswer === v ? 'active' : '', attrs: { type: 'button' },
        on: { click: function () { answer(m, v, row, status); } }
      }));
    });
    c.appendChild(row);
    if (m.roster) c.appendChild(roster(m.roster));
    return c;
  }

  function roster(r) {
    var sum = GROUPS.map(function (k) { return k + ' ' + r.counts[k]; }).join('／');
    var box = el('details', { cls: 'roster' }, [el('summary', { text: '出欠の状況：' + sum })]);
    GROUPS.forEach(function (k) {
      if (!r.names[k].length) return;
      box.appendChild(el('div', { cls: 'roster-row' }, [
        el('b', { cls: k, text: k + '（' + r.counts[k] + '名）' }),
        el('div', { text: r.names[k].join('、') })
      ]));
    });
    return box;
  }

  function answer(m, value, row, status) {
    var buttons = row.querySelectorAll('button');
    App.lock(buttons, true);
    App.call('attendance.answer', { meetingId: m.meetingId, value: value }).then(function (res) {
      m.myAnswer = res.myAnswer;
      status.textContent = res.myAnswer;
      status.className = res.myAnswer;
      Array.prototype.forEach.call(buttons, function (b) {
        b.className = b.textContent === res.myAnswer ? 'active' : '';
      });
      App.msg('「' + res.myAnswer + '」で回答しました（' + res.label + '）。' + (res.lateContact || lateContact), 'ok');
      load();
    }).catch(App.fail).then(function () { App.lock(buttons, false); });
  }
})();
