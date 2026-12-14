/* =========================================
   VOCAB AI - PREMIUM JAVASCRIPT
   File: script.js
   Original API and LocalStorage preserved
========================================= */

const $ = (selector) => document.querySelector(selector);

const STORAGE_KEY = "vocabAIData";
const LEGACY_KEY = "wordBank";
const THEME_KEY = "vocabAITheme";

const todayKey = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};

/* =========================================
   DOM ELEMENTS
========================================= */

const wordInput = $("#wordInput");
const searchBtn = $("#searchBtn");
const loading = $("#loading");
const resultBox = $("#resultBox");
const wordTitle = $("#wordTitle");
const saveBtn = $("#saveBtn");
const wordMeaning = $("#wordMeaning");
const wordExample = $("#wordExample");
const wordSynonyms = $("#wordSynonyms");
const wordAntonyms = $("#wordAntonyms");

const quizBox = $("#quizBox");
const quizQuestion = $("#quizQuestion");
const quizAnswer = $("#quizAnswer");
const checkQuizBtn = $("#checkQuiz");
const quizResult = $("#quizResult");

const wordList = $("#wordList");

/* =========================================
   DEFAULT DATA AND MIGRATION
========================================= */

function loadData() {
  let stored = null;

  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (error) {
    console.warn("Could not read learning data:", error);
  }

  if (stored && Array.isArray(stored.words)) {
    return {
      words: stored.words.map(normalizeWord),
      goal: Number(stored.goal) || 5,
      activity: stored.activity || {},
      quiz: {
        attempts: Number(stored.quiz?.attempts) || 0,
        correct: Number(stored.quiz?.correct) || 0,
      },
      revisionCompleted: Number(stored.revisionCompleted) || 0,
    };
  }

  let oldWords = [];

  try {
    oldWords = JSON.parse(localStorage.getItem(LEGACY_KEY)) || [];
  } catch (_) {
    oldWords = [];
  }

  return {
    words: oldWords.map((item) => {
      if (typeof item === "string") {
        return normalizeWord({
          word: item,
          createdAt: new Date().toISOString(),
          nextReview: new Date().toISOString(),
        });
      }

      return normalizeWord(item);
    }),
    goal: 5,
    activity: {},
    quiz: { attempts: 0, correct: 0 },
    revisionCompleted: 0,
  };
}

function normalizeWord(item) {
  return {
    word: String(item.word || ""),
    meaning: item.meaning || "",
    example: item.example || "",
    synonyms: Array.isArray(item.synonyms) ? item.synonyms : [],
    antonyms: Array.isArray(item.antonyms) ? item.antonyms : [],
    quiz: item.quiz || null,
    createdAt: item.createdAt || new Date().toISOString(),
    lastReviewed: item.lastReviewed || null,
    nextReview: item.nextReview || new Date().toISOString(),
    reviewLevel: Number(item.reviewLevel) || 0,
    reviewCount: Number(item.reviewCount) || 0,
  };
}

let data = loadData();
let currentWord = null;
let flashcardIndex = 0;
let advancedQuestions = [];
let advancedIndex = 0;
let advancedScore = 0;
let advancedAnswered = false;

/* =========================================
   SAVE DATA
========================================= */

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

    // Keep previous Word Bank compatibility.
    localStorage.setItem(
      LEGACY_KEY,
      JSON.stringify(data.words.map((item) => item.word)),
    );
  } catch (error) {
    console.error("Could not save learning data:", error);
    alert("Unable to save data. Your browser storage may be full.");
  }
}

/* =========================================
   GENERAL HELPERS
========================================= */

function titleCase(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function getTodayCount() {
  return Number(data.activity[todayKey()]) || 0;
}

function escapeHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char],
  );
}

