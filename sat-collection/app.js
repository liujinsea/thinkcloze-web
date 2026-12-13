"use strict";

(() => {
  const { categories, items, namespace } = window.SATCollection;
  const list = document.getElementById("collection-list");
  const controls = document.getElementById("collection-controls");
  const filter = document.getElementById("collection-filter");
  const count = document.getElementById("collection-count");
  const title = document.getElementById("collection-title");
  const message = document.getElementById("collection-message");
  const banks = new Map();
  let state;
  let sync;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function loadBank(category) {
    if (!banks.has(category)) {
      const bank = fetch(`/${category}/questions.json`)
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        })
        .then(questions => new Map(questions.map(question => [question.id, question])))
        .catch(() => new Map());
      banks.set(category, bank);
    }
    return banks.get(category);
  }

  function removeItem(item) {
    const buttons = [...list.querySelectorAll("[data-remove-key]")];
    const index = buttons.findIndex(button => button.dataset.removeKey === item.key);
    const nextKey = (buttons[index + 1] || buttons[index - 1])?.dataset.removeKey;
    try {
      state = sync.change(data => { delete data.favorites[item.key]; });
      render(nextKey ?? null);
      message.textContent = `已移除 ${categories[item.category]} ${item.id}`;
    } catch {
      message.textContent = "暂时无法移除，请刷新页面再试。";
    }
  }

  function renderItem(item) {
    const row = element("li", "", "item row collection-item");
    const summary = element("div", "", "collection-item-summary");
    summary.append(element("strong", item.id));
    loadBank(item.category).then(bank => {
      const question = bank.get(item.id);
      if (!question) {
        summary.append(element("p", "题目信息暂不可用。", "muted"));
        return;
      }
      if (question.source) summary.append(element("p", question.source, "muted"));
      const content = String(question.passage || question.prompt || "").replace(/\s+/g, " ").trim();
      const preview = content.length > 140 ? `${content.slice(0, 140).trimEnd()}…` : content;
      if (preview) {
        const text = element("p", preview, "collection-preview");
        text.lang = "en";
        summary.append(text);
      }
    });
    const link = element("a", "查看原题与解析", "btn");
    link.href = `/${item.category}/#collected-${item.id}`;
    link.setAttribute("aria-label", `查看 ${categories[item.category]} ${item.id} 原题与解析`);
    const remove = element("button", "移除", "btn");
    remove.type = "button";
    remove.dataset.removeKey = item.key;
    remove.setAttribute("aria-label", `移除 ${categories[item.category]} ${item.id}`);
    remove.addEventListener("click", () => removeItem(item));
    const actions = element("div", "", "actions");
    actions.append(link, remove);
    row.append(summary, actions);
    return row;
  }

  function render(focusKey) {
    const entries = items(state);
    controls.hidden = !entries.length;
    count.textContent = `${entries.length} 题`;
    const selected = filter.value;
    const content = document.createDocumentFragment();
    for (const [category, name] of Object.entries(categories)) {
      if (selected && selected !== category) continue;
      const group = entries.filter(item => item.category === category).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
      if (!group.length) continue;
      const section = element("section", "", "collection-group");
      const heading = element("h3", `${name} `);
      heading.id = `collection-${category}`;
      heading.append(element("span", `${group.length} 题`, "count"));
      section.setAttribute("aria-labelledby", heading.id);
      const rows = element("ul", "", "items collection-rows");
      rows.append(...group.map(renderItem));
      section.append(heading, rows);
      content.append(section);
    }
    if (!content.childElementCount) {
      if (entries.length) content.append(element("p", "该题型还没有收录题目。"));
      else {
        filter.value = "";
        const empty = element("div", "", "stack");
        empty.append(element("p", "还没有收录题目。练完一道题后，点答案解析区的「收录」。"));
        const link = element("a", "去做 SAT 练习", "btn primary");
        link.href = "/sat-practice/";
        empty.append(link);
        content.append(empty);
      }
    }
    list.replaceChildren(content);
    if (focusKey !== undefined) {
      const next = [...list.querySelectorAll("[data-remove-key]")].find(button => button.dataset.removeKey === focusKey);
      (next || title).focus();
    }
  }

  async function initialize() {
    for (const [category, name] of Object.entries(categories)) filter.add(new Option(name, category));
    filter.addEventListener("change", () => {
      message.textContent = "";
      render();
    });
    try {
      sync = new window.SATQuestionSync({
        namespace,
        onChange(next, details) {
          const focusKey = document.activeElement?.dataset?.removeKey;
          if (details?.accountChanged) {
            filter.value = "";
            message.textContent = "";
          }
          state = next;
          render(focusKey);
        }
      });
      await sync.prepare();
      state = sync.load();
      render();
      sync.init().catch(error => sync.fail(error));
    } catch {
      list.replaceChildren(element("p", "暂时无法读取收录记录，请刷新页面再试。"));
    } finally {
      list.removeAttribute("aria-busy");
    }
  }

  initialize();
})();
