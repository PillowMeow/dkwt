/*
 * 본문에 나온 룰 용어에 점선 밑줄을 긋고, 누르거나 마우스를 올리면 뜻을 보여 준다.
 * 뜻은 용어집 페이지(glossary.md)의 표에서 읽는다. 용어를 더하려면 그 표에 줄을 추가하면 된다.
 *
 *   첫째 칸: 원어. 여러 이름이면 "Individual / Ind"처럼 쓴다. 괄호 안은 무시한다.
 *   둘째 칸: 한국어나 구분
 *   셋째 칸: 뜻 (그 뒤 칸은 쓰지 않는다)
 */
(function () {
  "use strict";

  // 한국어 낱말은 흔한 말과 겹치기 쉬워서, 여기 적은 것만 본문에서 찾는다.
  var KOREAN_TERMS = [
    "시전 점수", "시전 총계", "난이도", "단순 주사위", "압박 주사위", "대실패",
    "피로", "상처", "버티기", "자신감", "마법 저항", "정형 주문", "즉흥 마법",
    "의식 주문", "오라", "인장", "연구실 총계", "연구 기록", "하트비스트", "vis"
  ];

  // 혼자 쓰이면 뜻이 애매한 원어
  var IGNORED = ["Total"];

  // 이 안의 글자는 건드리지 않는다.
  var SKIP = "a, button, code, pre, h1, h2, h3, h4, .no-terms, script, style";

  // 주문 표의 첫 칸은 주문 이름이라 건너뛴다. ("Circle of Beast Warding"의 Circle 등)
  function isSpellName(element) {
    var cell = element.closest("td");
    if (!cell || cell.cellIndex !== 0) return false;
    var header = cell.closest("table").querySelector("th");
    return Boolean(header) && header.textContent.trim() === "주문";
  }

  function splitNames(text) {
    return text.replace(/\([^)]*\)/g, "").split(" / ").map(function (part) {
      return part.trim();
    }).filter(Boolean);
  }

  var article = document.querySelector("article.md-content__inner");
  var script = document.currentScript;
  if (!article || !script) return;

  var glossaryUrl = new URL("../glossary/", script.src);

  function termId(name) {
    return "term-" + name.trim().toLowerCase().replace(/\s+/g, "-");
  }

  function readRows(root) {
    var entries = [];
    root.querySelectorAll("table tbody tr").forEach(function (row) {
      if (row.closest(".no-terms") || row.cells.length < 3) return;
      var names = splitNames(row.cells[0].textContent);
      if (!names.length) return;
      entries.push({
        row: row,
        id: termId(names[0]),
        names: names,
        korean: row.cells[1].textContent.trim(),
        meaning: row.cells[2].textContent.trim()
      });
    });
    return entries;
  }

  /* ---------- 용어집 페이지: 줄마다 주소를 붙이고, 찾아온 줄을 보여 준다 ---------- */

  function setupGlossary() {
    readRows(article).forEach(function (entry) {
      entry.row.id = entry.id;
    });

    function showTarget() {
      var old = article.querySelector(".term-target");
      if (old) old.classList.remove("term-target");
      var id = decodeURIComponent(location.hash.slice(1));
      var row = id.indexOf("term-") === 0 ? document.getElementById(id) : null;
      if (!row) return;
      row.classList.add("term-target");
      row.scrollIntoView({ block: "center" });
    }

    window.addEventListener("hashchange", showTarget);
    showTarget();
  }

  /* ---------- 다른 페이지: 용어에 밑줄을 긋는다 ---------- */

  function buildIndex(entries) {
    var byName = new Map();
    entries.forEach(function (entry) {
      entry.names.forEach(function (name) {
        if (IGNORED.indexOf(name) === -1 && !byName.has(name)) byName.set(name, entry);
      });
      splitNames(entry.korean).forEach(function (name) {
        if (KOREAN_TERMS.indexOf(name) !== -1 && !byName.has(name)) byName.set(name, entry);
      });
    });
    return byName;
  }

  function buildPattern(byName) {
    var names = Array.from(byName.keys()).sort(function (a, b) {
      return b.length - a.length; // 긴 이름부터: "Magic Theory"가 "Magic"보다 먼저
    });
    return new RegExp(names.map(function (name) {
      return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("|"), "g");
  }

  // 낱말의 일부만 맞은 것을 거른다. 한국어는 뒤에 조사가 붙으므로 앞만 본다.
  function isWholeWord(text, start, name) {
    var before = text.charAt(start - 1);
    var after = text.charAt(start + name.length);
    if (/^[A-Za-z]/.test(name)) {
      return !/[A-Za-z]/.test(before) && !/[A-Za-z]/.test(after);
    }
    return !/[가-힣]/.test(before);
  }

  function markTerms(byName) {
    var pattern = buildPattern(byName);
    var seenByBlock = new Map(); // 한 문단이나 표 한 줄에서 같은 말은 한 번만

    var walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) {
      var parent = walker.currentNode.parentElement;
      if (parent && !parent.closest(SKIP) && !isSpellName(parent)) nodes.push(walker.currentNode);
    }

    nodes.forEach(function (node) {
      var text = node.nodeValue;
      var block = node.parentElement.closest("tr, p, li, blockquote") || article;
      if (!seenByBlock.has(block)) seenByBlock.set(block, new Set());
      var seen = seenByBlock.get(block);

      var pieces = document.createDocumentFragment();
      var done = 0;
      var match;
      pattern.lastIndex = 0;

      while ((match = pattern.exec(text))) {
        var name = match[0];
        if (!isWholeWord(text, match.index, name)) {
          pattern.lastIndex = match.index + 1;
          continue;
        }
        var entry = byName.get(name);
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);

        pieces.append(text.slice(done, match.index));
        var button = document.createElement("button");
        button.type = "button";
        button.className = "term";
        button.textContent = name;
        button.setAttribute("aria-expanded", "false");
        button.termEntry = entry;
        pieces.append(button);
        done = match.index + name.length;
      }

      if (done > 0) {
        pieces.append(text.slice(done));
        node.replaceWith(pieces);
      }
    });
  }

  /* ---------- 뜻 풀이 상자 ---------- */

  function setupPopover() {
    var pop = document.createElement("div");
    pop.className = "term-pop";
    pop.hidden = true;

    var nameLine = document.createElement("div");
    nameLine.className = "term-pop__name";
    var textLine = document.createElement("div");
    textLine.className = "term-pop__text";
    var link = document.createElement("a");
    link.className = "term-pop__link";
    link.textContent = "용어집에서 보기";
    pop.append(nameLine, textLine, link);
    document.body.append(pop);

    var current = null;
    var pinned = false; // 눌러서 연 것은 마우스가 떠나도 닫지 않는다
    var timer = null;

    function close() {
      clearTimeout(timer);
      if (current) current.setAttribute("aria-expanded", "false");
      current = null;
      pinned = false;
      pop.hidden = true;
    }

    function open(button) {
      clearTimeout(timer);
      if (current && current !== button) close();
      var entry = button.termEntry;
      current = button;
      button.setAttribute("aria-expanded", "true");
      nameLine.textContent = entry.names.join(" / ") + " · " + entry.korean;
      textLine.textContent = entry.meaning;
      link.href = glossaryUrl.href + "#" + encodeURIComponent(entry.id);
      pop.hidden = false;

      var box = button.getBoundingClientRect();
      var width = pop.offsetWidth;
      var height = pop.offsetHeight;
      var screenWidth = document.documentElement.clientWidth;
      var left = Math.max(12, Math.min(box.left, screenWidth - width - 12));
      var below = box.bottom + 6;
      var top = below + height > window.innerHeight && box.top - height - 6 > 0
        ? box.top - height - 6
        : below;
      pop.style.left = left + window.scrollX + "px";
      pop.style.top = top + window.scrollY + "px";
    }

    function closeSoon() {
      if (pinned) return;
      clearTimeout(timer);
      timer = setTimeout(close, 250);
    }

    document.addEventListener("click", function (event) {
      var button = event.target.closest(".term");
      if (button) {
        if (current === button && pinned) {
          close();
        } else {
          open(button);
          pinned = true;
        }
      } else if (!event.target.closest(".term-pop")) {
        close();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && current) {
        var button = current;
        close();
        button.focus();
      }
    });

    if (window.matchMedia("(hover: hover)").matches) {
      article.addEventListener("mouseover", function (event) {
        var button = event.target.closest(".term");
        if (button && button !== current && !pinned) open(button);
        else if (button && button === current) clearTimeout(timer);
      });
      article.addEventListener("mouseout", function (event) {
        if (event.target.closest(".term")) closeSoon();
      });
      pop.addEventListener("mouseenter", function () { clearTimeout(timer); });
      pop.addEventListener("mouseleave", closeSoon);
    }
  }

  /* ---------- 시작 ---------- */

  if (location.pathname === glossaryUrl.pathname) {
    setupGlossary();
    return;
  }

  fetch(glossaryUrl)
    .then(function (response) {
      if (!response.ok) throw new Error("용어집을 읽지 못함: " + response.status);
      return response.text();
    })
    .then(function (html) {
      var page = new DOMParser().parseFromString(html, "text/html");
      var entries = readRows(page.querySelector("article") || page);
      if (!entries.length) return;
      markTerms(buildIndex(entries));
      setupPopover();
    })
    .catch(function (error) {
      console.warn(error); // 뜻 풀이가 없어도 글은 그대로 읽을 수 있다
    });
})();