function shuffle(array) {
  const result = [...array];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function dueWords() {
  const now = Date.now();

  return data.words.filter((item) => {
    return !item.nextReview || new Date(item.nextReview).getTime() <= now;
  });
}

/* =========================================
   STREAK CALCULATION
========================================= */

function getStreak() {
  const activeDates = Object.keys(data.activity)
    .filter((date) => Number(data.activity[date]) > 0)
    .sort()
    .reverse();

  if (!activeDates.length) return 0;

  const today = new Date(`${todayKey()}T00:00:00`);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const yesterdayKey = [
    yesterday.getFullYear(),
    String(yesterday.getMonth() + 1).padStart(2, "0"),
    String(yesterday.getDate()).padStart(2, "0"),
  ].join("-");

  if (activeDates[0] !== todayKey() && activeDates[0] !== yesterdayKey) {
    return 0;
  }

  let streak = 0;
  const cursor = new Date(`${activeDates[0]}T00:00:00`);

  for (const date of activeDates) {
    const cursorKey = [
      cursor.getFullYear(),
      String(cursor.getMonth() + 1).padStart(2, "0"),
      String(cursor.getDate()).padStart(2, "0"),
    ].join("-");

    if (date !== cursorKey) break;

    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

/* =========================================
   DASHBOARD
========================================= */

function updateDashboard() {
  const total = data.words.length;
  const today = getTodayCount();
  const goal = Number(data.goal) || 5;

  const percent = Math.min(100, Math.round((today / goal) * 100));

  const attempts = data.quiz.attempts || 0;
  const correct = data.quiz.correct || 0;

  const accuracy = attempts ? Math.round((correct / attempts) * 100) : 0;

  $("#totalWords").textContent = total;
  $("#todayWords").textContent = today;
  $("#streakCount").textContent = getStreak();

  $("#quizAccuracy").textContent = `${accuracy}%`;
  $("#quizAttempts").textContent = `${attempts} quiz attempts`;

  $("#goalProgressText").textContent = `${today} / ${goal}`;
  $("#goalPercent").textContent = `${percent}% completed`;
  $("#goalProgressBar").style.width = `${percent}%`;

  $("#goalMessage").textContent =
    today >= goal
      ? "Amazing! You completed today's goal."
      : `${goal - today} more word${goal - today === 1 ? "" : "s"} to reach your goal.`;

  const due = dueWords();

  $("#dueCount").textContent = due.length;

  $("#revisionMessage").textContent = due.length
    ? "A quick revision will strengthen your memory."
    : "You're all caught up. Great work!";

  $("#performanceAttempts").textContent = attempts;
  $("#performanceCorrect").textContent = correct;
  $("#revisionCompleted").textContent = data.revisionCompleted || 0;

  $("#dailyGoal").value = String(goal);

  $("#todayDate").textContent = new Date().toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  $("#wordBankCount").textContent = total;

  renderWordBank($("#wordFilter").value || "");
  renderWeeklyChart();
  renderFlashcard();
}

/* =========================================
   AI WORD SEARCH
========================================= */

async function getWordInfo(word) {
  loading.classList.remove("hidden");
  searchBtn.disabled = true;
  searchBtn.textContent = "Searching...";

  try {
    const response = await fetch("/api/word", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ word }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "API request failed");
    }

    if (
      !result.meaning ||
      !result.example ||
      !result.quiz?.question ||
      !result.quiz?.answer
    ) {
      throw new Error("AI returned incomplete word details. Please try again.");
    }

    return result;
  } catch (error) {
    alert(`Unable to get word details: ${error.message}`);
    return null;
  } finally {
    loading.classList.add("hidden");
    searchBtn.disabled = false;
    searchBtn.innerHTML = "Search <span>→</span>";
  }
}

function showWord(word, details) {
  currentWord = {
    word: titleCase(word),
    meaning: details.meaning,
    example: details.example,
    synonyms: Array.isArray(details.synonyms) ? details.synonyms : [],
    antonyms: Array.isArray(details.antonyms) ? details.antonyms : [],
    quiz: details.quiz,
  };

  wordTitle.textContent = currentWord.word;
  wordMeaning.textContent = currentWord.meaning;
  wordExample.textContent = currentWord.example;
  wordSynonyms.textContent = currentWord.synonyms.join(", ");
  wordAntonyms.textContent = currentWord.antonyms.join(", ");

  resultBox.classList.remove("hidden");
  quizBox.classList.remove("hidden");

  quizQuestion.textContent = details.quiz.question;
  quizAnswer.value = "";
  quizResult.textContent = "";
  quizResult.className = "quiz-result";

  quizBox.dataset.answer = String(details.quiz.answer).trim().toLowerCase();

  resultBox.scrollIntoView({
    behavior: "smooth",
    block: "nearest",
  });
}

async function searchWord() {
  const word = wordInput.value.trim();

  if (!word) {
    alert("Please enter an English word.");
    wordInput.focus();
    return;
  }

  if (word.length > 60) {
    alert("Please enter a word or short phrase.");
    return;
  }

  const details = await getWordInfo(word);

  if (details) {
    showWord(word, details);
  }
}

searchBtn.addEventListener("click", searchWord);

wordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") searchWord();
});

