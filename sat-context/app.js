"use strict";

const LETTERS = "ABCD";
const GROUP_SIZE = 10;
const STORAGE_KEY = document.body.dataset.storageKey || "thinkcloze_sat_context_v1";
const verifiedStatuses = new Set(["source_verified", "text_verified", "human_verified"]);
const screen = document.getElementById("screen");
const notice = document.getElementById("storage-notice");
const wordCount = document.getElementById("word-count");
const headings = {
  questions: "题目收藏", wrong: "错题重练", review: "标记复习", pending: "待人工核对"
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
const monthlyPractice = document.body.hasAttribute("data-practice-month");
let state;
let route = "practice";
let progressSync;
let collectionSync;
let collectionState;
const collectionCategory = location.pathname.split("/")[1];
const answerReviewPrefix = "answer-review-";
const conflictRound = "run-answer-conflicts";
const reviewReasons = {
  reference: "参考答案",
  conflict: "答案有争议，暂不计分",
  material: "资料不全，暂不计分",
  judgment: "题文依据不足，暂不计分"
};
let answerReviewSync;
let answerReviewState;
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
  if (isScored(question)) return "";
  const reason = question.pendingReview?.kind;
  if (reason === "conflict" && question.pendingReview.summary) return question.pendingReview.summary;
  if (reason && Object.hasOwn(reviewReasons, reason)) return reviewReasons[reason];
  if (question.status === "answer_conflict") return reviewReasons.conflict;
  if (question.status === "incomplete_source" || !hasAnswer(question)) return reviewReasons.material;
  return reviewReasons.reference;
}

function hasAnswer(question) {
  return /^[ABCD]$/.test(question.answer || "");
}

function isScored(question) {
  return hasAnswer(question) && verifiedStatuses.has(question.status);
}

function needsManualReview(question) {
  return !isScored(question) && (question.pendingReview?.kind === "conflict" || question.status === "answer_conflict");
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
  if (scope === "pending") return questions.filter(needsManualReview);
  return [];
}

function titleFor(scope) {
  return headings[scope] || `第 ${Number(scope.slice(4))} 组`;
}

function scopeForRound(name) {
  return name === conflictRound ? "pending" : name.replace(/^run-/, "");
}

function roundTitle() {
  if (route.startsWith("q-")) return "单题练习";
  return titleFor(scopeForRound(route));
}

