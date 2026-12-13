"use strict";

const LETTERS = "ABCD";
const GROUP_SIZE = 10;
const STORAGE_KEY = document.body.dataset.storageKey || "thinkcloze_sat_context_v1";
const VERIFIED = "source_verified";
const screen = document.getElementById("screen");
const notice = document.getElementById("storage-notice");
const wordCount = document.getElementById("word-count");
const headings = {
  questions: "题目收藏", wrong: "错题重练", review: "标记复习", pending: "待核对题"
};
const escaped = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const html = value => String(value ?? "").replace(/[&<>"']/g, char => escaped[char]);

function markedHtml(text, phrases, tag) {
  let cursor = 0;
  let markup = "";
  for (const phrase of phrases || []) {
    const start = text.indexOf(phrase, cursor);
    if (!phrase || start < 0) continue;
    markup += html(text.slice(cursor, start)) + `<${tag}>${html(phrase)}</${tag}>`;
    cursor = start + phrase.length;
  }
  return markup + html(text.slice(cursor));
}

function passageHtml(question) {
  if (question.passageItalics?.length) {
    const text = question.passage;
    const ranges = [];
    for (const [phrases, tag] of [[question.passageUnderlines, "u"], [question.passageItalics, "cite"]]) {
      let cursor = 0;
      for (const phrase of phrases || []) {
        const start = text.indexOf(phrase, cursor);
        if (!phrase || start < 0) continue;
        ranges.push({ start, end: start + phrase.length, tag });
        cursor = start + phrase.length;
      }
    }
    const lineEnds = [...text.matchAll(/\n/g)].flatMap(match => [match.index, match.index + 1]);
    const boundaries = [...new Set([0, text.length, ...lineEnds, ...ranges.flatMap(range => [range.start, range.end])])].sort((a, b) => a - b);
    return boundaries.slice(0, -1).map((start, index) => {
      const end = boundaries[index + 1];
      if (text.slice(start, end) === "\n") return "\n";
      let part = html(text.slice(start, end));
      for (const tag of ["cite", "u"]) {
        if (ranges.some(range => range.tag === tag && range.start <= start && range.end >= end)) part = `<${tag}>${part}</${tag}>`;
      }
      return part;
    }).join("");
  }
  return markedHtml(question.passage, question.passageUnderlines, "u");
}

function runHtml(runs, text) {
  if (!runs?.length) return html(text);
  return runs.map(run => {
    let content = html(run.text);
    if (run.italic) content = `<i>${content}</i>`;
    if (run.bold) content = `<strong>${content}</strong>`;
    if (run.underline) content = `<u>${content}</u>`;
    if (run.superscript) content = `<sup>${content}</sup>`;
    if (run.subscript) content = `<sub>${content}</sub>`;
    return content;
  }).join("");
}

function verseHtml(runs, text) {
  const lines = [[]];
  for (const run of runs?.length ? runs : [{ text }]) {
    const parts = run.text.split("\n");
    parts.forEach((part, index) => {
      if (index) lines.push([]);
      if (part) lines.at(-1).push({ ...run, text: part });
    });
  }
  return lines.map(line => line.some(run => run.text.trim())
    ? `<span class="verse-line">${runHtml(line)}</span>`
    : '<span class="verse-break" aria-hidden="true"></span>').join("\n");
}

function tableHtml(block) {
  const rows = block.rows.map(row => `<tr>${row.map(value => {
    const cell = typeof value === "string" ? { text: value } : value;
    const tag = cell.header ? "th" : "td";
    return `<${tag}>${runHtml(cell.runs, cell.text)}</${tag}>`;
  }).join("")}</tr>`).join("");
  const caption = block.caption ? `<caption>${html(block.caption)}</caption>` : "";
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="题目数据表"><table>${caption}<tbody>${rows}</tbody></table></div>`;
}

function blockHtml(block) {
  if (block.type === "image") {
    if (!/^media\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)$/.test(block.src)) return "";
    const dimensions = ["width", "height"].map(key => Number.isSafeInteger(block[key]) && block[key] > 0
      ? ` ${key}="${block[key]}"` : "").join("");
    const width = Number.isSafeInteger(block.displayWidth) && block.displayWidth > 0
      ? ` style="max-width:min(100%, ${block.displayWidth}px)"` : "";
    const caption = block.caption ? `<figcaption>${html(block.caption)}</figcaption>` : "";
    return `<figure class="question-figure"${width}><a href="${html(block.src)}" target="_blank" rel="noopener" aria-label="${html(block.alt || "题目图表")}，打开原图">
      <img src="${html(block.src)}" alt="${html(block.alt || "题目图表")}"${dimensions}>
      <span class="figure-zoom" lang="zh-CN">查看原图</span>
    </a>${caption}</figure>`;
  }
  if (block.type === "table") return tableHtml(block);
  if (block.type !== "text") return "";
  if (block.format === "label") return `<h3 class="reading-label">${html(block.text)}</h3>`;
  const isBlurb = block.format === "blurb";
  const isPoem = block.format === "poem";
  const className = isBlurb ? "passage-blurb" : isPoem ? "passage poem" : "passage";
  const content = isPoem ? verseHtml(block.runs, block.text) : runHtml(block.runs, block.text);
  return `<p class="${className}">${content}</p>`;
}

function readingHtml(question) {
  if (question.passageBlocks?.length) {
    return `<div class="reading-text reading-blocks" lang="en">${question.passageBlocks.map(blockHtml).join("")}</div>`;
  }
  const content = passageHtml(question);
  const isPoem = question.passageFormat === "poem";
  const body = isPoem
    ? content.split("\n").map(line => line.trim()
      ? `<span class="verse-line">${line}</span>`
      : '<span class="verse-break" aria-hidden="true"></span>').join("\n")
    : content;
  return `<div class="reading-text" lang="en">
    ${question.blurb ? `<p class="passage-blurb">${markedHtml(question.blurb, question.blurbItalics, "cite")}</p>` : ""}
    ${question.excerptNote ? `<p class="format-note muted" lang="zh-CN" role="note">${html(question.excerptNote)}</p>` : ""}
    ${question.formatNote ? `<p class="format-note muted" lang="zh-CN" role="note">${html(question.formatNote)}</p>` : ""}
    <p class="passage${isPoem ? " poem" : ""}">${body}</p>
    ${question.copyright ? `<p class="passage-copyright">${html(question.copyright)}</p>` : ""}
  </div>`;
}

let questions = [];
let questionById;
let groupCount;
let questionGroups = [];
let practiceYear = new URLSearchParams(location.search).get("year") || "";
let state;
let route = "practice";
let progressSync;
let collectionSync;
let collectionState;
const collectionCategory = location.pathname.split("/")[1];
let flash = null;
const excludedWords = new Set();

function emptyState() {
  return { progress: {}, favorites: {}, words: {}, rounds: {} };
}

function loadState() {
  return progressSync ? progressSync.load() : state || emptyState();
}

function updateState(change, options) {
  state = progressSync.change(change, options);
}

function statusFor(question) {
  if (!hasAnswer(question)) return "答案待核对";
  if (question.status === "inferred_answer") return "答案为语境推定 · 待同卷答案键复核";
  if (question.status === "incomplete_source") return "原题资料不全 · 参考练习";
  if (question.status === "historical_unverified") return "参考答案 · 待核对";
  if (question.status !== VERIFIED) return "答案为编辑建议 · 原答案待核对";
  return "";
}

function hasAnswer(question) {
  return /^[ABCD]$/.test(question.answer || "");
}

function isScored(question) {
  return hasAnswer(question) && question.status === VERIFIED;
}

function progressFor(id) {
  return state.progress[id] || {};
}

function scopeQuestions(scope) {
  if (scope.startsWith("set-")) {
    return questionGroups[Number(scope.slice(4)) - 1] || [];
  }
  if (scope === "questions") return questions.filter(q => state.favorites[q.id]);
  if (scope === "wrong") return questions.filter(q => progressFor(q.id).wrong);
  if (scope === "review") return questions.filter(q => progressFor(q.id).review);
  if (scope === "pending") return questions.filter(q => !isScored(q));
  return [];
}

function titleFor(scope) {
  return headings[scope] || `第 ${Number(scope.slice(4))} 组`;
}

function roundTitle() {
  if (route.startsWith("q-")) return "单题练习";
  return titleFor(route.replace(/^run-/, ""));
}

function render() {
  document.getElementById("question-count").textContent = Object.keys(state.favorites).length;
  if (wordCount) wordCount.textContent = Object.keys(state.words).length;
  const activeTab = ["words", "memorize"].includes(route) ? "words"
    : ["questions", "run-questions"].includes(route) || (route.startsWith("q-") && state.favorites[route.slice(2)])
      ? "questions" : "practice";
  document.querySelectorAll(".tabs a").forEach(link => {
    if (link.hash === `#${activeTab}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  if (route === "practice") renderPractice();
  else if (Object.hasOwn(headings, route)) renderQuestionList();
  else if (route.startsWith("collected-")) renderCollectedQuestion(questionById.get(route.slice(10)));
  else if (route === "words") renderWordList();
  else if (route === "memorize") renderFlashcard();
  else renderRound();
}

function renderPractice() {
  const mastered = questions.filter(q => progressFor(q.id).mastered).length;
  const completed = questions.filter(q => progressFor(q.id).attempts).length;
  const yearFor = question => String(question.year || /^(\d{4})/.exec(question.source)?.[1] || "");
  const years = [...new Set(questions.map(yearFor).filter(Boolean))].sort();
  const showYearFilter = STORAGE_KEY === "thinkcloze_sat_context_v1";
  if (!showYearFilter) practiceYear = "";
  if (practiceYear && !years.includes(practiceYear)) practiceYear = "";
  const sets = Array.from({ length: groupCount }, (_, index) => index).filter(index =>
    !practiceYear || questionGroups[index].some(question => yearFor(question) === practiceYear)
  ).map(index => {
    const scope = `set-${index + 1}`;
    const total = scopeQuestions(scope).length;
    const round = state.rounds[scope];
    const label = round?.done ? "已完成 · 可重刷"
      : round ? `继续 · 已答 ${Object.keys(round.answers).length}/${total}` : `${total} 题`;
    return `<a class="set" href="#${scope}"><strong>${titleFor(scope)}</strong><span>${label}</span></a>`;
  });
  screen.innerHTML = `
    <div class="card stack">
      <h2 tabindex="-1" data-focus>专项练习</h2>
      <p class="muted">已练 ${completed}/${questions.length} 题 · 已掌握 ${mastered} 题</p>
      ${showYearFilter ? `<div class="row"><label for="practice-year">题目年份</label><select id="practice-year">
        <option value="">全部年份</option>${years.map(year => `<option value="${html(year)}"${year === practiceYear ? " selected" : ""}>${html(year)}年</option>`).join("")}
      </select></div>` : ""}
      <div class="actions">
        <a class="btn" href="#wrong">错题重练 · ${scopeQuestions("wrong").length}</a>
        <a class="btn" href="#review">标记复习 · ${scopeQuestions("review").length}</a>
        <a class="btn" href="#pending">待核对题 · ${scopeQuestions("pending").length}</a>
      </div>
      <p class="muted">答错后进入错题，连续答对 3 次移出，连续答对 5 次标为掌握。待核对题不计分。</p>
    </div>
    <div class="card stack">
      <h2>分组练习</h2>
      <p class="muted">${questions.length} 题 · ${groupCount} 组 · 每组最多 ${GROUP_SIZE} 题</p>
      <div class="sets">${sets.join("")}</div>
    </div>`;
}

function renderQuestionList() {
  const list = scopeQuestions(route);
  const canContinue = state.rounds[`run-${route}`] && !state.rounds[`run-${route}`].done;
  screen.innerHTML = `
    <div class="card stack">
      <div class="row spread">
        <h2 tabindex="-1" data-focus>${titleFor(route)} <span class="badge">${list.length} 题</span></h2>
        ${list.length || canContinue ? `<a class="btn primary" href="#run-${route}">${canContinue ? "继续练习" : "开始练习"}</a>` : ""}
      </div>
      ${list.length ? `<div class="items">${list.map(q => `
        <div class="item row">
          <div><strong>${q.id}</strong> <span class="muted">${html(q.source)}</span></div>
          <a class="btn" href="#q-${q.id}">练习此题</a>
          ${route === "questions" ? `<button class="btn" data-action="remove-question" data-id="${q.id}">取消收藏</button>` : ""}
        </div>`).join("")}</div>` : `<p class="muted">${route === "questions" ? "点题目上的「收藏题目」即可在这里重刷。" : "当前没有需要复习的题目。"}</p>`}
    </div>`;
}

function backRoute() {
  if (route.startsWith("run-")) return route.slice(4);
  if (route.startsWith("q-") && state.favorites[route.slice(2)]) return "questions";
  return "practice";
}

function wordKey(option) {
  return JSON.stringify([option.term.toLowerCase(), option.meaning]);
}

function answerExplanationHtml(question, review) {
  if (!review) {
    const explanation = question.explanation ? `<p>${html(question.explanation)}</p>` : "";
    const sourceNote = question.sourceNote ? `<p class="muted source-note">${html(question.sourceNote)}</p>` : "";
    return explanation + sourceNote;
  }

  const open = screen.querySelector(".pending-review[open]")?.dataset.questionId === question.id;
  const fields = [
    ["待核原因", review.reason],
    ["分析与依据", review.evidence || question.explanation],
    ["具体要查", review.check],
    ["资料定位", review.source]
  ];
  return `<details class="pending-review" data-question-id="${html(question.id)}"${open ? " open" : ""}>
    <summary>待核对说明</summary>
    <dl>${fields.filter(([, value]) => value).map(([label, value]) =>
      `<div><dt>${label}</dt><dd>${html(value)}</dd></div>`
    ).join("")}</dl>
  </details>`;
}

function answerFeedbackHtml(q, pending, label, tone, unavailable) {
  return `<div class="feedback" tabindex="-1" data-feedback>
    ${hasAnswer(q)
      ? `<p class="${tone}"><strong>${label} · ${q.answer}</strong></p>`
      : `<p><strong>${unavailable}</strong></p>`}
    ${q.clue ? `<p><strong>关键线索</strong> · ${html(q.clue)}</p>` : ""}
    ${answerExplanationHtml(q, pending && q.pendingReview)}
    ${q.formattingNote && !q.formatNote ? `<p class="muted">${html(q.formattingNote)}</p>` : ""}
    ${q.optionAnalysis?.length ? `<details class="option-analysis">
      <summary>查看四个选项的分析</summary>
      <ol type="A">${q.optionAnalysis.map(analysis => `<li>${html(analysis)}</li>`).join("")}</ol>
    </details>` : ""}
  </div>`;
}

function optionTextHtml(option, letter) {
  return `<span class="letter">${letter}</span> <span lang="en">${runHtml(option.runs, option.text)}</span>`;
}

function isCollected(id) {
  return !!collectionState?.favorites[SATCollection.key(collectionCategory, id)];
}

function updateCollectionButton() {
  const button = screen.querySelector('[data-action="collect"]');
  if (!button) return;
  const saved = isCollected(button.dataset.id);
  button.textContent = saved ? "已收录" : "收录";
  button.setAttribute("aria-pressed", String(saved));
}

function renderCollectedQuestion(q) {
  const back = '<a class="btn" href="/sat-collection/">返回我的收录</a>';
  if (!isCollected(q.id)) {
    const waiting = !collectionSync.ready || ["pending", "syncing"].includes(collectionSync.status);
    screen.innerHTML = `<div class="card stack">
      <h2 tabindex="-1" data-focus>收录题目</h2>
      ${waiting ? '<p class="collection-waiting">正在读取收录记录…</p>' : "<p>当前收录列表中没有此题。</p>"}
      ${back}
    </div>`;
    return;
  }
  const pending = statusFor(q);
  screen.innerHTML = `<article class="card stack" aria-label="收录题目">
    <div class="row spread">
      <h2 tabindex="-1" data-focus>${SATCollection.categories[collectionCategory]} ${q.id}</h2>
      ${back}
    </div>
    <div class="row"><p class="muted">${html(q.source)}</p>${pending ? `<span class="badge">${pending}</span>` : ""}</div>
    ${readingHtml(q)}
    <p class="prompt" lang="en">${runHtml(q.promptRuns, q.prompt)}</p>
    <div class="options" aria-label="选项">${q.options.map((option, i) =>
      `<div class="answer">${optionTextHtml(option, LETTERS[i])}</div>`).join("")}</div>
    ${answerFeedbackHtml(q, pending, pending ? "参考答案" : "正确答案", pending ? "muted" : "good", "答案待核对，本题不计分。")}
  </article>`;
}

function renderRound() {
  const round = state.rounds[route];
  if (!round) return;
  const { ids, answers, index, done } = round;
  const back = `<a class="btn" href="#${backRoute()}">返回列表</a>`;
  if (done) {
    const scored = ids.filter(id => isScored(questionById.get(id)));
    const correct = scored.filter(id => answers[id] === questionById.get(id).answer).length;
    screen.innerHTML = `<div class="card stack">
      <h2 tabindex="-1" data-focus>${roundTitle()}完成</h2>
      <p>本轮已练 ${ids.length} 题 · ${scored.length ? `答对 ${correct}/${scored.length} 道计分题` : "本轮为待核对练习"}</p>
      ${scored.length !== ids.length ? `<p class="muted">${ids.length - scored.length} 道待核对题不计分。</p>` : ""}
      <div class="actions"><button class="btn primary" data-action="restart">再练一轮</button>${back}
        ${scopeQuestions("wrong").length ? '<a class="btn" href="#wrong">去错题重练</a>' : ""}</div>
    </div>`;
    return;
  }

  const q = questionById.get(ids[index]);
  const answer = answers[q.id];
  const pending = statusFor(q);
  const item = progressFor(q.id);
  const result = answer === q.answer ? "correct" : "wrong";
  const keyed = hasAnswer(q);
  screen.innerHTML = `
    <article class="card stack">
      <div class="row spread">
        <h2 tabindex="-1" data-focus>${roundTitle()} · ${index + 1}/${ids.length}</h2>
        ${back}
      </div>
      <progress class="progress" max="${ids.length}" value="${Object.keys(answers).length}" aria-label="本轮已答题数"></progress>
      <div class="row">
        <span class="muted">${q.id} · ${html(q.source)}</span>
        ${pending ? `<span class="badge">${pending}</span>` : `<span class="badge">${item.mastered ? "已掌握" : `连续答对 ${item.streak || 0}/5`}</span>`}
      </div>
      ${readingHtml(q)}
      <p class="prompt" lang="en">${runHtml(q.promptRuns, q.prompt)}</p>
      <div class="options" aria-label="选项">${q.options.map((opt, i) => {
        const letter = LETTERS[i];
        const isSaved = wordCount && !!state.words[wordKey(opt)];
        const matchesKey = keyed && letter === q.answer;
        const outcome = matchesKey ? (pending ? "reference" : "correct") : letter === answer ? (pending ? "selected" : "wrong") : "";
        const label = matchesKey ? (pending ? "参考答案" : "正确答案") : "你的选择";
        return `<div class="option-row">
          <button class="answer" data-action="answer" data-letter="${letter}"
            ${answer ? `disabled data-result="${outcome}"` : ""}>
            ${optionTextHtml(opt, letter)}
            ${answer && outcome ? `<span class="badge">${label}</span>` : ""}
          </button>
          ${answer && wordCount ? `<div class="row spread option-gloss">
            <span>${html(opt.meaning)}</span>
            <button class="btn" data-action="word" data-letter="${letter}" aria-label="${isSaved ? "取消收藏" : "收藏单词"} ${letter} ${html(opt.text)}" aria-pressed="${isSaved}">${isSaved ? "★ 已收藏" : "☆ 收藏单词"}</button>
          </div>` : ""}
        </div>`;
      }).join("")}</div>
      ${answer ? answerFeedbackHtml(q, pending, pending ? "参考答案" : result === "correct" ? "答对了" : "正确答案",
        pending ? "muted" : result === "correct" ? "good" : "bad", "已记录你的选择。答案待核对，本题不计分。") : ""}
      <div class="actions">
        ${answer && collectionSync ? `<button type="button" class="btn" data-action="collect" data-id="${q.id}" aria-pressed="${isCollected(q.id)}">${isCollected(q.id) ? "已收录" : "收录"}</button>` : ""}
        <button class="btn" data-action="favorite" aria-pressed="${!!state.favorites[q.id]}">${state.favorites[q.id] ? "★ 已收藏题目" : "☆ 收藏题目"}</button>
        <button class="btn" data-action="review" aria-pressed="${!!item.review}">${item.review ? "已标记复习" : "标记复习"}</button>
        ${answer ? `<button class="btn primary" data-action="next">${index + 1 === ids.length ? "完成本轮" : "下一题"}</button>` : ""}
      </div>
    </article>`;
}

function renderWordList() {
  const entries = Object.entries(state.words);
  screen.innerHTML = `<div class="card stack">
    <h2 tabindex="-1" data-focus>我的词汇表</h2>
    <p class="muted">答完题后收藏选项和词义。勾选想复习的词，再用卡片回忆中文释义。</p>
    ${entries.length ? `
      <div class="row spread">
        <input class="word-filter" type="search" id="word-filter" aria-label="搜索我的词汇" placeholder="搜索单词或释义">
        <button class="btn primary" data-action="memorize" id="memorize-start">背诵所选</button>
      </div>
      <div class="row">
        <button class="btn" data-action="select-all">全选显示词汇</button>
        <button class="btn" data-action="select-none">清空选择</button>
      </div>
      <div class="items" id="saved-words">${entries.map(([key, ref]) => {
        const q = questionById.get(ref.id);
        const opt = q?.options[LETTERS.indexOf(ref.letter)];
        if (!opt) return "";
        return `<div class="item row" data-word-item data-search="${html(`${opt.term} ${opt.text} ${opt.meaning}`.toLowerCase())}">
          <label class="word-check">
            <input type="checkbox" data-word-key="${html(key)}" ${excludedWords.has(key) ? "" : "checked"}>
            <span><strong lang="en">${html(opt.term)}</strong><span class="muted">${html(opt.meaning)}</span></span>
          </label>
          <a href="#q-${q.id}" class="btn" aria-label="查看词汇 ${html(opt.term)} 的来源 ${q.id}">查看原题</a>
          <button class="btn" data-action="remove-word" data-key="${html(key)}" aria-label="取消收藏 ${html(opt.term)}">移除</button>
        </div>`;
      }).join("")}</div>
      <p class="muted" id="word-empty" hidden>没有匹配的词汇。</p>`
      : '<p>词表目前是空的。<a href="#practice">去做一组题</a>，收藏想背的选项。</p>'}
    </div>`;
  updateWordSelection();
}

function wordCheckboxes() {
  return [...screen.querySelectorAll("[data-word-key]")];
}

function updateWordSelection() {
  const start = document.getElementById("memorize-start");
  if (!start) return;
  const count = wordCheckboxes().filter(box => box.checked).length;
  start.textContent = `背诵所选 · ${count}`;
  start.disabled = count === 0;
}

function renderFlashcard() {
  if (!flash || !flash.queue.length) {
    screen.innerHTML = `<div class="card stack"><h2 tabindex="-1" data-focus>${flash ? "本轮背诵完成" : "选择背诵词汇"}</h2>
      <div class="actions"><a class="btn primary" href="#words">返回我的词汇表</a>
      ${flash ? '<button class="btn" data-action="flash-restart">再背一轮</button>' : ""}</div></div>`;
    return;
  }
  const ref = flash.queue[0];
  const q = questionById.get(ref.id);
  const opt = q.options[LETTERS.indexOf(ref.letter)];
  screen.innerHTML = `<div class="card flashcard stack">
    <p class="muted">还剩 ${flash.queue.length} 个词</p>
    <h2 class="flash-term" lang="en" tabindex="-1" data-focus>${html(opt.term)}</h2>
    ${flash.revealed ? `<div class="feedback" tabindex="-1" data-feedback>
      <p><strong>${html(opt.meaning)}</strong></p>
      <p class="muted">原题 ${q.id} · ${ref.letter}. <span lang="en">${html(opt.text)}</span></p>
    </div>` : ""}
    <div class="actions">
      ${flash.revealed ? '<button class="btn" data-action="flash-again">再背一次</button><button class="btn primary" data-action="flash-known">记住了</button>'
        : '<button class="btn primary" data-action="flash-reveal">显示词义</button>'}
      <a class="btn" href="#words">返回词汇表</a>
    </div>
  </div>`;
}

function startRound() {
  const candidates = route.startsWith("q-") ? [questionById.get(route.slice(2))]
    : scopeQuestions(route.replace(/^run-/, ""));
  if (!candidates.length || !candidates[0]) return false;
  updateState(data => {
    const runId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    data.rounds[route] = { ids: candidates.map(q => q.id), answers: {}, index: 0, done: false, runId };
  });
  return true;
}

function extendSavedSets() {
  const extensions = data => Object.entries(data.rounds).flatMap(([scope, round]) => {
    if (!/^set-[1-9]\d*$/.test(scope)) return [];
    const ids = scopeQuestions(scope).map(q => q.id);
    // When a later release fills the old last group, keep the existing answers.
    return ids.length > round.ids.length && round.ids.every((id, i) => id === ids[i])
      ? [{ round, ids }] : [];
  });
  if (!extensions(state).length) return;
  updateState(data => {
    for (const { round, ids } of extensions(data)) {
      if (round.done) round.index = round.ids.length;
      round.ids = ids;
      round.done = false;
    }
  });
}

function readRoute(focus = false) {
  const requested = location.hash.slice(1);
  const group = /^set-([1-9]\d*)$/.exec(requested);
  const isRound = !!(group && Number(group[1]) <= groupCount)
    || (requested.startsWith("q-") && questionById.has(requested.slice(2)))
    || (requested.startsWith("run-") && Object.hasOwn(headings, requested.slice(4)));
  if (collectionSync && requested.startsWith("collected-") && questionById.has(requested.slice(10))) {
    route = requested;
  } else if (isRound) {
    route = requested;
    if (!state.rounds[route] && !startRound()) route = requested.slice(4);
  } else {
    const isWordRoute = wordCount && ["words", "memorize"].includes(requested);
    route = Object.hasOwn(headings, requested) || isWordRoute ? requested : "practice";
  }
  render();
  if (focus) screen.querySelector("[data-focus]")?.focus();
}

function recordAnswer(data, id, letter) {
  const round = data.rounds[route];
  if (round.done || round.ids[round.index] !== id || round.answers[id]) return;
  round.answers[id] = letter;
  const q = questionById.get(id);
  const item = data.progress[id] ||= {};
  item.attempts = (item.attempts || 0) + 1;
  if (!isScored(q)) return;
  if (q.answer === letter) {
    item.streak = Math.min(5, (item.streak || 0) + 1);
    if (item.streak >= 3) item.wrong = false;
    if (item.streak >= 5) item.mastered = true;
  } else {
    item.wrong = true;
    item.streak = 0;
    item.mastered = false;
  }
}

function toggle(object, key, value = true) {
  if (object[key]) delete object[key];
  else object[key] = value;
}

screen.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, letter, id, key } = button.dataset;
  const round = state.rounds[route];
  const qid = round?.ids[round.index];

  switch (action) {
    case "answer": updateState(data => recordAnswer(data, qid, letter), {
      answer: { id: qid, correct: questionById.get(qid).answer === letter, verified: isScored(questionById.get(qid)) }
    }); break;
    case "favorite": updateState(data => toggle(data.favorites, qid)); break;
    case "collect": {
      if (!round?.answers[qid] || !collectionSync) return;
      collectionState = collectionSync.change(data => toggle(data.favorites, SATCollection.key(collectionCategory, qid)));
      updateCollectionButton();
      return;
    }
    case "review": updateState(data => {
      const item = data.progress[qid] ||= {};
      item.review = !item.review;
    }); break;
    case "word": {
      const option = questionById.get(qid).options[LETTERS.indexOf(letter)];
      const savedKey = wordKey(option);
      updateState(data => toggle(data.words, savedKey, { id: qid, letter }));
      excludedWords.delete(savedKey);
      break;
    }
    case "remove-question": updateState(data => { delete data.favorites[id]; }); break;
    case "remove-word": updateState(data => { delete data.words[key]; }); break;
    case "next": updateState(data => {
      const current = data.rounds[route];
      if (current.done || current.ids[current.index] !== qid || !current.answers[qid]) return;
      if (current.index + 1 === current.ids.length) current.done = true;
      else current.index++;
    }); break;
    case "restart":
      if (!startRound()) {
        updateState(data => { delete data.rounds[route]; });
        location.hash = backRoute();
        return;
      }
      break;
    case "select-all":
    case "select-none":
      wordCheckboxes().forEach(box => {
        if (action === "select-all" && box.closest("[data-word-item]").hidden) return;
        box.checked = action === "select-all";
        if (box.checked) excludedWords.delete(box.dataset.wordKey);
        else excludedWords.add(box.dataset.wordKey);
      });
      updateWordSelection();
      return;
    case "memorize": {
      const cards = wordCheckboxes().filter(box => box.checked).map(box => state.words[box.dataset.wordKey]);
      if (cards.length) {
        flash = { cards, queue: [...cards], revealed: false };
        location.hash = "memorize";
      }
      return;
    }
    case "flash-reveal": flash.revealed = true; break;
    case "flash-again": flash.queue.push(flash.queue.shift()); flash.revealed = false; break;
    case "flash-known": flash.queue.shift(); flash.revealed = false; break;
    case "flash-restart": flash.queue = [...flash.cards]; break;
  }

  render();
  const repeated = ["word", "review", "favorite"].includes(action)
    ? screen.querySelector(`[data-action="${action}"]${letter ? `[data-letter="${letter}"]` : ""}`)
    : null;
  const focus = ["answer", "flash-reveal"].includes(action) ? "[data-feedback]" : "[data-focus]";
  (repeated || screen.querySelector(focus))?.focus();
});

