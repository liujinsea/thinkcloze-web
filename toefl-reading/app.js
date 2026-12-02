const monthSelect = document.querySelector('#month');
const editionSelect = document.querySelector('#edition');
const questionSelect = document.querySelector('#question');
const passage = document.querySelector('#passage');
const progress = document.querySelector('#progress');
const form = document.querySelector('#practice-form');
const submit = document.querySelector('#submit');
const reset = document.querySelector('#reset');
const results = document.querySelector('#results');
const score = document.querySelector('#score');
const answerList = document.querySelector('#answer-list');
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const chooseBank = document.querySelector('#choose-bank');
const bankFile = document.querySelector('#bank-file');
const status = document.querySelector('#load-status');
const layout = document.querySelector('#practice-layout');

const attempts = new Map();
let questions = [];
let index = 0;

function setOptions(select, values, label, selected) {
  select.replaceChildren(...values.map(value => new Option(label(value), value)));
  select.value = selected;
}

function monthOf(question) {
  return question.date.slice(0, 7);
}

function editionOf(question) {
  return question.date + (question.form ? ' ' + question.form + ' 卷' : ' · 未标卷别');
}

function rangeOf(question) {
  return 'Module ' + question.module + ' · Q' + question.questionStart + '–' +
    (question.questionStart + question.answers.length - 1);
}

function updateProgress(attempt, question) {
  const completed = attempt.values.filter((value, i) => value.length === question.answers[i].length);
  progress.textContent = '已填 ' + completed.length + ' / ' + question.answers.length + ' 空';
  submit.disabled = attempt.submitted || attempt.values.every(value => value.length === 0);
  reset.disabled = !attempt.submitted && attempt.values.every(value => value.length === 0);
}

