"use strict";

window.SATAnswerReview = (() => {
  const labels = Object.freeze({ choice: "直接选择", key: "同卷答案表", judgment: "按题文判断", unresolved: "暂无法确认" });
  const namespace = "thinkcloze_sat_answer_reviews_v1";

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

  function record(question, answer, previous) {
    const referenceAnswer = question.pendingReview?.suggestedAnswer || question.answer || "";
    return {
      answer,
      answerText: question.options["ABCD".indexOf(answer)].text,
      basis: "choice",
      note: previous?.note || "",
      source: question.source || "",
      referenceAnswer,
      referenceText: referenceAnswer ? question.options["ABCD".indexOf(referenceAnswer)]?.text || "" : "",
      updatedAt: new Date().toISOString()
    };
  }

  return Object.freeze({ namespace, labels, items, record });
})();
