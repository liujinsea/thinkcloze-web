"use strict";

window.SATOptionElimination = (() => {
  const prefix = "thinkcloze.sat-option-elimination.v1:";
  const temporary = new Map();

  function read(key) {
    if (temporary.has(key)) return temporary.get(key);
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(key) || "null"); }
    catch { /* The tool remains available in this page if tab storage is blocked. */ }
    const state = {
      open: saved?.open === true,
      excluded: new Set(Array.isArray(saved?.letters) ? saved.letters.filter(letter => typeof letter === "string" && /^[ABCD]$/.test(letter)) : [])
    };
    temporary.set(key, state);
    return state;
  }

  function save(key, state) {
    try {
      if (state.open || state.excluded.size) {
        sessionStorage.setItem(key, JSON.stringify({ open: state.open, letters: [...state.excluded] }));
      } else sessionStorage.removeItem(key);
    } catch { /* The in-memory copy still preserves the current page state. */ }
  }

  function button(className, text) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = className;
    element.textContent = text;
    return element;
  }

  function decorate(screen, { category, roundId, questionId, answered }) {
    const options = screen.querySelector(".options");
    if (!options || !roundId || !questionId) return;
    const answers = [...options.querySelectorAll(".option-row > .answer[data-action=answer]")];
    if (answers.length !== 4 || answers.some(answer => !/^[ABCD]$/.test(answer.dataset.letter))) return;
    const key = prefix + JSON.stringify([category, roundId, questionId]);
    const state = read(key);

    if (answered) {
      for (const answer of answers) answer.toggleAttribute("data-eliminated", state.excluded.has(answer.dataset.letter));
      return;
    }

    const toolbar = document.createElement("div");
    toolbar.className = "row sat-option-elimination";
    const mode = button("btn sat-option-elimination-mode", "排除选项");
    const status = document.createElement("span");
    status.className = "muted";
    status.setAttribute("role", "status");
    toolbar.append(mode, status);
    options.before(toolbar);

    const choices = answers.map(answer => {
      const letter = answer.dataset.letter;
      const line = document.createElement("div");
      line.className = "sat-option-choice";
      const control = button("btn sat-option-elimination-choice", "排除");
      control.dataset.eliminateLetter = letter;
      answer.before(line);
      line.append(answer, control);
      control.addEventListener("click", () => {
        if (state.excluded.has(letter)) state.excluded.delete(letter);
        else state.excluded.add(letter);
        save(key, state);
        update();
      });
      return { answer, control, letter };
    });

    function update() {
      mode.setAttribute("aria-pressed", String(state.open));
      status.textContent = state.excluded.size ? `已排除 ${[...state.excluded].sort().join("、")}` : "";
      for (const { answer, control, letter } of choices) {
        const excluded = state.excluded.has(letter);
        answer.disabled = excluded;
        answer.toggleAttribute("data-eliminated", excluded);
        const verb = excluded ? "恢复" : "排除";
        control.hidden = !state.open;
        control.textContent = verb;
        control.setAttribute("aria-label", `${verb}选项 ${letter}`);
      }
    }

    mode.addEventListener("click", () => {
      state.open = !state.open;
      save(key, state);
      update();
    });
    update();
  }

  function clear() {
    temporary.clear();
    try {
      for (let index = sessionStorage.length - 1; index >= 0; index--) {
        const key = sessionStorage.key(index);
        if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
      }
    } catch { /* An unavailable store has no marks to clear. */ }
  }

  return Object.freeze({ decorate, clear });
})();