function renderPassage(question, attempt) {
  const content = document.createDocumentFragment();
  if (question.title) {
    const title = document.createElement('h3');
    title.textContent = question.title;
    content.append(title);
  }
  let blankIndex = 0;
  const feedback = [];
  for (const text of question.text.split(/\n+/)) {
    const paragraph = document.createElement('p');
    const segments = text.split('{}');
    for (let i = 0; i < segments.length - 1; i++) {
      const answer = question.answers[blankIndex];
      const prefix = segments[i].match(/[A-Za-z'’\-]+$/)?.[0] ?? '';
      const following = segments[i + 1].match(/^[^\s]+/)?.[0] ?? '';
      const suffix = following.match(/^[A-Za-z]+/)?.[0] ?? '';
      const position = blankIndex;
      const response = attempt.values[position];
      const correct = response.toLowerCase() === answer.toLowerCase();
      const word = document.createElement('span');
      const blank = document.createElement('span');
      word.className = 'cloze-word';
      blank.className = 'blank';
      if (attempt.submitted) {
        blank.classList.add(correct ? 'is-correct' : 'is-missed');
        blank.textContent = answer;
        feedback.push({ word: prefix + answer + suffix, response, correct });
      } else {
        const input = document.createElement('input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.setAttribute('autocapitalize', 'off');
        input.spellcheck = false;
        input.maxLength = answer.length;
        input.value = response;
        input.setAttribute('aria-label', 'Blank ' + (question.questionStart + position) +
          (prefix ? ', starts with ' + prefix : '') + ', ' + answer.length + ' missing letters');
        const captureValue = event => {
          if (event.isComposing) return;
          const letters = input.value.replace(/[^A-Za-z]/g, '');
          if (input.value !== letters) input.value = letters;
          attempt.values[position] = letters;
          updateProgress(attempt, question);
        };
        input.addEventListener('input', captureValue);
        input.addEventListener('compositionend', captureValue);
        blank.style.setProperty('--letters', answer.length);
        blank.append(input);
      }
      paragraph.append(segments[i].slice(0, segments[i].length - prefix.length));
      word.append(prefix, blank, following);
      paragraph.append(word);
      segments[i + 1] = segments[i + 1].slice(following.length);
      blankIndex++;
    }
    paragraph.append(segments.at(-1));
    content.append(paragraph);
  }
  passage.replaceChildren(content);
  if (attempt.submitted) {
    const totalCorrect = feedback.filter(item => item.correct).length;
    score.textContent = '答对 ' + totalCorrect + ' / ' + feedback.length + ' 空';
    answerList.start = question.questionStart;
    answerList.replaceChildren(...feedback.map(item => {
      const row = document.createElement('li');
      const word = document.createElement('strong');
      const note = document.createElement('span');
      word.lang = 'en';
      word.textContent = item.word;
      note.textContent = item.correct ? ' · 正确' : ' · ' + (item.response ? '填写：' + item.response : '未作答');
      note.classList.toggle('missed-note', !item.correct);
      row.append(word, note);
      return row;
    }));
  }
  results.hidden = !attempt.submitted;
  updateProgress(attempt, question);
}

function activeAttempt(question) {
  if (!attempts.has(question.id)) {
    attempts.set(question.id, { values: question.answers.map(() => ''), submitted: false });
  }
  return attempts.get(question.id);
}

function showQuestion(nextIndex, historyAction) {
  index = nextIndex;
  const question = questions[index];
  const month = monthOf(question);
  const edition = editionOf(question);
  monthSelect.value = month;
  const editions = [...new Set(questions.filter(item => monthOf(item) === month).map(editionOf))];
  setOptions(editionSelect, editions, value => value, edition);
  const related = questions.filter(item => editionOf(item) === edition);
  setOptions(questionSelect, related.map(item => item.id),
    id => rangeOf(related.find(item => item.id === id)), question.id);
  document.querySelector('#exercise-meta').textContent = edition + ' · ' + rangeOf(question);
  document.querySelector('#position').textContent = (index + 1) + ' / ' + questions.length + ' 篇';
  previous.disabled = index === 0;
  next.disabled = index === questions.length - 1;
  renderPassage(question, activeAttempt(question));
  if (historyAction) {
    const url = new URL(location.href);
    url.searchParams.set('set', question.id);
    history[historyAction](null, '', url);
  }
}

function indexFromUrl() {
  const id = new URLSearchParams(location.search).get('set');
  return Math.max(questions.findIndex(question => question.id === id), 0);
}

monthSelect.addEventListener('change', () => {
  showQuestion(questions.findIndex(item => monthOf(item) === monthSelect.value), 'pushState');
});

editionSelect.addEventListener('change', () => {
  showQuestion(questions.findIndex(item => editionOf(item) === editionSelect.value), 'pushState');
});

questionSelect.addEventListener('change', () => {
  showQuestion(questions.findIndex(item => item.id === questionSelect.value), 'pushState');
});

previous.addEventListener('click', () => showQuestion(index - 1, 'pushState'));
next.addEventListener('click', () => showQuestion(index + 1, 'pushState'));
window.addEventListener('popstate', () => {
  if (questions.length) showQuestion(indexFromUrl());
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (submit.disabled) return;
  const question = questions[index];
  const attempt = activeAttempt(question);
  attempt.submitted = true;
  renderPassage(question, attempt);
  score.focus();
});

reset.addEventListener('click', () => {
  const question = questions[index];
  attempts.delete(question.id);
  renderPassage(question, activeAttempt(question));
  passage.querySelector('input').focus();
});

function isValidBank(bank) {
  if (!Array.isArray(bank) || bank.length === 0) return false;
  const ids = new Set();
  return bank.every(question => {
    if (!question || typeof question.id !== 'string' || !question.id || ids.has(question.id) ||
        typeof question.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(question.date) ||
        typeof question.form !== 'string' || !/^[A-Z]*$/.test(question.form) ||
        !Number.isInteger(question.module) || question.module < 1 ||
        !Number.isInteger(question.questionStart) || question.questionStart < 1 ||
        typeof question.title !== 'string' || typeof question.text !== 'string' ||
        !Array.isArray(question.answers) || question.answers.length === 0 ||
        question.text.split('{}').length !== question.answers.length + 1 ||
        !question.answers.every(answer => typeof answer === 'string' && /^[A-Za-z]+$/.test(answer))) {
      return false;
    }
    ids.add(question.id);
    return true;
  });
}

function showBank(bank) {
  attempts.clear();
  questions = bank.sort((a, b) => b.date.localeCompare(a.date) || a.form.localeCompare(b.form) ||
    a.module - b.module || a.questionStart - b.questionStart);
  const months = [...new Set(questions.map(monthOf))];
  const editionCount = new Set(questions.map(editionOf)).size;
  document.querySelector('#collection-count').textContent = editionCount + ' 套试卷 · ' +
    questions.length + ' 篇填空练习';
  setOptions(monthSelect, months,
    value => value.slice(0, 4) + ' 年 ' + Number(value.slice(5)) + ' 月', months[0]);
  showQuestion(indexFromUrl(), 'replaceState');
  layout.hidden = false;
  chooseBank.textContent = '更换题库文件';
  status.hidden = true;
}

chooseBank.addEventListener('click', () => bankFile.click());
bankFile.addEventListener('change', async () => {
  const file = bankFile.files[0];
  if (!file) return;
  bankFile.value = '';
  chooseBank.disabled = true;
  try {
    const bank = JSON.parse(await file.text());
    if (!isValidBank(bank)) throw new Error('Invalid question bank');
    showBank(bank);
    monthSelect.focus();
  } catch {
    status.textContent = '无法读取题库。请选择有效的 Complete the Words JSON 文件。';
    status.hidden = false;
  } finally {
    chooseBank.disabled = false;
  }
});