/* =========================================
   SAVE WORD
========================================= */

saveBtn.addEventListener("click", () => {
  if (!currentWord) return;

  const exists = data.words.some(
    (item) => item.word.toLowerCase() === currentWord.word.toLowerCase(),
  );

  if (exists) {
    alert("This word is already in your Word Bank.");
    return;
  }

  const now = new Date().toISOString();

  data.words.unshift({
    ...currentWord,
    createdAt: now,
    lastReviewed: null,
    nextReview: now,
    reviewLevel: 0,
    reviewCount: 0,
  });

  const today = todayKey();

  data.activity[today] = (Number(data.activity[today]) || 0) + 1;

  saveData();
  updateDashboard();

  alert("Word saved successfully!");
});

/* =========================================
   WORD BANK
========================================= */

function renderWordBank(filter = "") {
  wordList.innerHTML = "";

  const filtered = data.words.filter((item) =>
    item.word.toLowerCase().includes(filter.toLowerCase()),
  );

  $("#emptyWordBank").classList.toggle("hidden", filtered.length > 0);

  filtered.forEach((item) => {
    const li = document.createElement("li");

    const main = document.createElement("div");

    const name = document.createElement("strong");
    name.textContent = item.word;

    const meta = document.createElement("small");

    meta.textContent = item.reviewCount
      ? `Reviewed ${item.reviewCount} time(s)`
      : "Ready to learn";

    main.append(name, meta);

    const actions = document.createElement("div");

    const reviewButton = document.createElement("button");
    reviewButton.type = "button";
    reviewButton.textContent = "Review";

    reviewButton.addEventListener("click", () => {
      if (item.meaning) {
        currentWord = item;

        wordTitle.textContent = item.word;
        wordMeaning.textContent = item.meaning;
        wordExample.textContent = item.example || "Not available";
        wordSynonyms.textContent = item.synonyms.join(", ");
        wordAntonyms.textContent = item.antonyms.join(", ");

        resultBox.classList.remove("hidden");
        quizBox.classList.add("hidden");

        resultBox.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      } else {
        wordInput.value = item.word;
        searchWord();
      }
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "×";
    deleteButton.title = "Delete word";
    deleteButton.className = "delete-word";

    deleteButton.addEventListener("click", () => {
      if (!confirm(`Delete "${item.word}" from your Word Bank?`)) {
        return;
      }

      data.words = data.words.filter((word) => word.word !== item.word);

      saveData();
      updateDashboard();
    });

    actions.append(reviewButton, deleteButton);
    li.append(main, actions);
    wordList.appendChild(li);
  });
}

$("#wordFilter").addEventListener("input", (event) => {
  renderWordBank(event.target.value);
});

/* =========================================
   DAILY GOAL
========================================= */

$("#dailyGoal").addEventListener("change", (event) => {
  data.goal = Number(event.target.value) || 5;

  saveData();
  updateDashboard();
});

/* =========================================
   QUICK QUIZ
========================================= */

checkQuizBtn.addEventListener("click", () => {
  if (!currentWord) return;

  const userAnswer = quizAnswer.value.trim().toLowerCase();

  if (!userAnswer) {
    quizResult.textContent = "Please enter your answer first.";
    quizResult.className = "quiz-result error";
    return;
  }

  const answer = String(quizBox.dataset.answer || "")
    .trim()
    .toLowerCase();

  const isCorrect = userAnswer === answer;

  data.quiz.attempts = (data.quiz.attempts || 0) + 1;

  if (isCorrect) {
    data.quiz.correct = (data.quiz.correct || 0) + 1;
  }

  saveData();
  updateDashboard();

  quizResult.textContent = isCorrect
    ? "✓ Correct answer! Great work."
    : `✕ Not quite. Correct answer: ${answer}`;

  quizResult.className = `quiz-result ${isCorrect ? "success" : "error"}`;
});

quizAnswer.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    checkQuizBtn.click();
  }
});

