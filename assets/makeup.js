/* メークアップ届出 */
(function () {
  'use strict';
  var $ = App.$, el = App.el;

  App.start('makeup', load);

  function load() {
    App.call('makeup.init').then(function (data) {
      $('loading').hidden = true;
      if (!data.linked) {
        var url = App.liffUrl('link');
        App.msg('LINE連携がまだ済んでいません。メニューの「LINE連携」からお名前を登録してください。', 'info',
          url ? { label: 'LINE連携をする', href: url } : null);
        App.show('form', false);
        return;
      }
      $('date').max = data.today;
      var sel = App.clear($('meeting'));
      if (!data.meetings.length) {
        App.show('form', false);
        App.msg('届出できる欠席例会がありません。「出欠回答」で欠席と回答した例会が対象です。', 'info');
        return;
      }
      data.meetings.forEach(function (m) {
        sel.appendChild(el('option', { text: m.label, attrs: { value: m.meetingId } }));
      });
      App.show('form', true);
    }).catch(function (e) { $('loading').hidden = true; App.fail(e); });
  }

  $('submit').addEventListener('click', function () {
    var p = {
      meetingId: $('meeting').value,
      makeupDate: $('date').value,
      destination: $('destination').value.trim()
    };
    if (!p.meetingId || !p.makeupDate || !p.destination) {
      App.msg('すべての項目を入力してください。', 'err');
      return;
    }
    if ($('date').max && p.makeupDate > $('date').max) {
      App.msg('メークアップした日に、未来の日付は指定できません。', 'err');
      return;
    }
    App.lock([$('submit')], true);
    App.call('makeup.submit', p).then(function (res) {
      $('date').value = '';
      $('destination').value = '';
      App.msg(res.judgement === '自動出席扱い'
        ? '届出を受け付けました。出席扱いになります。'
        : '届出を受け付けました。年度をまたぐため、事務局が確認します。', 'ok');
      load();
    }).catch(App.fail).then(function () { App.lock([$('submit')], false); });
  });
})();
