(function () {
  "use strict";

  var entries = new Map();
  var lastSeconds = -1;
  var deltaId = "NightShiftSoulDelta";

  function isValid(panel) {
    return !!(panel && panel.IsValid());
  }

  function findTopBar() {
    var root = $.GetContextPanel();
    if (!isValid(root)) return null;
    var parent = root.GetParent();
    while (isValid(parent)) {
      root = parent;
      parent = root.GetParent();
    }
    return root.FindChildTraverse("TopBar");
  }

  function parseClock(text) {
    var match = /^\s*(\d{1,3}):([0-5]\d)\s*$/.exec(text || "");
    return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
  }

  function parseSoulText(text) {
    if (typeof text !== "string") return null;
    // The native label can use HTML to style the abbreviated suffix.
    var cleaned = text.replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;|&#8239;/gi, " ").trim();
    cleaned = cleaned.replace(/(\d)\s+(?=\d)/g, "$1");
    var match = /^([+-]?\d+(?:[.,]\d+)*)\s*([kmb])?$/i.exec(cleaned);
    if (!match) return null;

    var suffix = (match[2] || "").toLowerCase();
    var number = match[1];
    if (suffix && /^[+-]?\d+,\d{1,2}$/.test(number)) number = number.replace(",", ".");
    var factor = { k: 1000, m: 1000000, b: 1000000000 }[suffix] || 1;
    var value = Number(number.replace(/,/g, "")) * factor;
    if (!Number.isFinite(value)) return null;

    return { value: Math.round(value), abbreviated: suffix !== "" };
  }

  function compactSigned(value) {
    var sign = value < 0 ? "-" : "+";
    var abs = Math.abs(value);
    if (abs >= 1000000) return sign + (abs / 1000000).toFixed(1).replace(/\.0$/, "") + "m";
    if (abs >= 1000) return sign + (abs / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return sign + String(abs);
  }

  function findPlayers(topBar) {
    var players = new Map();
    var teams = topBar.FindChildTraverse("TeamsContainer");
    if (!isValid(teams)) return players;

    for (var team of teams.Children()) {
      var container = team.FindChildTraverse("PlayersContainer");
      if (!isValid(container)) continue;
      for (var player of container.Children()) {
        var souls = player.FindChildTraverse("SoulsValue");
        if (isValid(souls)) players.set(player, souls);
      }
    }
    return players;
  }

  function hideDelta(entry) {
    if (isValid(entry.delta)) entry.delta.visible = false;
    entry.delta = null;
  }

  function showDelta(souls, value, abbreviated) {
    var container = souls.GetParent();
    var label = container.FindChild(deltaId);
    if (!isValid(label)) {
      label = $.CreatePanel("Label", container, deltaId);
      label.hittest = false;
      label.style.marginLeft = "4px";
      label.style.verticalAlign = "center";
      label.style.fontSize = "12px";
      label.style.fontWeight = "bold";
      label.style.backgroundColor = "#20232a";
      label.style.borderRadius = "2px";
      label.style.padding = "0px 2px";
    }
    // The native soul container flows right on both teams.
    container.MoveChildAfter(label, souls);
    label.text = (abbreviated ? "~" : "") + compactSigned(value);
    label.style.color = value > 0 ? "#ffe08a" : value < 0 ? "#ff9b9b" : "#e5e7eb";
    label.visible = true;
    return label;
  }

  function updatePlayers(players, seconds) {
    var minute = Math.floor(seconds / 60);
    var atMinuteMark = seconds % 60 === 0;

    entries.forEach(function (entry, player) {
      if (players.get(player) !== entry.souls) {
        hideDelta(entry);
        entries.delete(player);
      }
    });

    players.forEach(function (souls, player) {
      var previous = entries.get(player);
      if (previous && previous.minute === minute) return;

      var total = atMinuteMark ? parseSoulText(souls.text) : null;
      if (!total) {
        if (previous) hideDelta(previous);
        return;
      }

      var entry = { souls: souls, minute: minute, total: total, delta: null };
      entries.set(player, entry);
      if (previous && previous.minute === minute - 1) {
        entry.delta = showDelta(souls, total.value - previous.total.value, total.abbreviated || previous.total.abbreviated);
        $.Msg("[SoulDelta] minute=" + minute + " entry=" + player.id + " delta=" + entry.delta.text);
        $.Schedule(15, function () {
          // A replay seek can reuse the label before the old timer expires.
          if (entries.get(player) === entry) hideDelta(entry);
        });
      }
    });
  }

  function poll() {
    var topBar = findTopBar();
    var clock = isValid(topBar) && topBar.FindChildTraverse("GameTime");
    var seconds = isValid(clock) ? parseClock(clock.text) : -1;

    if (seconds < lastSeconds || seconds - lastSeconds > 2) {
      entries.forEach(hideDelta);
      entries.clear();
    }
    lastSeconds = seconds;

    if (seconds >= 0) updatePlayers(findPlayers(topBar), seconds);
    $.Schedule(0.25, poll);
  }

  $.Schedule(0.25, poll);
})();
