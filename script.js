const $ = (selector) => document.querySelector(selector);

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

const STORAGE_KEY = "vocabAIData";
const LEGACY_KEY = "wordBank";

const todayKey = () => new Date().toLocaleDateString("en-CA");

function loadData() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (stored && Array.isArray(stored.words)) return stored;
  } catch (error) {
    console.warn("Could not read learning data:", error);
  }

  let oldWords = [];
  try {
    oldWords = JSON.parse(localStorage.getItem(LEGACY_KEY)) || [];
  } catch (_) {}

  return {
    words: oldWords.map((word) => ({
      word,
      meaning: "",
      example: "",
      synonyms: [],
      antonyms: [],
      createdAt: new Date().toISOString(),
      lastReviewed: null,
      nextReview: new Date().toISOString(),
      reviewLevel: 0,
      reviewCount: 0,
    })),
    goal: 5,
    activity: {},
    quiz: { attempts: 0, correct: 0 },
    revisionCompleted: 0,
  };
}

let data = loadData();
let currentWord = null;
let currentQuiz = null;

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  // Keep the old Word Bank key compatible with the previous version.
  localStorage.setItem(
    LEGACY_KEY,
    JSON.stringify(data.words.map((item) => item.word)),
  );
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

function titleCase(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function getTodayCount() {
  return data.activity[todayKey()] || 0;
}

function getStreak() {
  const dates = Object.keys(data.activity)
    .filter((date) => data.activity[date] > 0)
    .sort()
    .reverse();
  if (!dates.length) return 0;

  const date = new Date(`${todayKey()}T00:00:00`);
  const yesterday = new Date(date);
  yesterday.setDate(yesterday.getDate() - 1);

  if (
    dates[0] !== todayKey() &&
    dates[0] !== yesterday.toLocaleDateString("en-CA")
  )
    return 0;

  let streak = 0;
  const cursor = new Date(`${dates[0]}T00:00:00`);

  for (const activeDate of dates) {
    if (activeDate !== cursor.toLocaleDateString("en-CA")) break;
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function dueWords() {
  const now = Date.now();
  return data.words.filter(
    (item) => !item.nextReview || new Date(item.nextReview).getTime() <= now,
  );
}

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
    ? "A quick revision will help strengthen your memory."
    : "You're all caught up. New words will appear here when due.";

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
  renderWordBank();
}

async function getWordInfo(word) {
  loading.classList.remove("hidden");
  searchBtn.disabled = true;
  searchBtn.textContent = "Searching...";

  try {
    const response = await fetch("/api/word", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word }),
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "API request failed");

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

  resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function searchWord() {
  const word = wordInput.value.trim();
  if (!word) {
    alert("Please enter an English word.");
    wordInput.focus();
    return;
  }

  const details = await getWordInfo(word);
  if (details) showWord(word, details);
}

searchBtn.addEventListener("click", searchWord);

wordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") searchWord();
});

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
  data.activity[today] = (data.activity[today] || 0) + 1;

  saveData();
  updateDashboard();
  alert("Word saved! It has been added to your revision list.");
});

function renderWordBank(filter = "") {
  wordList.innerHTML = "";
  const filtered = data.words.filter((item) =>
    item.word.toLowerCase().includes(filter.toLowerCase()),
  );

  $("#emptyWordBank").classList.toggle("hidden", filtered.length > 0);

  filtered.forEach((item) => {
    const li = document.createElement("li");
    li.className = "word-item";

    const main = document.createElement("div");
    main.className = "word-main";

    const name = document.createElement("span");
    name.className = "word-name";
    name.textContent = item.word;

    const meta = document.createElement("span");
    meta.className = "word-meta";
    meta.textContent = item.reviewCount
      ? `Reviewed ${item.reviewCount} time(s)`
      : "Ready to learn";

    main.append(name, meta);

    const actions = document.createElement("div");
    actions.className = "word-actions";

    const reviseButton = document.createElement("button");
    reviseButton.type = "button";
    reviseButton.textContent = "Review";
    reviseButton.addEventListener("click", () => {
      if (item.meaning) {
        alert(
          `${item.word}\n\nMeaning: ${item.meaning}\n\nExample: ${item.example || "Not available"}`,
        );
      } else {
        wordInput.value = item.word;
        searchWord();
      }
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-word";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => {
      if (!confirm(`Delete "${item.word}" from your Word Bank?`)) return;
      data.words = data.words.filter((word) => word.word !== item.word);
      saveData();
      updateDashboard();
    });

    actions.append(reviseButton, deleteButton);
    li.append(main, actions);
    wordList.appendChild(li);
  });
}

$("#wordFilter").addEventListener("input", (event) => {
  renderWordBank(event.target.value);
});

$("#dailyGoal").addEventListener("change", (event) => {
  data.goal = Number(event.target.value);
  saveData();
  updateDashboard();
});

checkQuizBtn.addEventListener("click", () => {
  if (!currentQuiz && !currentWord) return;

  const userAnswer = quizAnswer.value.trim().toLowerCase();
  if (!userAnswer) {
    quizResult.textContent = "Please enter your answer first.";
    quizResult.className = "quiz-result wrong";
    return;
  }

  const answer = String(quizBox.dataset.answer || "")
    .trim()
    .toLowerCase();
  const isCorrect = userAnswer === answer;

  data.quiz.attempts = (data.quiz.attempts || 0) + 1;
  if (isCorrect) data.quiz.correct = (data.quiz.correct || 0) + 1;

  saveData();
  updateDashboard();

  quizResult.textContent = isCorrect
    ? "✓ Correct answer! Great work."
    : `✕ Not quite. Correct answer: ${answer}`;

  quizResult.className = `quiz-result ${isCorrect ? "correct" : "wrong"}`;
});

$("#speakBtn").addEventListener("click", () => {
  if (!currentWord || !("speechSynthesis" in window)) {
    alert("Pronunciation is not supported in this browser.");
    return;
  }

  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(currentWord.word);
  utterance.lang = "en-US";
  speechSynthesis.speak(utterance);
});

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

    const info = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = item.word;

    const meaning = document.createElement("small");
    meaning.textContent =
      item.meaning || "Search this word to add its meaning.";

    info.append(name, meaning);

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "I revised it";
    button.addEventListener("click", () => completeRevision(item.word));

    row.append(info, button);
    list.appendChild(row);
  });

  panel.scrollIntoView({ behavior: "smooth", block: "start" });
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

saveData();
updateDashboard();