/* =========================================
   PRONUNCIATION
========================================= */

$("#speakBtn").addEventListener("click", () => {
  if (!currentWord || !("speechSynthesis" in window)) {
    alert("Pronunciation is not supported in this browser.");
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(currentWord.word);

  utterance.lang = "en-US";
  window.speechSynthesis.speak(utterance);
});

/* =========================================
   SMART REVISION
========================================= */

function renderRevisionList() {
  const panel = $("#revisionListPanel");
  const list = $("#revisionList");
  const due = dueWords();

  list.innerHTML = "";
  panel.classList.remove("hidden");

  if (!due.length) {
    list.textContent = "No words are due right now. Great job!";
    return;
  }

  due.forEach((item) => {
    const row = document.createElement("div");
    row.className = "revision-item";

    const name = document.createElement("strong");
    name.textContent = item.word;

    const meaning = document.createElement("p");
    meaning.textContent =
      item.meaning || "Search this word to add its meaning.";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-secondary";
    button.textContent = "I revised it";

    button.addEventListener("click", () => {
      completeRevision(item.word);
    });

    row.append(name, meaning, button);
    list.appendChild(row);
  });

  panel.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

function completeRevision(word) {
  const item = data.words.find((entry) => entry.word === word);

  if (!item) return;

  const intervals = [1, 3, 7, 14, 30];

  item.reviewLevel = Math.min(
    (item.reviewLevel || 0) + 1,
    intervals.length - 1,
  );

  item.reviewCount = (item.reviewCount || 0) + 1;
  item.lastReviewed = new Date().toISOString();

  const nextDate = new Date();

  nextDate.setDate(nextDate.getDate() + intervals[item.reviewLevel]);

  item.nextReview = nextDate.toISOString();

  data.revisionCompleted = (data.revisionCompleted || 0) + 1;

  saveData();
  updateDashboard();
  renderRevisionList();
}

$("#startRevisionBtn").addEventListener("click", renderRevisionList);

$("#closeRevisionBtn").addEventListener("click", () => {
  $("#revisionListPanel").classList.add("hidden");
});

/* =========================================
   DARK / LIGHT MODE
========================================= */

function applyTheme(theme) {
  const isLight = theme === "light";

  document.body.classList.toggle("light-theme", isLight);

  $("#themeToggle").textContent = isLight ? "☾ Dark mode" : "☼ Light mode";

  localStorage.setItem(THEME_KEY, theme);
}

const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
applyTheme(savedTheme);

$("#themeToggle").addEventListener("click", () => {
  const isLight = document.body.classList.contains("light-theme");

  applyTheme(isLight ? "dark" : "light");
});

/* =========================================
   WEEKLY LEARNING ANALYTICS
========================================= */

function getLastSevenDays() {
  const days = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date();

    date.setDate(date.getDate() - i);

    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");

    days.push({
      key,
      label: date.toLocaleDateString(undefined, {
        weekday: "short",
      }),
      count: Number(data.activity[key]) || 0,
    });
  }

  return days;
}

function renderWeeklyChart() {
  const chart = $("#weeklyChart");
  const days = getLastSevenDays();

  chart.innerHTML = "";

  const maximum = Math.max(1, ...days.map((day) => day.count));

  days.forEach((day) => {
    const column = document.createElement("div");
    column.className = "chart-day";

    const value = document.createElement("small");
    value.textContent = day.count;

    const wrap = document.createElement("div");
    wrap.className = "chart-bar-wrap";

    const bar = document.createElement("div");
    bar.className = "chart-bar";

    const height = day.count ? Math.max(8, (day.count / maximum) * 100) : 3;

    bar.style.height = `${height}%`;
    bar.title = `${day.count} words learned`;

    wrap.appendChild(bar);

    const label = document.createElement("strong");
    label.textContent = day.label;

    column.append(value, wrap, label);
    chart.appendChild(column);
  });
}

/* =========================================
   INTERACTIVE FLASHCARDS
========================================= */

let flashcardFlipped = false;

function renderFlashcard() {
  const word = data.words[flashcardIndex];

  const wordElement = $("#flashcardWord");
  const labelElement = $("#flashcardLabel");
  const hintElement = $("#flashcardHint");

  if (!word) {
    wordElement.textContent = "Save words to begin";
    labelElement.textContent = "WORD";
    hintElement.textContent = "Your saved vocabulary will appear here.";
    flashcardFlipped = false;
    return;
  }

  flashcardFlipped = false;

  labelElement.textContent = "WORD";
  wordElement.textContent = word.word;
  hintElement.textContent = "Tap Flip card to reveal meaning.";
}

function flipFlashcard() {
  const word = data.words[flashcardIndex];

  if (!word) {
    alert("Save some words in your Word Bank first.");
    return;
  }

  flashcardFlipped = !flashcardFlipped;

  if (flashcardFlipped) {
    $("#flashcardLabel").textContent = "MEANING";
    $("#flashcardWord").textContent = word.meaning || "Meaning not available";

    $("#flashcardHint").textContent =
      word.example || "Keep practising to remember this word.";
  } else {
    $("#flashcardLabel").textContent = "WORD";
    $("#flashcardWord").textContent = word.word;
    $("#flashcardHint").textContent = "Tap Flip card to reveal meaning.";
  }
}

function nextFlashcard() {
  if (!data.words.length) {
    alert("Save some words in your Word Bank first.");
    return;
  }

  flashcardIndex = (flashcardIndex + 1) % data.words.length;

  renderFlashcard();
}

$("#flipCardBtn").addEventListener("click", flipFlashcard);
$("#nextCardBtn").addEventListener("click", nextFlashcard);

$("#flashcard").addEventListener("click", flipFlashcard);

$("#flashcard").addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    flipFlashcard();
  }
});

