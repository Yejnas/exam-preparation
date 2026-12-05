let examsList = [];
let currentExam = null;
let currentQuestions = [];
let currentIndex = 0;
let score = 0;
let mistakes = [];
let currentGroupId = null;

// Инициализация
document.addEventListener("DOMContentLoaded", async () => {
  const res = await fetch("data/exams.json");
  examsList = await res.json();
  renderExamsList();
});

function showScreen(screenId) {
  ["screen-exams", "screen-modes", "screen-quiz", "screen-result"].forEach(id => {
    document.getElementById(id).classList.add("hidden");
  });
  document.getElementById(screenId).classList.remove("hidden");
  document.getElementById("back-btn").classList.toggle("hidden", screenId === "screen-exams");
}

document.getElementById("back-btn").onclick = () => showScreen("screen-exams");

// 1. Рендер списка экзаменов
function renderExamsList() {
  const container = document.getElementById("screen-exams");
  container.innerHTML = examsList.map(exam => `
    <div class="card exam-card" onclick="selectExam('${exam.id}')">
      <h3>${exam.title}</h3>
      <p class="muted">${exam.description}</p>
    </div>
  `).join("");
  showScreen("screen-exams");
}

// 2. Загрузка выбранного экзамена и расчет групп
async function selectExam(examId) {
  const meta = examsList.find(e => e.id === examId);
  const res = await fetch(meta.file);
  const data = await res.json();
  currentExam = { ...meta, ...data };

  const total = currentExam.questions.length;
  document.getElementById("selected-exam-title").textContent = currentExam.title;
  document.getElementById("selected-exam-stats").textContent = `Всего вопросов в базе: ${total}`;

  renderGroups(currentExam.questions);
  showScreen("screen-modes");
}

// Умное разбиение на группы
function calculateGroups(questions) {
  const total = questions.length;
  if (total <= 15) return [{ index: 1, title: "Группа 1", items: questions }];

  let numGroups;
  if (total <= 40) {
    // Например, 30 вопросов -> 2 группы по 15
    numGroups = 2;
  } else {
    // Целимся в ~25 вопросов на группу (в диапазоне 20-30)
    numGroups = Math.round(total / 25);
  }

  const baseSize = Math.floor(total / numGroups);
  const remainder = total % numGroups;
  const groups = [];
  let start = 0;

  for (let i = 0; i < numGroups; i++) {
    const size = baseSize + (i < remainder ? 1 : 0);
    groups.push({
      index: i + 1,
      title: `Группа ${i + 1}`,
      range: `${start + 1}–${start + size}`,
      items: questions.slice(start, start + size)
    });
    start += size;
  }
  return groups;
}

function renderGroups(questions) {
  const groups = calculateGroups(questions);
  const container = document.getElementById("groups-list");
  const desc = document.getElementById("groups-description");

  desc.textContent = `Вопросы автоматически разбиты на ${groups.length} групп(ы) по ~${groups[0].items.length} вопросов:`;

  const savedProgress = JSON.parse(localStorage.getItem(`progress_${currentExam.id}`) || "{}");

  container.innerHTML = groups.map(g => {
    const bestScore = savedProgress[g.index];
    const statusText = bestScore !== undefined ? `Лучший: ${bestScore}%` : "Не пройдено";
    return `
      <button class="group-btn ${bestScore >= 80 ? 'done' : ''}" onclick="startGroup(${g.index})">
        <strong>${g.title}</strong> (${g.range})<br/>
        <small class="muted">${statusText}</small>
      </button>
    `;
  }).join("");
}

// Перемешивание массива (алгоритм Фишера-Йейтса)
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Запуск всего экзамена
document.getElementById("btn-mode-all").onclick = () => {
  currentGroupId = null;
  const shouldShuffle = document.getElementById("shuffle-questions").checked;
  const qs = shouldShuffle ? shuffle(currentExam.questions) : [...currentExam.questions];
  startQuiz(qs);
};

// Запуск конкретной группы
function startGroup(groupIndex) {
  currentGroupId = groupIndex;
  const groups = calculateGroups(currentExam.questions);
  const group = groups.find(g => g.index === groupIndex);
  startQuiz(shuffle(group.items));
}

// 3. Логика прохождения теста
function startQuiz(questionsList) {
  currentQuestions = questionsList;
  currentIndex = 0;
  score = 0;
  mistakes = [];
  showScreen("screen-quiz");
  renderQuestion();
}

function renderQuestion() {
  const q = currentQuestions[currentIndex];
  const total = currentQuestions.length;

  document.getElementById("quiz-progress").textContent = `Вопрос ${currentIndex + 1} из ${total}`;
  document.getElementById("quiz-score").textContent = `Верно: ${score}`;
  document.getElementById("progress-fill").style.width = `${(currentIndex / total) * 100}%`;
  document.getElementById("question-text").textContent = q.question;
  document.getElementById("btn-next").classList.add("hidden");

  // Первый вариант в JSON всегда правильный -> помечаем его перед перемешиванием
  const preparedOptions = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === 0
  }));

  const shuffledOptions = shuffle(preparedOptions);
  const optionsList = document.getElementById("options-list");
  optionsList.innerHTML = "";

  shuffledOptions.forEach(opt => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = opt.text;
    btn.onclick = () => handleAnswer(btn, opt.isCorrect, shuffledOptions, q);
    optionsList.appendChild(btn);
  });
}

function handleAnswer(selectedBtn, isCorrect, allOptions, questionObj) {
  const buttons = document.querySelectorAll(".option-btn");
  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    if (allOptions[idx].isCorrect) {
      btn.classList.add("correct");
    }
  });

  if (isCorrect) {
    score++;
    document.getElementById("quiz-score").textContent = `Верно: ${score}`;
  } else {
    selectedBtn.classList.add("wrong");
    mistakes.push(questionObj);
  }

  document.getElementById("btn-next").classList.remove("hidden");
}

document.getElementById("btn-next").onclick = () => {
  currentIndex++;
  if (currentIndex < currentQuestions.length) {
    renderQuestion();
  } else {
    finishQuiz();
  }
};

document.getElementById("btn-quit-quiz").onclick = finishQuiz;

// 4. Итоги
function finishQuiz() {
  const answeredCount = currentIndex === currentQuestions.length ? currentQuestions.length : currentIndex + 1;
  const percent = Math.round((score / currentQuestions.length) * 100);

  document.getElementById("result-percentage").textContent = `${percent}%`;
  document.getElementById("result-summary").textContent =
    `Правильных ответов: ${score} из ${currentQuestions.length}`;

  // Сохраняем лучший результат для группы в localStorage
  if (currentGroupId !== null) {
    const key = `progress_${currentExam.id}`;
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    if (!saved[currentGroupId] || percent > saved[currentGroupId]) {
      saved[currentGroupId] = percent;
      localStorage.setItem(key, JSON.stringify(saved));
    }
  }

  const retryMistakesBtn = document.getElementById("btn-retry-mistakes");
  retryMistakesBtn.classList.toggle("hidden", mistakes.length === 0);
  retryMistakesBtn.textContent = `Повторить ошибки (${mistakes.length})`;
  retryMistakesBtn.onclick = () => startQuiz(shuffle(mistakes));

  document.getElementById("btn-retry-same").onclick = () => startQuiz(shuffle(currentQuestions));
  document.getElementById("btn-back-modes").onclick = () => {
    renderGroups(currentExam.questions);
    showScreen("screen-modes");
  };

  showScreen("screen-result");
}