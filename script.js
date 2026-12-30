(() => {
  "use strict";

  const views = {
    login: document.getElementById("login-view"),
    quiz: document.getElementById("quiz-view"),
    results: document.getElementById("results-view")
  };
  const form = document.getElementById("start-form");
  const usernameInput = document.getElementById("username");
  const domainSelect = document.getElementById("domain");
  const formError = document.getElementById("form-error");
  const startButton = form.querySelector('button[type="submit"]');

  let username = "";
  let domain = "";
  let attemptId = "";
  let questions = [];
  let answers = [];
  let currentQuestion = 0;

  async function apiRequest(url, options) {
    const response = await fetch(url, options);
    let payload;
    try {
      payload = await response.json();
    } catch (_error) {
      throw new Error("Cannot reach the Quizza server. Start the Flask backend and try again.");
    }
    if (!response.ok) throw new Error(payload.error || "The request could not be completed.");
    return payload;
  }

  async function loadDomains() {
    const domains = await apiRequest("/api/domains");
    const currentValue = domainSelect.value;
    domainSelect.replaceChildren(new Option("Select a topic", ""));
    domains.forEach((item) => {
      const option = new Option(
        `${item.name} (${item.mcq}/5 MCQ · ${item.true_false}/5 True/False)`,
        item.name
      );
      domainSelect.append(option);
    });
    if (domains.some((item) => item.name === currentValue)) domainSelect.value = currentValue;
    return domains;
  }

  function showView(name) {
    Object.keys(views).forEach((key) => {
      views[key].classList.toggle("hidden", key !== name);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function beginQuiz(selectedDomain, selectedUsername) {
    const quiz = await apiRequest("/api/quiz/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: selectedUsername, domain: selectedDomain })
    });
    username = selectedUsername.trim();
    domain = selectedDomain;
    attemptId = quiz.attemptId;
    questions = quiz.questions;
    answers = Array(questions.length).fill(null);
    currentQuestion = 0;
    document.getElementById("quiz-username").textContent = username;
    document.getElementById("quiz-domain").textContent = domain;
    showView("quiz");
    renderQuestion();
  }

  function renderQuestion() {
    const question = questions[currentQuestion];
    const isMcq = question.type === "mcq";
    const options = isMcq
      ? Object.entries(question.options).map(([key, text]) => ({ value: key, text: `${key}. ${text}` }))
      : question.options.map((value) => ({ value, text: value }));

    document.getElementById("question-count").textContent = `Question ${currentQuestion + 1} of ${questions.length}`;
    document.getElementById("question-number").textContent = `${String(currentQuestion + 1).padStart(2, "0")} / ${questions.length}`;
    document.getElementById("section-pill").textContent = question.section === "A"
      ? "SECTION A · MULTIPLE CHOICE"
      : "SECTION B · TRUE OR FALSE";
    document.getElementById("question-text").textContent = question.question;
    document.getElementById("question-hint").textContent = isMcq ? "Choose one answer to continue." : "Select true or false.";

    const progress = ((currentQuestion + 1) / questions.length) * 100;
    document.getElementById("question-progress-fill").style.width = `${progress}%`;
    const progressBar = document.getElementById("question-progress");
    progressBar.setAttribute("aria-valuenow", String(currentQuestion + 1));
    document.getElementById("answered-count").textContent =
      `${answers.filter((answer) => answer !== null).length} answered`;

    const optionsList = document.getElementById("options-list");
    optionsList.replaceChildren();
    options.forEach((option, index) => {
      const selected = answers[currentQuestion] === option.value;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `option-button${selected ? " selected" : ""}`;
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(selected));
      button.setAttribute("aria-label", option.text);
      const marker = document.createElement("span");
      marker.className = "option-marker";
      marker.textContent = isMcq ? Object.keys(question.options)[index] : (option.value === "True" ? "T" : "F");
      const label = document.createElement("span");
      label.className = "option-label";
      label.textContent = isMcq ? option.text.slice(3) : option.text;
      button.append(marker, label);
      button.addEventListener("click", () => {
        answers[currentQuestion] = option.value;
        renderQuestion();
      });
      optionsList.append(button);
    });

    document.getElementById("previous-button").disabled = currentQuestion === 0;
    const isLast = currentQuestion === questions.length - 1;
    document.getElementById("next-button").classList.toggle("hidden", isLast);
    document.getElementById("submit-button").classList.toggle("hidden", !isLast);
    document.getElementById("submit-note").classList.toggle("hidden", !isLast);
  }

  function getPerformance(correct) {
    if (correct >= 9) {
      return { title: "Excellent!", message: "Outstanding performance! You are a knowledge champion!", icon: "🏆", level: "excellent" };
    }
    if (correct >= 7) {
      return { title: "Very Good!", message: "Great job! Your knowledge is impressive. Keep going!", icon: "🌟", level: "very-good" };
    }
    if (correct >= 5) {
      return { title: "Good!", message: "Nice attempt! Keep practicing and improving!", icon: "👍", level: "good" };
    }
    return { title: "Keep Practicing!", message: "Every mistake is a learning opportunity. Try again and achieve more!", icon: "💪", level: "practice" };
  }

  function renderReview(review) {
    const reviewList = document.getElementById("review-list");
    reviewList.replaceChildren();
    review.forEach((entry, index) => {
      const item = document.createElement("article");
      item.className = `review-item ${entry.status}`;

      const top = document.createElement("div");
      top.className = "review-item-top";
      const number = document.createElement("span");
      number.className = "review-question-number";
      number.textContent = `QUESTION ${String(index + 1).padStart(2, "0")}`;
      const badge = document.createElement("span");
      badge.className = "review-status";
      badge.textContent = entry.status.charAt(0).toUpperCase() + entry.status.slice(1);
      top.append(number, badge);

      const text = document.createElement("h3");
      text.textContent = entry.question;
      const answerGrid = document.createElement("div");
      answerGrid.className = "review-answers";
      const selected = document.createElement("p");
      selected.innerHTML = "<strong>Your answer</strong>";
      const selectedValue = document.createElement("span");
      selectedValue.textContent = entry.yourAnswer;
      selected.append(selectedValue);
      const correct = document.createElement("p");
      correct.innerHTML = "<strong>Correct answer</strong>";
      const correctValue = document.createElement("span");
      correctValue.textContent = entry.correctAnswer;
      correct.append(correctValue);
      answerGrid.append(selected, correct);
      item.append(top, text, answerGrid);

      if (entry.explanation) {
        const explanation = document.createElement("p");
        explanation.className = "review-explanation";
        explanation.textContent = entry.explanation;
        item.append(explanation);
      }
      reviewList.append(item);
    });
    document.getElementById("review-count").textContent = `${review.length} questions`;
  }

  async function submitQuiz() {
    const submittedAnswers = {};
    questions.forEach((question, index) => {
      if (answers[index] !== null) submittedAnswers[question.id] = answers[index];
    });
    const result = await apiRequest("/api/quiz/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId, answers: submittedAnswers })
    });
    const performance = getPerformance(result.correct);

    document.getElementById("results-username").textContent = username;
    document.getElementById("result-name").textContent = username;
    document.getElementById("result-domain").textContent = `${domain} quiz`;
    document.getElementById("result-avatar").textContent = (username.charAt(0) || "Q").toUpperCase();
    document.getElementById("stat-total").textContent = String(result.total);
    document.getElementById("stat-answered").textContent = String(result.answered);
    document.getElementById("stat-unanswered").textContent = String(result.unanswered);
    document.getElementById("stat-correct").textContent = String(result.correct);
    document.getElementById("stat-wrong").textContent = String(result.wrong);
    document.getElementById("final-score").textContent = String(result.score);
    document.getElementById("score-percent").textContent = `${result.percentage}%`;
    document.getElementById("ring-percent").textContent = `${result.percentage}%`;
    document.getElementById("score-ring").setAttribute("aria-label", `Score ${result.percentage} percent`);
    document.getElementById("score-progress").setAttribute("aria-valuenow", String(result.percentage));

    const appreciation = document.getElementById("appreciation");
    appreciation.className = `appreciation ${performance.level}`;
    document.getElementById("appreciation-icon").textContent = performance.icon;
    document.getElementById("appreciation-title").textContent = performance.title;
    document.getElementById("appreciation-message").textContent = performance.message;
    requestAnimationFrame(() => {
      document.getElementById("score-ring").style.setProperty("--score", `${result.percentage * 3.6}deg`);
      document.getElementById("score-progress-fill").style.width = `${result.percentage}%`;
    });
    renderReview(result.review);
    showView("results");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const cleanUsername = usernameInput.value.trim();
    const selectedDomain = domainSelect.value;
    if (!cleanUsername || !selectedDomain) {
      formError.textContent = !cleanUsername && !selectedDomain
        ? "Please enter your name and choose a quiz domain."
        : !cleanUsername
          ? "Please enter your name to get started."
          : "Please choose a quiz domain to continue.";
      if (!cleanUsername) usernameInput.focus();
      else domainSelect.focus();
      return;
    }
    formError.textContent = "";
    startButton.disabled = true;
    startButton.textContent = "Loading quiz…";
    try {
      await beginQuiz(selectedDomain, cleanUsername);
    } catch (error) {
      formError.textContent = error.message;
    } finally {
      startButton.disabled = false;
      startButton.innerHTML = 'Start my quiz <span aria-hidden="true">→</span>';
    }
  });

  document.getElementById("previous-button").addEventListener("click", () => {
    if (currentQuestion > 0) {
      currentQuestion -= 1;
      renderQuestion();
    }
  });
  document.getElementById("next-button").addEventListener("click", () => {
    if (currentQuestion < questions.length - 1) {
      currentQuestion += 1;
      renderQuestion();
    }
  });
  document.getElementById("submit-button").addEventListener("click", async () => {
    const unanswered = answers.filter((answer) => answer === null).length;
    const message = unanswered
      ? `You have ${unanswered} unanswered question${unanswered === 1 ? "" : "s"}. Submit your quiz anyway?`
      : "Are you ready to submit your quiz and see your results?";
    if (!window.confirm(message)) return;
    const note = document.getElementById("submit-note");
    note.classList.remove("hidden");
    note.textContent = "Submitting your quiz…";
    try {
      await submitQuiz();
    } catch (error) {
      note.textContent = error.message;
    }
  });

  document.getElementById("retake-button").addEventListener("click", async () => {
    try {
      await beginQuiz(domain, username);
    } catch (error) {
      window.alert(error.message);
    }
  });
  document.getElementById("change-domain-button").addEventListener("click", async () => {
    domainSelect.value = "";
    usernameInput.value = username;
    formError.textContent = "";
    try {
      await loadDomains();
    } catch (error) {
      formError.textContent = error.message;
    }
    showView("login");
    domainSelect.focus();
  });
  document.getElementById("return-home-button").addEventListener("click", () => {
    form.reset();
    formError.textContent = "";
    showView("login");
    usernameInput.focus();
  });
  document.getElementById("quiz-home-button").addEventListener("click", () => {
    if (window.confirm("Return to setup? Your current quiz answers will be cleared.")) {
      form.reset();
      formError.textContent = "";
      showView("login");
    }
  });
  document.getElementById("brand-home").addEventListener("click", (event) => {
    event.preventDefault();
    if (!views.quiz.classList.contains("hidden") && answers.some((answer) => answer !== null)) {
      if (!window.confirm("Return to home? Your current quiz answers will be cleared.")) return;
    }
    form.reset();
    formError.textContent = "";
    showView("login");
  });

  loadDomains().catch((error) => {
    formError.textContent = error.message;
  });
})();