function render() {
  document.getElementById("question-count").textContent = Object.keys(state.favorites).length;
  if (wordCount) wordCount.textContent = Object.keys(state.words).length;
  const activeTab = route === "history" ? "history"
    : ["words", "memorize"].includes(route) ? "words"
    : ["questions", "run-questions"].includes(route) || (route.startsWith("q-") && state.favorites[route.slice(2)])
      ? "questions" : "practice";
  document.querySelectorAll(".tabs a").forEach(link => {
    if (link.hash === `#${activeTab}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  if (route === "practice") renderPractice();
  else if (route === "history") renderHistory();
  else if (Object.hasOwn(headings, route)) renderQuestionList();
  else if (route.startsWith("collected-")) renderSavedQuestion(questionById.get(route.slice(10)), false);
  else if (route.startsWith(answerReviewPrefix)) renderSavedQuestion(questionById.get(route.slice(answerReviewPrefix.length)), true);
  else if (route === "words") renderWordList();
  else if (route === "memorize") renderFlashcard();
  else renderRound();
}

function monthFor(question) {
  const { year, month } = question;
  return Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12
    ? `${year}-${String(month).padStart(2, "0")}` : "";
}

function monthLabel(key) {
  const [year, month] = key.split("-");
  return `${year}年${Number(month)}月`;
}

function renderPractice() {
  const mastered = questions.filter(q => progressFor(q.id).mastered).length;
  const completed = questions.filter(q => progressFor(q.id).attempts).length;
  const yearFor = question => String(question.year || /^(\d{4})/.exec(question.source)?.[1] || "");
  const years = [...new Set(questions.map(yearFor).filter(Boolean))].sort();
  const showYearFilter = STORAGE_KEY === "thinkcloze_sat_context_v1";
  if (!showYearFilter) practiceYear = "";
  if (practiceYear && !years.includes(practiceYear)) practiceYear = "";
  // Keep each saved set's original number when displaying newer months first.
  const groups = questionGroups.map((items, index) => ({ items, index, month: monthlyPractice ? monthFor(items[0]) : "" }));
  if (monthlyPractice) groups.sort((a, b) => b.month.localeCompare(a.month));
  const months = [...new Set(groups.map(group => group.month).filter(Boolean))];
  const requestedMonth = new URLSearchParams(location.search).get("month");
  const selectedMonth = months.includes(requestedMonth) ? requestedMonth : "";
  const visibleGroups = groups.filter(({ items, month }) =>
    (!practiceYear || items.some(question => yearFor(question) === practiceYear)) &&
    (!selectedMonth || month === selectedMonth)
  );
  const sets = visibleGroups.map(({ index, month }) => {
    const scope = `set-${index + 1}`;
    const total = scopeQuestions(scope).length;
    const round = state.rounds[scope];
    const label = round?.done ? "已完成 · 可重刷"
      : round ? `继续 · 已答 ${Object.keys(round.answers).length}/${total}` : `${total} 题`;
    const date = month ? `<span class="set-month">${monthLabel(month)}</span>` : "";
    return `<a class="set" href="#${scope}">${date}<strong>${titleFor(scope)}</strong><span>${label}</span></a>`;
  });
  const filtered = selectedMonth ? visibleGroups.flatMap(group => group.items) : questions;
  const groupSummary = selectedMonth
    ? `已练 ${filtered.filter(q => progressFor(q.id).attempts).length}/${filtered.length} 题 · 已掌握 ${filtered.filter(q => progressFor(q.id).mastered).length} 题 · ${sets.length} 组`
    : `${questions.length} 题 · ${groupCount} 组 · 每组最多 ${GROUP_SIZE} 题`;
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
        <a class="btn" href="#pending">待人工核对 · ${scopeQuestions("pending").length}</a>
      </div>
      <p class="muted">答错后进入错题，连续答对 3 次移出，连续答对 5 次标为掌握。待人工核对题不计分。</p>
    </div>
    <div class="card stack">
      <h2>分组练习</h2>
      ${months.length ? `<div class="row"><label for="practice-month">题目月份</label><select id="practice-month">
        <option value="">全部月份</option>${months.map(key => `<option value="${key}"${key === selectedMonth ? " selected" : ""}>${monthLabel(key)}</option>`).join("")}
      </select></div>` : ""}
      <p class="muted" aria-live="polite">${groupSummary}</p>
      <div class="sets">${sets.join("")}</div>
    </div>`;
}

function renderHistory() {
  const practiced = questions.filter(q => progressFor(q.id).attempts);
  const lastTime = q => progressFor(q.id).recent?.at(-1)?.time || 0;
  practiced.sort((a, b) => lastTime(b) - lastTime(a));
  const date = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  });
  const formatTime = time => time > 0 && time <= 8640000000000000 ? date.format(time) : "";
  const resultLabel = event => event.correct === null ? "不计分" : event.correct ? "答对" : "答错";
  const entries = practiced.map(q => {
    const item = progressFor(q.id);
    const last = item.recent?.at(-1);
    const tone = last?.correct === null ? "muted" : last?.correct ? "good" : "bad";
    const outcome = last ? `<strong class="${tone}">选 ${last.letter} · ${resultLabel(last)}</strong>` : "";
    const attempts = (item.recent || []).slice().reverse().map(event =>
      `<li>${formatTime(event.time)} · 选 ${event.letter} · ${resultLabel(event)}</li>`);
    return `<details class="item practice-record" data-record="${q.id}">
      <summary><strong>${q.id}</strong>　${outcome}　已答 ${item.attempts} 次
        <span class="muted">${formatTime(last?.time)} · ${html(q.source)}</span>
      </summary>
      <div class="stack">
        ${attempts.length ? `<ol>${attempts.join("")}</ol>` : ""}
        <div data-record-detail></div>
        <a class="btn" href="#q-${q.id}">练习此题</a>
      </div>
    </details>`;
  });
  screen.innerHTML = `<div class="card stack">
    <div class="row spread">
      <h2 tabindex="-1" data-focus>练习记录 <span class="badge">${entries.length} 题</span></h2>
      <a class="btn" href="#practice">返回练习</a>
    </div>
    ${entries.length
      ? `<p class="muted">按最近作答时间排列。展开可看原题、解析和最近 5 次作答。答题次数累计保留。</p>
         <div class="items">${entries.join("")}</div>`
      : '<p class="muted">还没有答题记录。选完答案后，记录会显示在这里。</p>'}
  </div>`;
}

// Insert the original question only when expanded. Opening a record never starts a round.
screen.addEventListener("toggle", event => {
  const row = event.target;
  if (!row.matches("details[data-record]") || !row.open) return;
  const detail = row.querySelector("[data-record-detail]");
  const q = questionById.get(row.dataset.record);
  if (!q || detail.childElementCount) return;
  const pending = statusFor(q);
  detail.innerHTML = `${readingHtml(q)}
    <p class="prompt" lang="en">${runHtml(q.promptRuns, q.prompt)}</p>
    <div class="options" aria-label="选项">${q.options.map((option, i) =>
      `<div class="answer">${optionTextHtml(option, LETTERS[i])}</div>`).join("")}</div>
    ${answerFeedbackHtml(q, pending, pending ? "参考答案" : "正确答案", pending ? "muted" : "good", "本题暂不计分。")}`;
}, true);

function renderQuestionList() {
  const list = scopeQuestions(route);
  const round = state.rounds[route === "pending" ? conflictRound : `run-${route}`];
  const canContinue = round && !round.done;
  const showReview = route === "pending" && answerReviewSync;
  screen.innerHTML = `
    <div class="card stack">
      <div class="row spread">
        <h2 tabindex="-1" data-focus>${titleFor(route)} <span class="badge">${list.length} 题</span></h2>
        ${list.length || canContinue ? `<a class="btn primary" href="#run-${route}">${canContinue ? "继续练习" : "开始练习"}</a>` : ""}
      </div>
      ${showReview ? '<p class="muted">这里只列出核对后仍有争议的题，练习时不计分。点「核对答案」选 A、B、C 或 D 即可保存。<a href="/sat-answer-reviews/">我的核对记录</a></p>' : ""}
      ${list.length ? `<div class="items">${list.map(q => `
        <div class="item row">
          <div><strong>${q.id}</strong> <span class="muted">${html(q.source)}</span>${showReview ? `<p class="muted">${html(statusFor(q))}${q.pendingReview?.otherAnswer ? ` · 题库目前倾向 ${html(q.pendingReview.suggestedAnswer || q.answer)}，另一资料为 ${html(q.pendingReview.otherAnswer.letter)}` : ""}</p>` : ""}</div>
          <a class="btn" href="#q-${q.id}">练习此题</a>
          ${showReview ? `<a class="btn" href="#${answerReviewPrefix}${q.id}">${recordFor(q.id)?.answer ? `已选 ${html(recordFor(q.id).answer)} · 修改` : "核对答案"}</a>` : ""}
          ${route === "questions" ? `<button class="btn" data-action="remove-question" data-id="${q.id}">取消收藏</button>` : ""}
        </div>`).join("")}</div>` : `<p class="muted">${route === "questions" ? "点题目上的「收藏题目」即可在这里重刷。" : route === "pending" ? "这个题型没有已确认存在答案争议的题。" : "当前没有需要复习的题目。"}</p>`}
    </div>`;
}

function backRoute() {
  if (route.startsWith("run-")) return scopeForRound(route);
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

  const directReview = route.startsWith(answerReviewPrefix);
  const previousDetails = screen.querySelector(directReview ? 'article[aria-label="题目核对"] .pending-review' : ".pending-review");
  const open = previousDetails?.dataset.questionId === question.id
    ? previousDetails.open : directReview;
  const suggested = review.suggestedAnswer || question.answer;
  const reason = review.kind === "reference"
    ? "题库保留了参考答案与解析，现有资料还无法独立确认同卷答案。"
    : review.otherAnswer && suggested
      ? `题库目前倾向 ${suggested}。${review.otherAnswer.source}记录为 ${review.otherAnswer.letter}。${review.reason}`
      : review.reason;
  const fields = [
    [needsManualReview(question) ? "答案为什么有争议" : "资料情况", reason],
    ["题文分析", review.evidence || question.explanation],
    ["题库需核查的资料", review.check],
    ["已核查的资料", review.audit],
    ["资料定位", review.source]
  ];
  return `<details class="pending-review" data-question-id="${html(question.id)}"${open ? " open" : ""}>
    <summary>${needsManualReview(question) ? "待人工核对说明" : "参考答案与资料说明"}</summary>
    <dl>${fields.filter(([, value]) => value).map(([label, value]) =>
      `<div><dt>${label}</dt><dd>${html(value)}</dd></div>`
    ).join("")}</dl>
  </details>`;
}

function answerFeedbackHtml(q, pending, label, tone, unavailable) {
  const option = pending && q.options[LETTERS.indexOf(q.answer)]?.text;
  const shortAnswer = option && option.length <= 75 ? ` · ${html(option)}` : "";
  const manual = needsManualReview(q);
  const showChoices = answerReviewSync && manual && !route.startsWith(answerReviewPrefix);
  return `<div class="feedback" tabindex="-1" data-feedback>
    ${hasAnswer(q)
      ? `<p class="${tone}"><strong>${label} · ${q.answer}${shortAnswer}</strong></p>`
      : `<p><strong>${manual ? "答案有争议，暂不计分。" : unavailable}</strong></p>`}
    ${pending && pending !== reviewReasons.reference ? `<p class="muted">${manual ? "待人工核对 · " : ""}${html(pending)}</p>` : ""}
    ${q.status === "text_verified" ? '<p class="muted">答案依据题文和选项核定。</p>' : ""}
    ${showChoices ? answerReviewEntryHtml(q) : ""}
    ${q.clue ? `<p><strong>关键线索</strong> · ${html(q.clue)}</p>` : ""}
    ${answerExplanationHtml(q, pending && q.pendingReview)}
    ${q.formattingNote && !q.formatNote ? `<p class="muted">${html(q.formattingNote)}</p>` : ""}
    ${q.optionAnalysis?.length ? `<details class="option-analysis">
      <summary>查看四个选项的分析</summary>
      <ol type="A">${q.optionAnalysis.map(analysis => `<li>${html(analysis)}</li>`).join("")}</ol>
    </details>` : ""}
  </div>`;
}

function recordFor(id) {
  return answerReviewState?.words[SATCollection.key(collectionCategory, id)];
}

function reviewStatus(id) {
  const answer = recordFor(id)?.answer;
  if (!answer) return "点选即保存";
  if (!answerReviewSync.storageAvailable && answerReviewSync.status !== "saved") {
    return answerReviewSync.user ? `已选 ${answer}，等待同步` : "本机无法保存，请登录后重试";
  }
  if (!answerReviewSync.user) return `已保存 ${answer} · 本机`;
  if (answerReviewSync.status === "saved") return `已保存 ${answer} · 已同步`;
  return `已保存 ${answer} · 待同步`;
}

function answerReviewEntryHtml(q, fullOptions = false) {
  const saved = recordFor(q.id)?.answer;
  return `<div class="answer-review-entry" data-review-id="${q.id}">
    <div class="row spread">
      <strong>我的核对答案</strong>
      <span role="status" class="muted">${html(reviewStatus(q.id))}</span>
    </div>
    <div role="group" aria-label="选择核对答案" class="${fullOptions ? "options" : "review-letters"}">
      ${q.options.map((option, i) => `
        <button type="button" class="${fullOptions ? "answer" : "btn"}" data-action="answer-review"
          data-id="${q.id}" data-letter="${LETTERS[i]}" aria-pressed="${saved === LETTERS[i]}">
          ${fullOptions ? optionTextHtml(option, LETTERS[i]) : LETTERS[i]}
        </button>`).join("")}
    </div>
    <a class="review-record-link" href="/sat-answer-reviews/">我的核对记录</a>
  </div>`;
}

function refreshAnswerReview() {
  const entry = screen.querySelector("[data-review-id]");
  if (!entry) return;
  const id = entry.dataset.reviewId;
  const saved = recordFor(id)?.answer;
  for (const choice of entry.querySelectorAll("[data-letter]")) {
    choice.setAttribute("aria-pressed", String(choice.dataset.letter === saved));
  }
  const status = entry.querySelector('[role="status"]');
  const message = reviewStatus(id);
  if (message !== status.textContent) status.textContent = message;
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

function renderSavedQuestion(q, reviewing) {
  let back = '<a class="btn" href="/sat-collection/">返回我的收录</a>';
  if (reviewing) {
    back = needsManualReview(q) ? '<a class="btn" href="#pending">返回待人工核对</a>'
      : '<a class="btn" href="/sat-answer-reviews/">返回我的核对记录</a>';
  }
  const saved = reviewing ? needsManualReview(q) || recordFor(q.id) : isCollected(q.id);
  if (!saved) {
    const sync = reviewing ? answerReviewSync : collectionSync;
    const waiting = !sync.ready || ["pending", "syncing"].includes(sync.status);
    screen.innerHTML = `<div class="card stack">
      <h2 tabindex="-1" data-focus>${reviewing ? "题目核对" : "收录题目"}</h2>
      ${waiting ? '<p class="saved-question-waiting">正在读取记录…</p>' : `<p>${reviewing ? "这道题目前不在人工核对列表中。" : "当前收录列表中没有此题。"}</p>`}
      ${back}
    </div>`;
    return;
  }
  const pending = statusFor(q);
  screen.innerHTML = `<article class="card stack" aria-label="${reviewing ? "题目核对" : "收录题目"}">
    <div class="row spread">
      <h2 tabindex="-1" data-focus>${SATCollection.categories[collectionCategory]} ${q.id}</h2>
      ${back}
    </div>
    <div class="row"><p class="muted">${html(q.source)}</p>${pending ? `<span class="badge">${pending}</span>` : ""}</div>
    ${readingHtml(q)}
    <p class="prompt" lang="en">${runHtml(q.promptRuns, q.prompt)}</p>
    ${reviewing ? answerReviewEntryHtml(q, true) : `<div class="options" aria-label="选项">${q.options.map((option, i) =>
      `<div class="answer">${optionTextHtml(option, LETTERS[i])}</div>`).join("")}</div>`}
    ${answerFeedbackHtml(q, pending, pending ? "参考答案" : "正确答案", pending ? "muted" : "good", "暂无参考答案，本题不计分。")}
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
      <p>本轮已练 ${ids.length} 题 · ${scored.length ? `答对 ${correct}/${scored.length} 道计分题` : "本轮为参考练习"}</p>
      ${scored.length !== ids.length ? `<p class="muted">${ids.length - scored.length} 道参考练习题不计分。</p>` : ""}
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
        pending ? "muted" : result === "correct" ? "good" : "bad", "暂无参考答案，本题不计分。已记下你练习时的选择。") : ""}
      <div class="actions">
        ${answer && collectionSync ? `<button type="button" class="btn" data-action="collect" data-id="${q.id}" aria-pressed="${isCollected(q.id)}">${isCollected(q.id) ? "已收录" : "收录"}</button>` : ""}
        <button class="btn" data-action="favorite" aria-pressed="${!!state.favorites[q.id]}">${state.favorites[q.id] ? "★ 已收藏题目" : "☆ 收藏题目"}</button>
        <button class="btn" data-action="review" aria-pressed="${!!item.review}">${item.review ? "已标记复习" : "标记复习"}</button>
        ${answer ? `<button class="btn primary" data-action="next">${index + 1 === ids.length ? "完成本轮" : "下一题"}</button>` : ""}
      </div>
    </article>`;
  window.SATOptionElimination?.decorate(screen, {
    category: collectionCategory, roundId: round.runId || route, questionId: q.id, answered: !!answer
  });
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
    : scopeQuestions(scopeForRound(route));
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

function pruneConflictRound() {
  const saved = state.rounds[conflictRound];
  if (!saved) return;
  const pending = new Set(scopeQuestions("pending").map(q => q.id));
  if (saved.ids.every(id => pending.has(id))) return;
  updateState(data => {
    const round = data.rounds[conflictRound];
    if (!round) return;
    // Keep the current question, or advance to the next dispute if it was resolved.
    const index = round.ids.slice(0, round.index).filter(id => pending.has(id)).length;
    round.ids = round.ids.filter(id => pending.has(id));
    if (!round.ids.length) {
      delete data.rounds[conflictRound];
      return;
    }
    for (const id of Object.keys(round.answers)) {
      if (!pending.has(id)) delete round.answers[id];
    }
    round.done ||= index >= round.ids.length;
    round.index = Math.min(index, round.ids.length - 1);
  });
}

function readRoute(focus = false) {
  const hash = location.hash.slice(1);
  const requested = hash === "run-pending" ? conflictRound : hash;
  if (requested === "pending" || requested === conflictRound) pruneConflictRound();
  const group = /^set-([1-9]\d*)$/.exec(requested);
  const isRound = !!(group && Number(group[1]) <= groupCount)
    || (requested.startsWith("q-") && questionById.has(requested.slice(2)))
    || (requested.startsWith("run-") && Object.hasOwn(headings, scopeForRound(requested)));
  if (collectionSync && requested.startsWith("collected-") && questionById.has(requested.slice(10))) {
    route = requested;
  } else if (answerReviewSync && requested.startsWith(answerReviewPrefix) && questionById.has(requested.slice(answerReviewPrefix.length))) {
    route = requested;
  } else if (isRound) {
    route = requested;
    if (!state.rounds[route] && !startRound()) route = scopeForRound(requested);
  } else {
    const isWordRoute = wordCount && ["words", "memorize"].includes(requested);
    const isHistory = monthlyPractice && requested === "history";
    route = Object.hasOwn(headings, requested) || isWordRoute || isHistory ? requested : "practice";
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
  if (!button || button.disabled) return;
  const { action, letter, id, key } = button.dataset;
  const round = state.rounds[route];
  const qid = round?.ids[round.index];

  switch (action) {
    case "answer": updateState(data => recordAnswer(data, qid, letter), {
      answer: { id: qid, letter: monthlyPractice ? letter : undefined, correct: questionById.get(qid).answer === letter, verified: isScored(questionById.get(qid)) }
    }); break;
    case "favorite": updateState(data => toggle(data.favorites, qid)); break;
    case "collect": {
      if (!round?.answers[qid] || !collectionSync) return;
      collectionState = collectionSync.change(data => toggle(data.favorites, SATCollection.key(collectionCategory, qid)));
      updateCollectionButton();
      return;
    }
    case "answer-review": {
      const question = questionById.get(id);
      const key = SATCollection.key(collectionCategory, id);
      if (!answerReviewSync || !key || !question || (!needsManualReview(question) && !recordFor(id))) return;
      if (!/^[ABCD]$/.test(letter)) return;
      try {
        answerReviewState = answerReviewSync.change(data => {
          if (data.words[key]?.answer !== letter) {
            data.words[key] = SATAnswerReview.record(question, letter, data.words[key]);
          }
        });
        refreshAnswerReview();
      } catch {
        button.closest("[data-review-id]").querySelector('[role="status"]').textContent = "保存失败，请重试";
      }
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
  if (event.target.id === "practice-month") {
    const url = new URL(location.href);
    if (event.target.value) url.searchParams.set("month", event.target.value);
    else url.searchParams.delete("month");
    history.replaceState(history.state, "", url);
    renderPractice();
    document.getElementById("practice-month")?.focus();
    return;
  }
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
          window.SATOptionElimination?.clear();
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
            if (route.startsWith("collected-") && screen.querySelector(".saved-question-waiting")) render();
          }
        });
        collectionState = collectionSync.load();
      } catch (error) {
        collectionSync = null;
        console.warn("暂时无法读取收录", error.message);
      }
    }
    if (window.SATAnswerReview && window.SATCollection && Object.hasOwn(SATCollection.categories, collectionCategory)) {
      try {
        answerReviewSync = new SATQuestionSync({
          namespace: SATAnswerReview.namespace,
          ui: false,
          onChange: next => {
            answerReviewState = next;
            if (route === "pending" || route.startsWith(answerReviewPrefix)) render();
            else refreshAnswerReview();
          },
          onStatus: () => {
            if (route.startsWith(answerReviewPrefix) && screen.querySelector(".saved-question-waiting")) render();
            else refreshAnswerReview();
          }
        });
        answerReviewState = answerReviewSync.load();
      } catch (error) {
        answerReviewSync = null;
        console.warn("暂时无法读取核对记录", error.message);
      }
    }
    await progressSync.prepare();
    state = loadState();
    extendSavedSets();
    readRoute();
    window.addEventListener("hashchange", () => readRoute(true));
    progressSync.init().catch(error => console.warn("账号同步初始化未完成", error.message));
    collectionSync?.init().catch(error => console.warn("收录同步初始化未完成", error.message));
    answerReviewSync?.init().catch(error => console.warn("核对记录同步初始化未完成", error.message));
  } catch (error) {
    console.error(error);
    screen.innerHTML = '<div class="card stack"><h2>题库暂时无法加载</h2><p>请刷新页面后再试。</p></div>';
  } finally {
    screen.removeAttribute("aria-busy");
  }
}

initialize();
