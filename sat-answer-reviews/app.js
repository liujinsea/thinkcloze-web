"use strict";

(() => {
  const reviews = window.SATAnswerReview;
  const { categories } = window.SATCollection;
  const list = document.getElementById("answer-review-list");
  const count = document.getElementById("answer-review-count");
  const exportButton = document.getElementById("answer-review-export");
  const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
  let records = [];

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function detail(label, text) {
    const entry = element("div");
    entry.append(element("dt", label), element("dd", text));
    return entry;
  }

  function answer(letter, text, missing) {
    return letter ? [letter, text].filter(Boolean).join(" · ") : missing;
  }

  function renderRecord(record) {
    const row = element("li", "", "item stack answer-review-item");
    const heading = element("div", "", "row spread");
    const category = categories[record.category];
    const link = element("a", "查看与修改", "btn");
    link.href = `/${record.category}/#answer-review-${record.id}`;
    link.setAttribute("aria-label", `查看与修改 ${category} ${record.id} 的核对记录`);
    heading.append(element("h3", `${category} ${record.id}`), link);
    row.append(heading);
    if (record.source) row.append(element("p", record.source, "muted"));

    const fields = element("dl", "", "answer-review-fields");
    fields.append(
      detail("我的记录", answer(record.answer, record.answerText, "暂无法确认")),
      detail("记录时的题库参考", answer(record.referenceAnswer, record.referenceText, "暂无参考答案")),
      detail("核对方式", reviews.labels[record.basis])
    );
    if (record.note) fields.append(detail("依据或补充资料", record.note));
    row.append(fields);
    if (record.updatedAt) {
      const date = new Date(record.updatedAt);
      if (!Number.isNaN(date.valueOf())) {
        const time = element("time", dateFormat.format(date), "muted");
        time.dateTime = date.toISOString();
        row.append(time);
      }
    }
    return row;
  }

  function render(state) {
    records = reviews.items(state).sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "") || a.key.localeCompare(b.key));
    count.textContent = `${records.length} 题`;
    exportButton.hidden = records.length === 0;
    if (records.length) {
      const rows = element("ul", "", "items answer-review-rows");
      rows.append(...records.map(renderRecord));
      list.replaceChildren(rows);
      return;
    }
    const empty = element("div", "", "stack");
    const link = element("a", "去 SAT 练习", "btn primary");
    link.href = "/sat-practice/";
    empty.append(element("p", "还没有核对记录。有新线索时，可在「待人工核对」的题目下点「补充核对结果」。这里只保存你自己补充的记录。"), link);
    list.replaceChildren(empty);
  }

  exportButton.addEventListener("click", () => {
    if (!records.length) return;
    const payload = {
      format: "thinkcloze.sat-answer-reviews",
      version: 1,
      exportedAt: new Date().toISOString(),
      records: records.map(({ category, id, source, answer, answerText, basis, note, referenceAnswer, referenceText, updatedAt }) => ({
        category, id, source, answer, answerText, basis, note, referenceAnswer, referenceText, updatedAt
      }))
    };
    const objectUrl = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2) + "\n"], { type: "application/json" }));
    const download = document.createElement("a");
    download.href = objectUrl;
    download.download = "SAT答案核对记录.json";
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  });

  async function initialize() {
    try {
      const sync = new window.SATQuestionSync({ namespace: reviews.namespace, onChange: render });
      await sync.prepare();
      render(sync.load());
      sync.init().catch(error => sync.fail(error));
    } catch {
      list.replaceChildren(element("p", "暂时无法读取核对记录，请刷新页面再试。"));
    } finally {
      list.removeAttribute("aria-busy");
    }
  }

  initialize();
})();
