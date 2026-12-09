/* LINE連携 */
(function () {
  'use strict';
  var $ = App.$;
  var candidate = null;

  function view(id) {
    ['loading', 'linked', 'form', 'confirm', 'done'].forEach(function (s) { App.show(s, s === id); });
  }

  function setAttendanceLink(id) {
    var url = App.liffUrl('attendance');
    if (url) $(id).setAttribute('href', url); else $(id).hidden = true;
  }

  App.start('link', function () {
    App.call('link.status').then(function (res) {
      if (res.linked) {
        $('linkedName').textContent = res.name + ' 様';
        setAttendanceLink('toAttendance');
        view('linked');
      } else {
        view('form');
        $('name').focus();
      }
    }).catch(function (e) { view(null); App.fail(e); });
  });

  function find() {
    var name = $('name').value.trim();
    var code = $('code').value.trim();
    if (!name || !code) { App.msg('お名前と招待コードを入力してください。', 'err'); return; }
    App.lock([$('find')], true);
    App.msg('');
    App.call('link.find', { name: name, code: code }).then(function (res) {
      candidate = res.candidate;
      $('candName').textContent = candidate.name + ' 様';
      view('confirm');
    }).catch(App.fail).then(function () { App.lock([$('find')], false); });
  }

  $('find').addEventListener('click', find);
  $('code').addEventListener('keydown', function (e) { if (e.key === 'Enter') find(); });

  $('back').addEventListener('click', function () {
    candidate = null;
    App.msg('');
    view('form');
  });

  $('ok').addEventListener('click', function () {
    if (!candidate) return;
    App.lock([$('ok'), $('back')], true);
    App.call('link.confirm', { memberId: candidate.memberId }).then(function (res) {
      App.msg('');
      $('doneName').textContent = res.name + ' 様';
      setAttendanceLink('doneAttendance');
      view('done');
    }).catch(function (e) {
      App.fail(e);
      view('form');
    }).then(function () { App.lock([$('ok'), $('back')], false); });
  });

  $('close').addEventListener('click', App.close);
})();
