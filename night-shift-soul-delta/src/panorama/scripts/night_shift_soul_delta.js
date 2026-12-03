(function () {
  "use strict";

  var hudContext = $.GetContextPanel();
  var entries = new Map();
  var lastSeconds = -1;
  var deltaId = "NightShiftSoulDelta";
  var deltaMode = "minute";
  var trailing = deltaMode === "trailing";
  var windowSeconds = 60;
  var displaySeconds = 30;
  var sampleInterval = trailing ? 3 : windowSeconds;
  var replay = null;
  var breakdownButtons = new Map();
  var breakdownPopup = null;

  function isValid(panel) {
    return !!(panel && panel.IsValid());
  }

  function findTopBar() {
    var root = hudContext;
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

  function makeLabel(parent, text) {
    var label = $.CreatePanel("Label", parent, "");
    label.text = text;
    label.hittest = false;
    return label;
  }

  function makeIconButton(parent, id, size, angles) {
    var button = $.CreatePanel("Button", parent, id);
    button.hittest = true;
    button.style.width = size;
    button.style.height = size;
    button.style.minWidth = size;
    button.style.minHeight = size;
    button.style.backgroundColor = "#292e38";
    button.style.borderRadius = "2px";
    for (var angle of angles) {
      var stroke = $.CreatePanel("Panel", button, "");
      stroke.hittest = false;
      stroke.style.width = "9px";
      stroke.style.height = "2px";
      stroke.style.backgroundColor = "#ffffff";
      stroke.style.horizontalAlign = "center";
      stroke.style.verticalAlign = "center";
      stroke.style.transform = "rotateZ(" + angle + "deg)";
    }
    return button;
  }

  function closeBreakdownPopup() {
    var popup = breakdownPopup;
    breakdownPopup = null;
    if (!popup || !isValid(popup.panel)) return;

    popup.panel.hittestchildren = false;
    popup.panel.visible = false;
    popup.panel.DeleteAsync(0);
  }

  function formatClock(seconds) {
    return Math.floor(seconds / 60) + ":" + ("0" + seconds % 60).slice(-2);
  }

  function addBreakdownRow(parent, source, amount) {
    var row = $.CreatePanel("Panel", parent, "");
    row.style.width = "100%";
    row.style.marginTop = "4px";
    var name = makeLabel(row, source);
    name.style.color = "#e5e7eb";
    name.style.fontSize = "15px";
    var digits = String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var number = makeLabel(row, (amount < 0 ? "-" : "+") + digits);
    number.style.horizontalAlign = "right";
    number.style.fontSize = "15px";
    number.style.color = amount < 0 ? "#ff9b9b" : "#ffe08a";
  }

  function populateBreakdown(panel, hero, window) {
    panel.AddClass("NightShiftSoulBreakdown");
    panel.hittest = true;
    panel.hittestchildren = true;
    panel.style.horizontalAlign = "center";
    panel.style.verticalAlign = "top";
    panel.style.marginTop = "155px";
    panel.style.zIndex = "1000";
    panel.style.width = "308px";
    panel.style.flowChildren = "down";
    panel.style.backgroundColor = "#181c23";
    panel.style.borderRadius = "5px";
    panel.style.padding = "12px";
    var header = $.CreatePanel("Panel", panel, "");
    header.style.width = "100%";
    header.style.minHeight = "22px";
    var title = makeLabel(header, hero + " · " + formatClock(window.start) + "–" + formatClock(window.end));
    title.style.color = "#ffffff";
    title.style.fontWeight = "bold";
    title.style.fontSize = "17px";
    title.style.marginRight = "24px";

    var close = makeIconButton(header, "NightShiftCloseBreakdown", "20px", [45, -45]);
    close.style.horizontalAlign = "right";
    close.SetPanelEvent("onactivate", function () {
      if (breakdownPopup && breakdownPopup.panel === panel) {
        closeBreakdownPopup();
        $.Msg("[SoulDelta] breakdown closed by ×");
      }
    });

    var match = makeLabel(panel, "Soul sources · Match " + replay.matchId);
    match.style.color = "#b5bdcc";
    match.style.fontSize = "12px";
    match.style.marginBottom = "6px";
    for (var row of window.rows) addBreakdownRow(panel, row[0], row[1]);
    if (window.netChange === null) {
      addBreakdownRow(panel, "Recorded change", window.recordedChange);
    } else {
      addBreakdownRow(panel, "Net soul change", window.netChange);
    }
  }

  function showBreakdown(hero, window, opener) {
    closeBreakdownPopup();
    if (!isValid(hudContext)) return;

    var hud = hudContext.FindChild("Hud");
    var panel = $.CreatePanel("Panel", isValid(hud) ? hud : hudContext, "");
    panel.visible = false;
    var popup = { panel: panel, windowEnd: window.end, opener: opener };
    breakdownPopup = popup;
    try {
      populateBreakdown(panel, hero, window);
    } catch (error) {
      closeBreakdownPopup();
      $.Msg("[SoulDelta] breakdown could not open: " + error);
      return;
    }
    panel.visible = true;
    $.Msg("[SoulDelta] breakdown opened for " + hero);
    $.Schedule(30, function () {
      if (breakdownPopup === popup) closeBreakdownPopup();
    });
  }

  function completedWindow(windows, seconds) {
    for (var i = windows.length - 1; i >= 0; i--) {
      if (windows[i].end <= seconds) return windows[i];
    }
    return null;
  }

  function matchingRoster(players) {
    if (players.size !== Object.keys(replay.heroes).length) return null;

    var roster = new Map();
    var seen = new Set();
    for (var player of players.keys()) {
      var labels = player.FindChildrenWithClassTraverse("HeroName");
      var label = labels && labels[0];
      var name = isValid(label) ? (label.text || "").trim() : "";
      var key = name.toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(replay.heroes, key) || seen.has(key)) return null;
      seen.add(key);
      roster.set(player, { name: name, windows: replay.heroes[key] });
    }
    return roster;
  }

  function showBreakdownButton(souls, entry) {
    // Anchor the button to the hero card, outside the soul total's horizontal flow.
    var heroCard = souls.GetParent().GetParent();
    var button = heroCard.FindChild("NightShiftOpenBreakdown");
    if (!isValid(button)) {
      button = makeIconButton(heroCard, "NightShiftOpenBreakdown", "18px", [0, 90]);
      button.style.horizontalAlign = "right";
      button.style.verticalAlign = "bottom";
      button.style.marginRight = "4px";
      button.style.marginBottom = "24px";
      button.style.zIndex = "20";
    }
    button.SetPanelEvent("onactivate", function () {
      if (breakdownPopup && breakdownPopup.opener === button && isValid(breakdownPopup.panel)) {
        closeBreakdownPopup();
        $.Msg("[SoulDelta] breakdown closed by +");
        return;
      }
      $.Msg("[SoulDelta] breakdown + clicked for " + entry.name);
      showBreakdown(entry.name, entry.window, button);
    });
    button.visible = true;
    return button;
  }

  function updateBreakdowns(players, seconds) {
    var roster = seconds >= 0 ? matchingRoster(players) : null;
    if (!roster || (breakdownPopup && seconds < breakdownPopup.windowEnd)) closeBreakdownPopup();
    breakdownButtons.forEach(function (entry, player) {
      if (!roster || players.get(player) !== entry.souls || seconds < entry.window.end || !isValid(entry.button)) {
        if (isValid(entry.button)) entry.button.visible = false;
        breakdownButtons.delete(player);
      }
    });
    if (!roster) return;

    roster.forEach(function (hero, player) {
      var window = completedWindow(hero.windows, seconds);
      if (!window) return;
      var entry = breakdownButtons.get(player);
      if (entry) {
        entry.name = hero.name;
        entry.window = window;
        return;
      }
      var souls = players.get(player);
      entry = { name: hero.name, window: window, souls: souls, button: null };
      entry.button = showBreakdownButton(souls, entry);
      breakdownButtons.set(player, entry);
    });
  }

  function updatePlayers(players, seconds) {
    var sampleTime = seconds - seconds % sampleInterval;
    var canDisplay = !trailing || seconds % windowSeconds < displaySeconds;
    var updatedPlayers = 0;

    entries.forEach(function (entry, player) {
      if (players.get(player) !== entry.souls) {
        hideDelta(entry);
        entries.delete(player);
      }
    });

    players.forEach(function (souls, player) {
      var entry = entries.get(player);
      if (entry && entry.lastSample === sampleTime) {
        if (!canDisplay && entry.delta) hideDelta(entry);
        return;
      }

      var total = seconds === sampleTime ? parseSoulText(souls.text) : null;
      if (!total) {
        if (entry) hideDelta(entry);
        return;
      }

      if (!entry) {
        entry = { souls: souls, samples: new Map(), lastSample: -1, delta: null };
        entries.set(player, entry);
      }
      var baselineTime = seconds - windowSeconds;
      var previous = entry.samples.get(baselineTime);
      for (var time of entry.samples.keys()) {
        if (time > baselineTime) break;
        entry.samples.delete(time);
      }
      entry.samples.set(seconds, total);
      entry.lastSample = seconds;

      if (!previous || !canDisplay) {
        hideDelta(entry);
        return;
      }

      entry.delta = showDelta(souls, total.value - previous.value, total.abbreviated || previous.abbreviated);
      updatedPlayers++;
      if (seconds % windowSeconds === 0) {
        $.Msg("[SoulDelta] minute=" + seconds / windowSeconds + " entry=" + player.id + " delta=" + entry.delta.text);
      }
      if (!trailing) {
        $.Schedule(displaySeconds, function () {
          // Guard against a newer sample or a replay seek reusing the same label.
          if (entries.get(player) === entry && entry.lastSample === seconds) hideDelta(entry);
        });
      }
    });

    if (trailing && updatedPlayers) {
      $.Msg("[SoulDelta] trailing update " + formatClock(seconds) + " players=" + updatedPlayers);
    }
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

    if (seconds >= 0) {
      var players = findPlayers(topBar);
      updatePlayers(players, seconds);
      if (replay) updateBreakdowns(players, seconds);
    } else if (replay) {
      updateBreakdowns(null, seconds);
    }
    $.Schedule(0.25, poll);
  }

  $.Schedule(0.25, poll);
})();