/* =========================================
   EXPORT WORD BANK
========================================= */

$("#exportWordsBtn").addEventListener("click", () => {
  if (!data.words.length) {
    alert("Your Word Bank is empty.");
    return;
  }

  const backup = {
    app: "VocabAI",
    version: 1,
    exportedAt: new Date().toISOString(),
    words: data.words,
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `vocabAI-backup-${todayKey()}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
});

/* =========================================
   IMPORT WORD BANK
========================================= */

$("#importWordsInput").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];

  if (!file) return;

  try {
    const text = await file.text();
    const imported = JSON.parse(text);

    const importedWords = Array.isArray(imported) ? imported : imported.words;

    if (!Array.isArray(importedWords)) {
      throw new Error("Invalid backup format.");
    }

    const existing = new Set(data.words.map((item) => item.word.toLowerCase()));

    let added = 0;

    importedWords.forEach((item) => {
      if (!item || !item.word) return;

      const normalized = normalizeWord(item);
      const key = normalized.word.toLowerCase();

      if (!key || existing.has(key)) return;

      data.words.push(normalized);
      existing.add(key);
      added++;
    });

    saveData();
    updateDashboard();

    alert(`${added} new word(s) imported successfully.`);
  } catch (error) {
    alert(`Import failed: ${error.message}`);
  } finally {
    event.target.value = "";
  }
});

/* =========================================
   ADVANCED 10-QUESTION QUIZ
========================================= */

function createAdvancedQuestions() {
  const available = data.words.filter(
    (item) => item.meaning && item.meaning.trim(),
  );

  if (available.length < 4) {
    alert(
      "Advanced Quiz ke liye kam se kam 4 words with meanings Word Bank mein save karo.",
    );
    return null;
  }

  const questions = [];

  const shuffled = shuffle(available);

  for (let i = 0; i < 10; i++) {
    const correctWord = shuffled[i % shuffled.length];

    const otherWords = shuffle(
      available.filter((item) => item.word !== correctWord.word),
    ).slice(0, 3);

    const options = shuffle([
      {
        word: correctWord.word,
        meaning: correctWord.meaning,
        correct: true,
      },
      ...otherWords.map((item) => ({
        word: item.word,
        meaning: item.meaning,
        correct: false,
      })),
    ]);

    questions.push({
      word: correctWord.word,
      question: `What is the meaning of "${correctWord.word}"?`,
      options,
    });
  }

  return questions;
}

function startAdvancedQuiz() {
  const questions = createAdvancedQuestions();

  if (!questions) return;

  advancedQuestions = questions;
  advancedIndex = 0;
  advancedScore = 0;
  advancedAnswered = false;

  $("#advancedQuiz").classList.remove("hidden");

  $("#advancedQuiz").scrollIntoView({
    behavior: "smooth",
    block: "center",
  });

  renderAdvancedQuestion();
}

function renderAdvancedQuestion() {
  const question = advancedQuestions[advancedIndex];

  if (!question) {
    showAdvancedResult();
    return;
  }

  advancedAnswered = false;

  $("#advancedQuizProgress").textContent =
    `Question ${advancedIndex + 1} of ${advancedQuestions.length}`;

  $("#advancedQuizScore").textContent = `Score: ${advancedScore}`;

  $("#advancedQuizQuestion").textContent = question.question;

  $("#advancedQuizFeedback").textContent = "";
  $("#advancedQuizFeedback").className = "quiz-result";

  $("#advancedQuizNext").disabled = true;

  $("#advancedQuizNext").textContent =
    advancedIndex === advancedQuestions.length - 1
      ? "View results"
      : "Next question →";

  const optionsContainer = $("#advancedQuizOptions");
  optionsContainer.innerHTML = "";

  question.options.forEach((option) => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "quiz-option";
    button.textContent = option.meaning;

    button.addEventListener("click", () => {
      checkAdvancedAnswer(button, option.correct);
    });

    optionsContainer.appendChild(button);
  });
}

function checkAdvancedAnswer(selectedButton, isCorrect) {
  if (advancedAnswered) return;

  advancedAnswered = true;

  const buttons = [...$("#advancedQuizOptions").querySelectorAll("button")];

  buttons.forEach((button, index) => {
    button.disabled = true;

    if (advancedQuestions[advancedIndex].options[index].correct) {
      button.classList.add("correct");
    }
  });

  if (isCorrect) {
    advancedScore++;

    $("#advancedQuizFeedback").textContent = "✓ Correct answer! Well done.";

    $("#advancedQuizFeedback").className = "quiz-result success";
  } else {
    selectedButton.classList.add("wrong");

    $("#advancedQuizFeedback").textContent = `✕ Correct answer: ${
      advancedQuestions[advancedIndex].word
    }`;

    $("#advancedQuizFeedback").className = "quiz-result error";
  }

  data.quiz.attempts = (data.quiz.attempts || 0) + 1;

  if (isCorrect) {
    data.quiz.correct = (data.quiz.correct || 0) + 1;
  }

  saveData();
  updateDashboard();

  $("#advancedQuizScore").textContent = `Score: ${advancedScore}`;

  $("#advancedQuizNext").disabled = false;
}

function showAdvancedResult() {
  $("#advancedQuizProgress").textContent = "Quiz completed";

  $("#advancedQuizScore").textContent = `Final score: ${advancedScore}/10`;

  $("#advancedQuizQuestion").textContent =
    advancedScore >= 8
      ? "Excellent performance! Keep it up."
      : advancedScore >= 5
        ? "Good effort! Keep practising."
        : "Keep learning and try again!";

  $("#advancedQuizOptions").innerHTML = "";

  $("#advancedQuizFeedback").textContent =
    `You scored ${advancedScore} out of 10.`;

  $("#advancedQuizFeedback").className = "quiz-result success";

  $("#advancedQuizNext").textContent = "Play again";
  $("#advancedQuizNext").disabled = false;

  $("#advancedQuizNext").onclick = startAdvancedQuiz;
}

$("#startAdvancedQuizBtn").addEventListener("click", startAdvancedQuiz);

$("#advancedQuizNext").addEventListener("click", () => {
  if ($("#advancedQuizNext").textContent === "Play again") {
    startAdvancedQuiz();
    return;
  }

  if (!advancedAnswered) return;

  advancedIndex++;

  if (advancedIndex >= advancedQuestions.length) {
    showAdvancedResult();
  } else {
    renderAdvancedQuestion();
  }
});

/* =========================================
   INITIALIZE APPLICATION
========================================= */

saveData();
updateDashboard();

console.log("VocabAI Premium Dashboard initialized successfully.");