screen.addEventListener("change", event => {
  const key = event.target.dataset.wordKey;
  if (!key) return;
  if (event.target.checked) excludedWords.delete(key);
  else excludedWords.add(key);
  updateWordSelection();
});

screen.addEventListener("change", event => {
  if (event.target.id !== "practice-year") return;
  practiceYear = event.target.value;
  renderPractice();
  document.getElementById("practice-year")?.focus();
});

screen.addEventListener("input", event => {
  if (event.target.id !== "word-filter") return;
  const query = event.target.value.toLowerCase().trim();
  let matches = 0;
  screen.querySelectorAll("[data-word-item]").forEach(item => {
    item.hidden = !item.dataset.search.includes(query);
    if (!item.hidden) matches++;
  });
  document.getElementById("word-empty").hidden = matches !== 0;
});

async function initialize() {
  try {
    const response = await fetch("./questions.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    questions = await response.json();
    questionById = new Map(questions.map(q => [q.id, q]));
    questionGroups = [];
    questions.forEach((question, index) => {
      // An import starts new groups, preserving the old final partial group.
      const number = question.practiceGroup || Math.floor(index / GROUP_SIZE) + 1;
      if (!Number.isSafeInteger(number) || number < 1) throw new Error("Invalid practice group");
      (questionGroups[number - 1] ||= []).push(question);
    });
    if (Array.from(questionGroups).some(group => !group?.length)) throw new Error("Missing practice group");
    groupCount = questionGroups.length;
    progressSync = new SATQuestionSync({
      namespace: STORAGE_KEY,
      onChange: (next, details) => {
        const filter = details?.accountChanged ? null : document.getElementById("word-filter")?.value;
        state = next;
        if (details?.accountChanged) {
          flash = null;
          excludedWords.clear();
          if (route === "memorize") location.hash = "words";
        }
        extendSavedSets();
        readRoute();
        const input = document.getElementById("word-filter");
        if (input && filter != null) {
          input.value = filter;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    });
    if (window.SATCollection && Object.hasOwn(SATCollection.categories, collectionCategory)) {
      try {
        collectionSync = new SATQuestionSync({
          namespace: SATCollection.namespace,
          ui: false,
          onChange: next => {
            collectionState = next;
            if (route.startsWith("collected-")) render();
            else updateCollectionButton();
          },
          onStatus: () => {
            if (route.startsWith("collected-") && screen.querySelector(".collection-waiting")) render();
          }
        });
        collectionState = collectionSync.load();
      } catch (error) {
        collectionSync = null;
        console.warn("暂时无法读取收录", error.message);
      }
    }
    await progressSync.prepare();
    state = loadState();
    extendSavedSets();
    readRoute();
    window.addEventListener("hashchange", () => readRoute(true));
    progressSync.init().catch(error => console.warn("账号同步初始化未完成", error.message));
    collectionSync?.init().catch(error => console.warn("收录同步初始化未完成", error.message));
  } catch (error) {
    console.error(error);
    screen.innerHTML = '<div class="card stack"><h2>题库暂时无法加载</h2><p>请刷新页面后再试。</p></div>';
  } finally {
    screen.removeAttribute("aria-busy");
  }
}

initialize();
