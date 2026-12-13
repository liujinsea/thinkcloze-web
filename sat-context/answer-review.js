"use strict";

window.SATAnswerReview = (() => {
  const labels = Object.freeze({ key: "同卷答案表", judgment: "按题文判断", unresolved: "暂无法确认" });
  const namespace = "thinkcloze_sat_answer_reviews_v1";
  const limit = 500;

  function items(state) {
    return Object.entries(state.words).flatMap(([key, record]) => {
      const [category, id] = key.split("/");
      if (SATCollection.key(category, id) !== key || !record || !Object.hasOwn(labels, record.basis)) return [];
      const { answer, basis, note, source, answerText, referenceAnswer, referenceText, updatedAt } = record;
      if (basis === "unresolved" ? answer !== "" : !/^[ABCD]$/.test(answer)) return [];
      const fields = { answer, basis, note, source, answerText, referenceAnswer, referenceText, updatedAt };
      if (Object.values(fields).some(value => typeof value !== "string")) return [];
      return [{ key, category, id, ...fields }];
    });
  }

  function open(question, saved, save) {
    const dialog = document.createElement("dialog");
    dialog.className = "sync-dialog answer-review-dialog";
    dialog.setAttribute("aria-labelledby", "answer-review-heading");
    dialog.innerHTML = `<form class="stack">
      <h2 id="answer-review-heading">提交核对结果</h2>
      <p class="muted" data-review-source></p>
      <div class="sync-field">
        <label for="review-basis">你是怎么确认的</label>
        <select id="review-basis" name="basis" required autofocus>
          <option value="">请选择</option>
          <option value="key">有同卷答案表</option>
          <option value="judgment">按题文判断</option>
          <option value="unresolved">暂无法确认</option>
        </select>
      </div>
      <div class="sync-field" data-answer-choice>
        <label for="review-answer">你确认的选项</label>
        <select id="review-answer" name="answer">
          <option value="">请选择 A–D</option>
        </select>
      </div>
      <div class="sync-field">
        <label for="review-note">资料位置或判断理由（选填）</label>
        <textarea id="review-note" name="note" rows="3" maxlength="500" placeholder="例如同一套卷的答案页码，或支持该选项的一处题文"></textarea>
      </div>
      <p class="muted">提交后保存在「我的核对记录」。全站答案和计分仍以题库为准。</p>
      <p class="sync-message muted" role="status"></p>
      <div class="actions">
        <button type="submit" class="btn primary">保存核对结果</button>
        <button type="button" class="btn" data-cancel>取消</button>
      </div>
    </form>`;
    const form = dialog.querySelector("form");
    const answer = form.elements.answer;
    const basis = form.elements.basis;
    const note = form.elements.note;
    const suggested = question.pendingReview?.suggestedAnswer || question.answer;
    const referenceAnswer = /^[ABCD]$/.test(suggested || "") ? suggested : "";
    const referenceText = question.options["ABCD".indexOf(referenceAnswer || " ")]?.text || "";
    dialog.querySelector("[data-review-source]").textContent = `${question.id} · ${question.source}`;
    question.options.forEach((option, i) => {
      const letter = "ABCD"[i];
      answer.add(new Option(`${letter} · ${option.text}`, letter));
    });
    basis.value = saved?.basis || "";
    answer.value = saved?.answer || "";
    note.value = saved?.note || "";

    function updateAnswerField() {
      const unresolved = basis.value === "unresolved";
      answer.required = !unresolved;
      answer.disabled = unresolved;
      form.querySelector("[data-answer-choice]").hidden = unresolved;
    }

    basis.addEventListener("change", updateAnswerField);
    updateAnswerField();
    dialog.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (!Object.hasOwn(labels, basis.value) || (basis.value !== "unresolved" && !/^[ABCD]$/.test(answer.value))) return;
      const chosen = basis.value === "unresolved" ? "" : answer.value;
      try {
        save({
          answer: chosen, answerText: question.options["ABCD".indexOf(chosen || " ")]?.text || "",
          basis: basis.value, note: note.value.trim().slice(0, limit), source: question.source || "",
          referenceAnswer, referenceText, updatedAt: new Date().toISOString()
        });
        dialog.close();
      } catch (error) {
        form.querySelector('[role="status"]').textContent = error.message || "暂时无法保存，请重试。";
      }
    });
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  return Object.freeze({ namespace, labels, items, open });
})();
