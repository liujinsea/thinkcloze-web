"use strict";

window.SATCollection = (() => {
  const categories = Object.freeze({
    "sat-context": "语境词汇题",
    "sat-inference": "推断题",
    "sat-central-ideas": "中心思想与细节题",
    "sat-sentence-function": "句子功能题",
    "sat-text-purpose": "文本目的题",
    "sat-text-structure": "文本结构题",
    "sat-cross-text-connections": "双篇互连题",
    "sat-text-evidence": "文本证据题",
    "sat-quantitative-evidence": "图表与定量证据题",
    "sat-standard-english": "标准英语规范",
    "sat-transitions": "逻辑词",
    "sat-rhetorical-synthesis": "修辞综合"
  });

  function key(category, id) {
    return Object.hasOwn(categories, category) && /^Q[0-9]+$/.test(id) ? `${category}/${id}` : "";
  }

  function items(state) {
    return Object.entries(state.favorites).flatMap(([savedKey, saved]) => {
      const [category, id] = savedKey.split("/");
      return saved && key(category, id) === savedKey ? [{ key: savedKey, category, id }] : [];
    });
  }

  return Object.freeze({ namespace: "thinkcloze_sat_collection_v1", categories, key, items });
})();
