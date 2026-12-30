(() => {
  "use strict";

  const loginView = document.getElementById("admin-login-view");
  const dashboard = document.getElementById("admin-dashboard");
  const loginForm = document.getElementById("admin-login-form");
  const loginMessage = document.getElementById("admin-login-message");
  const previewPanel = document.getElementById("preview-panel");
  const previewRows = document.getElementById("preview-rows");
  const questionDialog = document.getElementById("question-dialog");
  let domains = [];
  let preview = null;
  let searchTimer;

  async function api(url, options) {
    const response = await fetch(url, options);
    let payload;
    try {
      payload = await response.json();
    } catch (_error) {
      throw new Error("The Quizza server returned an unreadable response.");
    }
    if (!response.ok) throw new Error(payload.error || "The request could not be completed.");
    return payload;
  }

  function uploadFile(url, formData, statusElement) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.withCredentials = true;
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          setStatus(statusElement, `Uploading file… ${Math.round((event.loaded / event.total) * 100)}%`, "", true);
        }
      });
      xhr.addEventListener("load", () => {
        let payload;
        try {
          payload = JSON.parse(xhr.responseText);
        } catch (_error) {
          reject(new Error("The Quizza server returned an unreadable response."));
          return;
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(payload.error || "The upload could not be completed."));
          return;
        }
        resolve(payload);
      });
      xhr.addEventListener("error", () => reject(new Error("The upload failed. Check your connection and try again.")));
      xhr.send(formData);
    });
  }

  function showMessage(element, message, kind) {
    element.textContent = message;
    element.className = `admin-message${kind ? ` ${kind}` : ""}`;
  }

  function fillDomainSelect(select, includeAll, selectedValue) {
    select.replaceChildren();
    if (includeAll) select.append(new Option("All domains", ""));
    domains.forEach((domain) => select.append(new Option(domain.name, domain.name)));
    if (selectedValue && domains.some((domain) => domain.name === selectedValue)) {
      select.value = selectedValue;
    }
  }

  async function initializeDashboard() {
    const [summary, domainRows] = await Promise.all([
      api("/api/admin/summary"),
      api("/api/admin/domains")
    ]);
    domains = domainRows;
    document.getElementById("admin-total-questions").textContent = summary.totalQuestions;
    document.getElementById("admin-total-domains").textContent = summary.totalDomains;
    document.getElementById("admin-upload-count").textContent = summary.uploadedFiles;
    fillDomainSelect(document.getElementById("generation-domain"), false, domains[0]?.name);
    fillDomainSelect(document.getElementById("replace-domain"), false, domains[0]?.name);
    fillDomainSelect(document.getElementById("filter-domain"), true);
    fillDomainSelect(document.getElementById("edit-domain"), false);
    renderRecentUploads(summary.recentUploads);
    renderDomains(summary.domains);
    await loadQuestions();
  }

  function renderRecentUploads(uploads) {
    const container = document.getElementById("recent-uploads");
    container.replaceChildren();
    if (!uploads.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No files have been saved yet.";
      container.append(empty);
      return;
    }
    uploads.forEach((upload) => {
      const row = document.createElement("div");
      row.className = "recent-upload-row";
      const icon = document.createElement("span");
      icon.className = "upload-file-icon";
      icon.textContent = upload.kind.toUpperCase().replace(".", "").slice(0, 4);
      const title = document.createElement("strong");
      title.textContent = upload.filename;
      const count = document.createElement("span");
      count.textContent = `${upload.recordCount} saved`;
      const date = document.createElement("time");
      date.dateTime = upload.createdAt;
      date.textContent = new Date(upload.createdAt).toLocaleString();
      row.append(icon, title, count, date);
      container.append(row);
    });
  }

  function renderDomains(domainStats) {
    const container = document.getElementById("domain-list");
    container.replaceChildren();
    domains.forEach((domain) => {
      const stats = domainStats.find((item) => item.name === domain.name);
      const row = document.createElement("div");
      row.className = "domain-row";
      const label = document.createElement("strong");
      label.textContent = domain.name;
      const count = document.createElement("span");
      count.textContent = `${stats?.total || 0} questions`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button";
      remove.textContent = "Remove";
      remove.disabled = ["Python", "Java", "HTML & CSS", "JavaScript", "SQL"].includes(domain.name) ||
        Number(stats?.total || 0) > 0;
      remove.title = remove.disabled ? "Default domains and domains with questions cannot be removed." : "Remove this empty domain";
      remove.addEventListener("click", async () => {
        if (!window.confirm(`Remove the empty domain "${domain.name}"?`)) return;
        try {
          await api(`/api/admin/domains/${domain.id}`, { method: "DELETE" });
          await initializeDashboard();
        } catch (error) {
          window.alert(error.message);
        }
      });
      row.append(label, count, remove);
      container.append(row);
    });
  }

  async function loadQuestions() {
    const params = new URLSearchParams();
    const filters = [
      ["search", "filter-search"],
      ["domain", "filter-domain"],
      ["section", "filter-section"],
      ["type", "filter-type"],
      ["difficulty", "filter-difficulty"]
    ];
    filters.forEach(([key, id]) => {
      const value = document.getElementById(id).value;
      if (value) params.set(key, value);
    });
    const result = await api(`/api/admin/questions?${params.toString()}`);
    renderQuestionTable(result);
  }

  function renderQuestionTable(questions) {
    const body = document.getElementById("question-rows");
    const empty = document.getElementById("question-empty");
    body.replaceChildren();
    empty.classList.toggle("hidden", questions.length > 0);
    questions.forEach((question) => {
      const row = document.createElement("tr");
      const text = document.createElement("td");
      text.className = "question-cell";
      text.textContent = question.question;
      const domain = document.createElement("td");
      domain.textContent = question.domain;
      const section = document.createElement("td");
      section.textContent = question.section === "A" ? "A · MCQ" : "B · T/F";
      const difficulty = document.createElement("td");
      difficulty.textContent = question.difficulty;
      const actions = document.createElement("td");
      actions.className = "table-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "small-action";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => openQuestionEditor(question));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small-action danger-action";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        if (!window.confirm("Delete this question? This cannot be undone.")) return;
        try {
          await api(`/api/admin/questions/${question.id}`, { method: "DELETE" });
          await initializeDashboard();
        } catch (error) {
          window.alert(error.message);
        }
      });
      actions.append(edit, remove);
      row.append(text, domain, section, difficulty, actions);
      body.append(row);
    });
  }

  function setLoggedIn(loggedIn) {
    loginView.classList.toggle("hidden", loggedIn);
    dashboard.classList.toggle("hidden", !loggedIn);
    document.getElementById("admin-logout").classList.toggle("hidden", !loggedIn);
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    showMessage(loginMessage, "Signing in…");
    try {
      await api("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: document.getElementById("admin-username").value.trim(),
          password: document.getElementById("admin-password").value
        })
      });
      setLoggedIn(true);
      await initializeDashboard();
    } catch (error) {
      showMessage(loginMessage, error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("admin-logout").addEventListener("click", async () => {
    try {
      await api("/api/admin/logout", { method: "POST" });
      setLoggedIn(false);
    } catch (error) {
      window.alert(error.message);
    }
  });

  async function checkExistingLogin() {
    try {
      await api("/api/admin/me");
      setLoggedIn(true);
      await initializeDashboard();
    } catch (_error) {
      setLoggedIn(false);
    }
  }

  function setStatus(element, message, kind, loading) {
    element.textContent = message;
    element.className = `tool-status${kind ? ` ${kind}` : ""}${loading ? " is-loading" : ""}`;
  }

  function attachDropZone(zone, input, onSelected) {
    ["dragenter", "dragover"].forEach((eventName) => zone.addEventListener(eventName, (event) => {
      event.preventDefault();
      zone.classList.add("drag-over");
    }));
    ["dragleave", "drop"].forEach((eventName) => zone.addEventListener(eventName, (event) => {
      event.preventDefault();
      zone.classList.remove("drag-over");
    }));
    zone.addEventListener("drop", (event) => {
      const [file] = event.dataTransfer.files;
      if (!file) return;
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      onSelected(file);
    });
    input.addEventListener("change", () => onSelected(input.files[0]));
  }

  const importInput = document.getElementById("import-file");
  attachDropZone(document.getElementById("import-drop-zone"), importInput, (file) => {
    document.getElementById("import-file-name").textContent = file ? file.name : "No file selected";
  });

  document.getElementById("preview-import-button").addEventListener("click", async () => {
    const file = importInput.files[0];
    if (!file) {
      setStatus(document.getElementById("import-status"), "Choose a CSV, XLSX, or JSON file first.", "error");
      return;
    }
    const button = document.getElementById("preview-import-button");
    const status = document.getElementById("import-status");
    button.disabled = true;
    setStatus(status, "Uploading and validating file…", "", true);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const result = await uploadFile("/api/admin/import/preview", formData, status);
      showPreview(result, "import");
      setStatus(status, `Found ${result.questions.length} valid question(s) and ${result.invalidCount} invalid row(s).`, result.invalidCount ? "warning" : "success");
    } catch (error) {
      setStatus(status, error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("generation-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = document.getElementById("generate-button");
    const status = document.getElementById("generation-status");
    const material = document.getElementById("material-file").files[0];
    if (!material) {
      setStatus(status, "Choose a PDF, DOCX, or TXT study material file.", "error");
      return;
    }
    const formData = new FormData();
    formData.append("file", material);
    formData.append("domain", document.getElementById("generation-domain").value);
    formData.append("mcqCount", document.getElementById("mcq-count").value);
    formData.append("trueFalseCount", document.getElementById("true-false-count").value);
    formData.append("difficulty", document.getElementById("generation-difficulty").value);
    button.disabled = true;
    setStatus(status, "Extracting the document and requesting grounded questions…", "", true);
    try {
      const result = await uploadFile("/api/admin/generate", formData, status);
      showPreview(result, "generated");
      setStatus(status, `Generated ${result.questions.length} grounded question(s). Review and approve them below.`, "success");
    } catch (error) {
      setStatus(status, error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  function showPreview(result, source) {
    preview = { ...result, source };
    previewPanel.classList.remove("hidden");
    document.getElementById("preview-title").textContent = source === "generated"
      ? "AI question preview"
      : "Imported question preview";
    document.getElementById("preview-summary").textContent =
      `${result.filename}: ${result.questions.length} valid question(s) ready to review.`;
    const errors = document.getElementById("preview-errors");
    errors.replaceChildren();
    if (result.errors.length) {
      errors.classList.remove("hidden");
      result.errors.forEach((message) => {
        const line = document.createElement("p");
        line.textContent = message;
        errors.append(line);
      });
    } else {
      errors.classList.add("hidden");
    }
    document.querySelectorAll('input[name="save-mode"]').forEach((radio) => {
      radio.checked = radio.value === "add";
    });
    document.getElementById("replace-domain").classList.add("hidden");
    document.getElementById("preview-valid-count").textContent =
      `${result.questions.length} valid · ${result.invalidCount} invalid`;
    document.getElementById("save-preview-button").disabled = result.questions.length === 0;
    renderPreviewRows();
    previewPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderPreviewRows() {
    previewRows.replaceChildren();
    if (!preview) return;
    preview.questions.forEach((question, index) => {
      const row = document.createElement("tr");
      const domainCell = document.createElement("td");
      const domainSelect = document.createElement("select");
      domainSelect.dataset.field = "domain";
      const choices = [...domains.map((domain) => domain.name)];
      if (!choices.includes(question.domain)) choices.push(question.domain);
      choices.forEach((name) => domainSelect.append(new Option(name, name)));
      domainSelect.value = question.domain;
      domainCell.append(domainSelect);

      const typeCell = document.createElement("td");
      typeCell.textContent = question.type === "mcq" ? "MCQ · A" : "True/False · B";
      const detailCell = document.createElement("td");
      detailCell.className = "preview-detail-cell";
      const questionInput = document.createElement("textarea");
      questionInput.rows = 2;
      questionInput.value = question.question;
      questionInput.dataset.field = "question";
      questionInput.setAttribute("aria-label", "Question text");
      detailCell.append(questionInput);
      if (question.type === "mcq") {
        ["A", "B", "C", "D"].forEach((key) => {
          const optionInput = document.createElement("input");
          optionInput.value = question.options[key];
          optionInput.dataset.option = key;
          optionInput.setAttribute("aria-label", `Option ${key}`);
          detailCell.append(optionInput);
        });
      }
      const explanationInput = document.createElement("input");
      explanationInput.value = question.explanation || "";
      explanationInput.dataset.field = "explanation";
      explanationInput.placeholder = "Optional explanation";
      explanationInput.setAttribute("aria-label", "Explanation");
      detailCell.append(explanationInput);

      const answerCell = document.createElement("td");
      const answerSelect = document.createElement("select");
      answerSelect.dataset.field = "answer";
      (question.type === "mcq" ? ["A", "B", "C", "D"] : ["True", "False"])
        .forEach((answer) => answerSelect.append(new Option(answer, answer)));
      answerSelect.value = question.answer;
      answerCell.append(answerSelect);

      const difficultyCell = document.createElement("td");
      const difficultySelect = document.createElement("select");
      difficultySelect.dataset.field = "difficulty";
      ["beginner", "intermediate", "advanced"].forEach((value) => {
        difficultySelect.append(new Option(value, value));
      });
      difficultySelect.value = question.difficulty || "intermediate";
      difficultyCell.append(difficultySelect);

      const removeCell = document.createElement("td");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small-action danger-action";
      remove.textContent = "Remove";
      remove.dataset.removeIndex = String(index);
      removeCell.append(remove);
      row.append(domainCell, typeCell, detailCell, answerCell, difficultyCell, removeCell);
      previewRows.append(row);
    });
  }

  previewRows.addEventListener("input", updatePreviewField);
  previewRows.addEventListener("change", updatePreviewField);
  previewRows.addEventListener("click", updatePreviewField);
  function updatePreviewField(event) {
    if (!preview) return;
    const row = event.target.closest("tr");
    if (!row) return;
    const index = Array.from(previewRows.children).indexOf(row);
    if (event.target.dataset.removeIndex !== undefined) {
      preview.questions.splice(index, 1);
      document.getElementById("preview-valid-count").textContent =
        `${preview.questions.length} valid · ${preview.invalidCount} invalid`;
      document.getElementById("save-preview-button").disabled = preview.questions.length === 0;
      renderPreviewRows();
      return;
    }
    const question = preview.questions[index];
    if (event.target.dataset.field) {
      question[event.target.dataset.field] = event.target.value;
    } else if (event.target.dataset.option) {
      question.options[event.target.dataset.option] = event.target.value;
    }
  }

  document.querySelectorAll('input[name="save-mode"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      const isReplace = document.querySelector('input[name="save-mode"]:checked').value === "replace";
      document.getElementById("replace-domain").classList.toggle("hidden", !isReplace);
    });
  });

  document.getElementById("save-preview-button").addEventListener("click", async () => {
    if (!preview || !preview.questions.length) return;
    const mode = document.querySelector('input[name="save-mode"]:checked').value;
    const selectedDomain = document.getElementById("replace-domain").value;
    if (mode === "replace" && !window.confirm(
      `Replace all existing questions in ${selectedDomain} with ${preview.questions.length} reviewed question(s)? Other domains will not be changed.`
    )) return;
    const source = preview.source;
    const button = document.getElementById("save-preview-button");
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const result = await api("/api/admin/questions/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uploadId: preview.uploadId,
          filename: preview.filename,
          byteSize: preview.byteSize,
          fileKind: preview.source === "generated" ? "study-material" : preview.extension,
          invalidCount: preview.invalidCount,
          mode,
          selectedDomain,
          questions: preview.questions
        })
      });
      previewPanel.classList.add("hidden");
      preview = null;
      setStatus(
        document.getElementById(source === "generated" ? "generation-status" : "import-status"),
        `Saved ${result.inserted} question(s). ${result.duplicates} duplicate(s) skipped.`,
        "success"
      );
      await initializeDashboard();
    } catch (error) {
      window.alert(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Save approved questions";
    }
  });

  document.getElementById("dismiss-preview").addEventListener("click", () => {
    preview = null;
    previewPanel.classList.add("hidden");
  });

  document.getElementById("manage-domains-toggle").addEventListener("click", () => {
    document.getElementById("domain-manager").classList.toggle("hidden");
  });

  document.getElementById("domain-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("new-domain-name");
    try {
      await api("/api/admin/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: input.value.trim() })
      });
      input.value = "";
      await initializeDashboard();
    } catch (error) {
      window.alert(error.message);
    }
  });

  function renderEditorOptions(question) {
    const type = document.getElementById("edit-type").value;
    const container = document.getElementById("edit-options");
    const answer = document.getElementById("edit-answer");
    container.replaceChildren();
    answer.replaceChildren();
    if (type === "mcq") {
      ["A", "B", "C", "D"].forEach((key) => {
        const label = document.createElement("label");
        label.textContent = `Option ${key}`;
        const input = document.createElement("input");
        input.dataset.option = key;
        input.required = true;
        input.value = question?.options?.[key] || "";
        label.append(input);
        container.append(label);
        answer.append(new Option(key, key));
      });
    } else {
      answer.append(new Option("True", "True"), new Option("False", "False"));
    }
    if (question?.answer) answer.value = question.answer;
    else answer.value = type === "mcq" ? "A" : "True";
  }

  function openQuestionEditor(question) {
    document.getElementById("edit-question-id").value = question?.id || "";
    document.getElementById("question-dialog-title").textContent = question ? "Edit question" : "Add a question";
    fillDomainSelect(document.getElementById("edit-domain"), false, question?.domain || domains[0]?.name);
    document.getElementById("edit-type").value = question?.type === "tf" ? "true_false" : "mcq";
    document.getElementById("edit-question").value = question?.question || "";
    document.getElementById("edit-explanation").value = question?.explanation || "";
    document.getElementById("edit-difficulty").value = question?.difficulty || "beginner";
    showMessage(document.getElementById("question-form-message"), "");
    renderEditorOptions(question);
    questionDialog.showModal();
  }

  document.getElementById("edit-type").addEventListener("change", () => renderEditorOptions(null));
  document.getElementById("add-question-button").addEventListener("click", () => openQuestionEditor(null));
  document.getElementById("close-question-dialog").addEventListener("click", () => questionDialog.close());
  document.getElementById("cancel-question-dialog").addEventListener("click", () => questionDialog.close());
  document.getElementById("question-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("edit-question-id").value;
    const type = document.getElementById("edit-type").value;
    const payload = {
      domain: document.getElementById("edit-domain").value,
      section: type === "mcq" ? "A" : "B",
      type,
      question: document.getElementById("edit-question").value.trim(),
      options: type === "mcq"
        ? Object.fromEntries(Array.from(document.querySelectorAll("#edit-options input")).map((input) => [input.dataset.option, input.value.trim()]))
        : ["True", "False"],
      answer: document.getElementById("edit-answer").value,
      explanation: document.getElementById("edit-explanation").value.trim(),
      difficulty: document.getElementById("edit-difficulty").value
    };
    try {
      await api(id ? `/api/admin/questions/${id}` : "/api/admin/questions", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      questionDialog.close();
      await initializeDashboard();
    } catch (error) {
      showMessage(document.getElementById("question-form-message"), error.message, "error");
    }
  });

  ["filter-domain", "filter-section", "filter-type", "filter-difficulty"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => loadQuestions().catch(showQuestionError));
  });
  document.getElementById("filter-search").addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => loadQuestions().catch(showQuestionError), 250);
  });
  function showQuestionError(error) {
    document.getElementById("question-empty").textContent = error.message;
    document.getElementById("question-empty").classList.remove("hidden");
  }

  checkExistingLogin();
})();
