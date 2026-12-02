(() => {
  const MAX_FILES = 12;
  const MAX_FILE_SIZE = 20 * 1024 * 1024;
  const MAX_HISTORY = 30;
  const HISTORY_KEY = "fieldwork.discoveries.v2";
  const THEME_KEY = "fieldwork.theme";

  const $ = (selector) => document.querySelector(selector);
  const imageInput = $("#image-input");
  const cameraInput = $("#camera-input");
  const browseButton = $("#browse-button");
  const cameraButton = $("#camera-button");
  const heroCta = $("#hero-cta");
  const changeImageButton = $("#change-image-button");
  const dropZone = $("#drop-zone");
  const emptyState = $("#empty-state");
  const previewState = $("#preview-state");
  const previewImage = $("#preview-image");
  const fileName = $("#file-name");
  const imageCaptionText = $("#image-caption-text");
  const sessionQueue = $("#session-queue");
  const queueCount = $("#queue-count");
  const queueList = $("#queue-list");
  const compareButton = $("#compare-button");
  const compareCount = $("#compare-count");
  const sessionExportButton = $("#session-export-button");
  const compareDialog = $("#compare-dialog");
  const compareGrid = $("#compare-grid");
  const resultsCard = $("#results-card");
  const resultsEmpty = $("#results-empty");
  const resultsLoading = $("#results-loading");
  const resultsError = $("#results-error");
  const resultsContent = $("#results-content");
  const loadingTitle = $("#loading-title");
  const loadingCopy = $("#loading-copy");
  const errorTitle = $("#error-title");
  const errorCopy = $("#error-copy");
  const retryButton = $("#retry-button");
  const retryLabel = $("#retry-label");
  const modelStatus = $("#model-status");
  const modelStatusText = $("#model-status-text");
  const topLabel = $("#top-label");
  const topConfidence = $("#top-confidence");
  const topBar = $("#top-bar");
  const predictionList = $("#prediction-list");
  const topKSelect = $("#topk-select");
  const favoriteButton = $("#favorite-button");
  const copyButton = $("#copy-button");
  const shareButton = $("#share-button");
  const historyGrid = $("#history-grid");
  const historyCount = $("#history-count");
  const historySearch = $("#history-search");
  const historyEmpty = $("#history-empty");
  const historyStatus = $("#history-status");
  const exportButton = $("#export-button");
  const backupButton = $("#backup-button");
  const importButton = $("#import-button");
  const backupInput = $("#backup-input");
  const clearHistoryButton = $("#clear-history-button");
  const clearSessionButton = $("#clear-session-button");
  const themeButton = $("#theme-button");
  const shortcutsDialog = $("#shortcuts-dialog");
  const toast = $("#toast");

  let modelPromise;
  let records = [];
  let activeRecordId;
  let selectedHistoryRecord;
  const compareIds = new Set();
  let history = loadHistory();
  let processingQueue = false;
  let toastTimer;
  let dragDepth = 0;

  function makeId() {
    return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function setModelStatus(state, message) {
    modelStatus.dataset.state = state;
    modelStatusText.textContent = message;
  }

  function showResultState(state) {
    resultsCard.classList.toggle("has-results", state === "content");
    resultsEmpty.hidden = state !== "empty";
    resultsLoading.hidden = state !== "loading";
    resultsError.hidden = state !== "error";
    resultsContent.hidden = state !== "content";
    resultsCard.setAttribute("aria-busy", String(state === "loading"));
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
  }

  function openFilePicker() {
    imageInput.click();
  }

  function showError(title, message, actionLabel = "Choose other photos", action = openFilePicker) {
    errorTitle.textContent = title;
    errorCopy.textContent = message;
    retryLabel.textContent = actionLabel;
    retryButton.onclick = action;
    showResultState("error");
  }

  function validHistoryEntry(entry) {
    return entry
      && typeof entry.id === "string"
      && entry.id.length <= 120
      && typeof entry.name === "string"
      && entry.name.length <= 240
      && typeof entry.thumb === "string"
      && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(entry.thumb)
      && entry.thumb.length <= 2_500_000
      && typeof entry.savedAt === "string"
      && entry.savedAt.length <= 40
      && Number.isFinite(Date.parse(entry.savedAt))
      && Array.isArray(entry.predictions)
      && entry.predictions.length > 0
      && entry.predictions.length <= 10
      && entry.predictions.every((prediction) => (
        typeof prediction.className === "string"
        && prediction.className.length <= 240
        && Number.isFinite(prediction.probability)
        && prediction.probability >= 0
        && prediction.probability <= 1
      ));
  }

  function parseBackup(text) {
    const backup = JSON.parse(text);
    if (!backup || backup.format !== "fieldwork-collection" || backup.version !== 1 || !Array.isArray(backup.discoveries)) {
      throw new Error("This isn’t a supported Fieldwork backup.");
    }
    if (backup.discoveries.length > 500) {
      throw new Error("This backup contains too many entries.");
    }
    const invalidCount = backup.discoveries.filter((entry) => !validHistoryEntry(entry)).length;
    if (invalidCount > 0) {
      throw new Error(`${invalidCount} backup entr${invalidCount === 1 ? "y is" : "ies are"} invalid or incomplete.`);
    }
    return backup.discoveries;
  }

  function loadHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter(validHistoryEntry).slice(0, MAX_HISTORY) : [];
    } catch (error) {
      console.warn("Could not read the local Fieldwork collection:", error);
      historyStatus.textContent = "Local storage is unavailable in this browser.";
      return [];
    }
  }

  function persistHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
      historyStatus.textContent = "Saved on this device only · never uploaded";
      return true;
    } catch (error) {
      console.error("Could not save the local Fieldwork collection:", error);
      historyStatus.textContent = "Could not save. Your browser may be low on storage.";
      showToast("Couldn’t save this result on this device.");
      return false;
    }
  }

  function getModel() {
    if (!window.mobilenet) {
      return Promise.reject(new Error("The classifier library did not load. Check your internet connection and reload the page."));
    }

    if (!modelPromise) {
      setModelStatus("loading", "Loading MobileNet for the first time");
      modelPromise = window.mobilenet.load({ version: 2, alpha: 1.0 }).catch((error) => {
        modelPromise = undefined;
        throw error;
      });
    }

    return modelPromise;
  }

  function formatLabel(label) {
    return label.replace(/,\s*/g, " · ");
  }

  function activeRecord() {
    return records.find((record) => record.id === activeRecordId) || selectedHistoryRecord;
  }

  function updateActiveActions(record) {
    const saved = Boolean(record?.saved);
    favoriteButton.setAttribute("aria-pressed", String(saved));
    favoriteButton.classList.toggle("is-saved", saved);
    favoriteButton.querySelector(".action-icon").textContent = saved ? "★" : "☆";
    favoriteButton.querySelector(".action-label").textContent = saved ? "Saved" : "Save";
    const hasPredictions = Boolean(record?.predictions?.length);
    [favoriteButton, copyButton, shareButton].forEach((button) => {
      button.disabled = !hasPredictions;
    });
    topKSelect.disabled = !hasPredictions || Boolean(record?.historyOnly);
  }

  function setActive(record) {
    if (!record) {
      activeRecordId = undefined;
      selectedHistoryRecord = undefined;
      previewState.hidden = true;
      emptyState.hidden = false;
      imageCaptionText.textContent = "A good subject is clear, centered, and well lit.";
      showResultState("empty");
      updateActiveActions(undefined);
      return;
    }

    activeRecordId = record.historyOnly ? `saved:${record.id}` : record.id;
    selectedHistoryRecord = record.historyOnly ? record : undefined;
    previewImage.src = record.historyOnly ? record.thumb : record.url;
    previewImage.alt = `Preview of ${record.name}`;
    fileName.textContent = record.name;
    emptyState.hidden = true;
    previewState.hidden = false;
    imageCaptionText.textContent = record.historyOnly
      ? "Saved discovery · add the original photo again to classify it."
      : record.status === "done"
        ? `${record.width} × ${record.height} px · ready for a closer look`
        : "Private on your device · no upload required.";
    updateActiveActions(record);

    if (record.status === "done" || record.historyOnly) {
      renderPredictions(record, record.predictions);
    } else if (record.status === "error") {
      showError(
        "Classification didn’t finish.",
        record.error || "Choose the photo to retry.",
        "Try again",
        () => {
          record.status = "queued";
          record.error = "";
          renderQueue();
          processQueue();
        }
      );
    } else {
      showResultState(record.status === "loading" ? "loading" : "empty");
    }
    renderQueue();
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function renderQueue() {
    sessionQueue.hidden = records.length === 0;
    queueCount.textContent = `${records.length}/12`;
    queueList.replaceChildren();

    records.forEach((record, index) => {
      const item = makeElement("li", "queue-item");
      item.classList.toggle("is-active", record.id === activeRecordId);

      const select = makeElement("button", "queue-select");
      select.type = "button";
      select.setAttribute("aria-label", `Open ${record.name}, ${record.status}`);
      const image = makeElement("img", "queue-thumb");
      image.src = record.url;
      image.alt = "";
      const details = makeElement("span", "queue-details");
      details.append(
        makeElement("span", "queue-name", record.name),
        makeElement("span", `queue-state state-${record.status}`, queueStatus(record))
      );
      select.append(image, details);
      select.addEventListener("click", () => setActive(record));

      const compareLabel = makeElement("label", "queue-compare");
      compareLabel.title = "Select this photo to compare";
      const compareInput = makeElement("input");
      compareInput.type = "checkbox";
      compareInput.checked = compareIds.has(record.id);
      compareInput.disabled = record.status !== "done";
      compareInput.setAttribute("aria-label", `Compare ${record.name}`);
      compareInput.addEventListener("change", () => {
        if (compareInput.checked) {
          if (compareIds.size >= 2) compareIds.delete(compareIds.values().next().value);
          compareIds.add(record.id);
        } else {
          compareIds.delete(record.id);
        }
        renderQueue();
      });
      compareLabel.append(compareInput);

      const remove = makeElement("button", "queue-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${record.name}`);
      remove.disabled = record.status === "loading";
      remove.addEventListener("click", () => removeRecord(record, index));
      item.append(select, compareLabel, remove);
      queueList.append(item);
    });
    compareCount.textContent = String(compareIds.size);
    compareButton.disabled = compareIds.size !== 2;
    sessionExportButton.disabled = !records.some((record) => record.status === "done" || record.status === "error");
  }

  function queueStatus(record) {
    if (record.status === "done") return formatLabel(record.predictions[0].className);
    if (record.status === "error") return "Needs another look";
    if (record.status === "loading") return "Finding the details…";
    return "In the queue";
  }

  function renderPredictions(record, predictions) {
    if (!predictions?.length) {
      showResultState("empty");
      return;
    }
    const [best, ...alternatives] = predictions;
    const percent = Math.round(best.probability * 100);
    topLabel.textContent = formatLabel(best.className);
    topConfidence.textContent = `${percent}%`;
    topBar.style.width = `${percent}%`;
    predictionList.replaceChildren();

    alternatives.forEach((prediction, index) => {
      const row = makeElement("li", "prediction-row");
      row.append(
        makeElement("span", "prediction-rank", String(index + 2).padStart(2, "0")),
        makeElement("span", "prediction-label", formatLabel(prediction.className)),
        makeElement("span", "prediction-percent", `${Math.round(prediction.probability * 100)}%`)
      );
      predictionList.append(row);
    });

    showResultState("content");
    updateActiveActions(record);
  }

  function readImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("The browser couldn’t decode this image."));
      image.src = url;
    });
  }

  async function processQueue() {
    if (processingQueue) return;
    const pending = records.filter((record) => record.status === "queued");
    if (!pending.length) return;

    processingQueue = true;
    try {
      const model = await getModel();
      setModelStatus("ready", "Model ready · running in your browser");

      for (const record of pending) {
        if (!records.includes(record)) continue;
        record.status = "loading";
        renderQueue();
        if (record.id === activeRecordId) {
          showResultState("loading");
          loadingTitle.textContent = pending.length > 1 ? `Looking at photo ${pending.indexOf(record) + 1} of ${pending.length}` : "Looking a little closer";
          loadingCopy.textContent = "Finding the strongest visual matches…";
        }

        try {
          const image = await readImage(record.url);
          record.width = image.naturalWidth;
          record.height = image.naturalHeight;
          record.predictions = await model.classify(image, Number(topKSelect.value));
          if (!record.predictions.length) throw new Error("The model returned no predictions for this image.");
          record.status = "done";
          record.error = "";
          if (record.saved) {
            const entry = history.find((saved) => saved.id === record.id);
            if (entry) {
              entry.predictions = record.predictions;
              persistHistory();
              renderHistory();
            }
          }
        } catch (error) {
          console.error(`Classification failed for ${record.name}:`, error);
          record.status = "error";
          record.error = error instanceof Error ? error.message : "The model could not classify this image.";
        }

        renderQueue();
        if (record.id === activeRecordId) {
          if (record.status === "done") {
            imageCaptionText.textContent = `${record.width} × ${record.height} px · ready for a closer look`;
            renderPredictions(record, record.predictions);
          } else {
            showError("Classification didn’t finish.", record.error, "Try again", () => {
              record.status = "queued";
              processQueue();
            });
          }
        }
      }
    } catch (error) {
      console.error("Could not load the classifier:", error);
      const message = error instanceof Error ? error.message : "The classifier could not be loaded.";
      pending.forEach((record) => {
        if (record.status === "queued") {
          record.status = "error";
          record.error = message;
        }
      });
      setModelStatus("error", "Couldn’t load the model");
      renderQueue();
      const selected = activeRecord();
      if (selected && !selected.historyOnly && selected.status === "error") {
        showError("The model couldn’t wake up.", message, "Try again", () => {
          records.filter((record) => record.status === "error").forEach((record) => { record.status = "queued"; });
          processQueue();
        });
      }
    } finally {
      processingQueue = false;
      renderQueue();
      if (records.some((record) => record.status === "queued")) processQueue();
    }
  }

  function addFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const added = [];
    const problems = [];

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        problems.push(`${file.name}: not an image`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        problems.push(`${file.name}: over 20 MB`);
        continue;
      }
      if (records.length >= MAX_FILES) {
        problems.push(`Only ${MAX_FILES} photos fit in one session`);
        break;
      }
      const duplicate = records.some((record) => (
        record.file.name === file.name
        && record.file.size === file.size
        && record.file.lastModified === file.lastModified
      ));
      if (duplicate) {
        problems.push(`${file.name}: already in this session`);
        continue;
      }

      const record = {
        id: makeId(),
        file,
        name: file.name,
        url: URL.createObjectURL(file),
        status: "queued",
        predictions: [],
        saved: false,
        addedAt: new Date().toISOString()
      };
      records.push(record);
      added.push(record);
    }

    if (added.length) {
      renderQueue();
      if (!activeRecordId || !records.some((record) => record.id === activeRecordId)) {
        setActive(added[0]);
      }
      processQueue();
    }
    if (problems.length) {
      showToast(`${added.length ? `Added ${added.length}. ` : ""}${problems.slice(0, 2).join(" · ")}${problems.length > 2 ? ` · +${problems.length - 2} more` : ""}`);
    } else if (added.length > 1) {
      showToast(`${added.length} photos added to your session.`);
    }
  }

  function removeRecord(record, index) {
    if (record.status === "loading") return;
    URL.revokeObjectURL(record.url);
    compareIds.delete(record.id);
    records = records.filter((item) => item !== record);
    if (activeRecordId === record.id) {
      setActive(records[Math.min(index, records.length - 1)]);
    }
    renderQueue();
  }

  function clearSession() {
    if (!records.length || !window.confirm("Clear all photos from this session? Saved discoveries will stay in your collection.")) return;
    records.forEach((record) => URL.revokeObjectURL(record.url));
    records = [];
    compareIds.clear();
    setActive(undefined);
    renderQueue();
    showToast("Session cleared. Your saved discoveries are still here.");
  }

  async function makeThumbnail(url) {
    const image = await readImage(url);
    const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  }

  function saveRecord(record, thumb) {
    const previousHistory = history;
    const previousSaved = record.saved;
    const saved = {
      id: record.id,
      name: record.name,
      thumb,
      predictions: record.predictions,
      savedAt: new Date().toISOString()
    };
    history = [saved, ...history.filter((entry) => entry.id !== record.id)].slice(0, MAX_HISTORY);
    record.saved = true;
    if (persistHistory()) {
      renderHistory();
      updateActiveActions(record);
      showToast("Saved to your private collection.");
    } else {
      history = previousHistory;
      record.saved = previousSaved;
    }
  }

  async function toggleFavorite() {
    const record = activeRecord();
    if (!record?.predictions?.length) return;

    if (record.saved || record.historyOnly) {
      const previousHistory = history;
      history = history.filter((entry) => entry.id !== record.id);
      record.saved = false;
      if (persistHistory()) {
        renderHistory();
        updateActiveActions(record);
        showToast("Removed from your collection.");
      } else {
        history = previousHistory;
        record.saved = true;
      }
      return;
    }

    try {
      saveRecord(record, await makeThumbnail(record.url));
    } catch (error) {
      console.error("Could not create a collection preview:", error);
      showToast("Couldn’t prepare this image to save.");
    }
  }

  function renderHistory() {
    const query = historySearch.value.trim().toLocaleLowerCase();
    const visible = history.filter((entry) => (
      !query
      || entry.name.toLocaleLowerCase().includes(query)
      || entry.predictions.some((prediction) => prediction.className.toLocaleLowerCase().includes(query))
    ));
    historyGrid.replaceChildren();
    historyCount.textContent = String(history.length);
    exportButton.disabled = history.length === 0;
    backupButton.disabled = history.length === 0;
    clearHistoryButton.disabled = history.length === 0;

    visible.forEach((entry) => {
      const card = makeElement("button", "history-card");
      card.type = "button";
      card.setAttribute("aria-label", `Open saved ${entry.name}: ${formatLabel(entry.predictions[0].className)}`);
      const image = makeElement("img", "history-thumb");
      image.src = entry.thumb;
      image.alt = "";
      const copy = makeElement("span", "history-card-copy");
      copy.append(
        makeElement("span", "history-card-label", formatLabel(entry.predictions[0].className)),
        makeElement("span", "history-card-name", entry.name)
      );
      const star = makeElement("span", "history-star", "✳");
      star.setAttribute("aria-hidden", "true");
      card.append(image, copy, star);
      card.addEventListener("click", () => setActive({ ...entry, historyOnly: true, saved: true }));
      historyGrid.append(card);
    });

    historyEmpty.hidden = history.length > 0 && visible.length > 0;
    historyEmpty.textContent = history.length === 0
      ? "Your saved discoveries stay on this device. Save a result to start a collection."
      : "Nothing in your collection matches that search.";
  }

  function compareSelected() {
    const selected = Array.from(compareIds)
      .map((id) => records.find((record) => record.id === id))
      .filter((record) => record?.status === "done");
    if (selected.length !== 2) {
      showToast("Choose two classified photos to compare.");
      return;
    }

    compareGrid.replaceChildren();
    selected.forEach((record, index) => {
      const card = makeElement("article", "compare-card");
      const image = makeElement("img", "compare-image");
      image.src = record.url;
      image.alt = `Photo ${index + 1}: ${record.name}`;
      const title = makeElement("p", "compare-file", record.name);
      const top = record.predictions[0];
      const heading = makeElement("h3", "compare-prediction", formatLabel(top.className));
      const confidence = makeElement("span", "compare-confidence", `${Math.round(top.probability * 100)}% match`);
      const otherLabels = new Set(selected[1 - index].predictions.map((prediction) => prediction.className));
      const overlap = record.predictions.find((prediction) => otherLabels.has(prediction.className));
      const insight = makeElement(
        "p",
        overlap ? "compare-insight is-shared" : "compare-insight",
        overlap
          ? `One thing in common: ${formatLabel(overlap.className)}`
          : "The model sees different things in each frame."
      );
      const predictions = makeElement("ul", "compare-predictions");
      record.predictions.slice(1, 4).forEach((prediction) => {
        predictions.append(makeElement(
          "li",
          otherLabels.has(prediction.className) ? "is-shared" : "",
          `${formatLabel(prediction.className)} · ${Math.round(prediction.probability * 100)}%`
        ));
      });
      card.append(image, title, heading, confidence, insight, predictions);
      compareGrid.append(card);
    });
    compareDialog.showModal();
  }

  async function copyResults() {
    const record = activeRecord();
    if (!record?.predictions?.length) return;
    const [best, ...alternatives] = record.predictions;
    const text = [
      `Fieldwork spotted: ${formatLabel(best.className)} (${Math.round(best.probability * 100)}%)`,
      ...alternatives.map((prediction) => `${formatLabel(prediction.className)} — ${Math.round(prediction.probability * 100)}%`),
      "",
      "A second opinion, not the last word. Made with Fieldwork."
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      showToast("Discovery copied. Ready to share.");
    } catch (error) {
      console.warn("Clipboard API unavailable; trying the browser copy fallback:", error);
      const field = makeElement("textarea", "clipboard-fallback");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.append(field);
      field.select();
      let copied = false;
      try {
        copied = typeof document.execCommand === "function" && document.execCommand("copy");
      } catch (fallbackError) {
        console.warn("Browser copy fallback was unavailable:", fallbackError);
      }
      field.remove();
      showToast(copied ? "Discovery copied. Ready to share." : "Clipboard blocked here. Try the share card instead.");
    }
  }

  function coverImage(context, image, x, y, width, height) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    const sx = (image.naturalWidth - cropWidth) / 2;
    const sy = (image.naturalHeight - cropHeight) / 2;
    context.drawImage(image, sx, sy, cropWidth, cropHeight, x, y, width, height);
  }

  async function createShareCard(record) {
    const image = await readImage(record.historyOnly ? record.thumb : record.url);
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const context = canvas.getContext("2d");
    context.fillStyle = "#f2f1e9";
    context.fillRect(0, 0, canvas.width, canvas.height);
    coverImage(context, image, 0, 0, 490, 630);
    context.fillStyle = "#f2f1e9";
    context.fillRect(490, 0, 710, 630);
    context.fillStyle = "#536347";
    context.font = "600 21px Arial, sans-serif";
    context.fillText("fieldwork.", 560, 83);
    context.fillStyle = "#858a78";
    context.font = "13px monospace";
    context.fillText("A SMALL EXPERIMENT IN SEEING", 560, 140);
    context.fillStyle = "#222820";
    context.font = "500 46px Georgia, serif";
    context.fillText("The first impression.", 560, 234);
    context.fillStyle = "#536347";
    context.font = "600 58px Georgia, serif";
    const label = formatLabel(record.predictions[0].className);
    const words = label.split(" ");
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (context.measureText(next).width > 570 && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    if (line) lines.push(line);
    lines.slice(0, 2).forEach((text, index) => context.fillText(text, 560, 325 + index * 64));
    context.fillStyle = "#77865a";
    context.font = "500 22px monospace";
    context.fillText(`${Math.round(record.predictions[0].probability * 100)}% confidence`, 560, 478);
    const extra = record.predictions[1];
    if (extra) {
      context.fillStyle = "#777a6e";
      context.font = "17px Arial, sans-serif";
      context.fillText(`Also considered: ${formatLabel(extra.className)}`, 560, 528, 570);
    }
    context.fillStyle = "#8b8e82";
    context.font = "14px Arial, sans-serif";
    context.fillText("A curious second opinion · Image stays on your device", 560, 584);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The share card could not be created.")), "image/png");
    });
  }

  function downloadShareCard(blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fieldwork-discovery.png";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Share card downloaded. Send it somewhere good.");
  }

  async function shareResult() {
    const record = activeRecord();
    if (!record?.predictions?.length) return;
    shareButton.disabled = true;
    shareButton.querySelector(".action-label").textContent = "Making…";
    let shareBlob;

    try {
      shareBlob = await createShareCard(record);
      const file = new File([shareBlob], "fieldwork-discovery.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({
          title: `Fieldwork spotted ${formatLabel(record.predictions[0].className)}`,
          text: "A curious second opinion from Fieldwork.",
          files: [file]
        });
      } else {
        downloadShareCard(shareBlob);
      }
    } catch (error) {
      if (error?.name === "AbortError") {
        return;
      }
      if (shareBlob) {
        console.warn("Native sharing was unavailable; downloading the card instead:", error);
        downloadShareCard(shareBlob);
      } else {
        console.error("Could not share the result:", error);
        showToast("Couldn’t make the share card. Try again.");
      }
    } finally {
      shareButton.disabled = false;
      shareButton.querySelector(".action-label").textContent = "Share";
    }
  }

  function clearHistory() {
    if (!history.length || !window.confirm("Clear every saved discovery from this device? This can’t be undone.")) return;
    const previousHistory = history;
    const previousSaved = records.map((record) => [record, record.saved]);
    const previousSelectedSaved = selectedHistoryRecord?.saved;
    history = [];
    records.forEach((record) => { record.saved = false; });
    if (selectedHistoryRecord) selectedHistoryRecord.saved = false;
    if (!persistHistory()) {
      history = previousHistory;
      previousSaved.forEach(([record, saved]) => { record.saved = saved; });
      if (selectedHistoryRecord) selectedHistoryRecord.saved = previousSelectedSaved;
      renderHistory();
      updateActiveActions(activeRecord());
      return;
    }
    renderHistory();
    updateActiveActions(activeRecord());
    showToast("Collection cleared from this device.");
  }

  function applyTheme(dark, persist = true) {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    themeButton.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    themeButton.title = dark ? "Switch to light theme" : "Switch to dark theme";
    themeButton.querySelector("svg").innerHTML = dark
      ? '<circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />'
      : '<path d="M20.2 15.1A8.3 8.3 0 0 1 8.9 3.8 8.4 8.4 0 1 0 20.2 15.1Z" />';
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
      } catch (error) {
        console.warn("Could not save the theme preference:", error);
      }
    }
  }

  function changeTheme() {
    applyTheme(document.documentElement.dataset.theme !== "dark");
  }

  function downloadCsv() {
    if (!history.length) return;
    const quote = (value) => {
      const safe = /^[\s]*[=+\-@]/.test(String(value)) ? `'${value}` : value;
      return `"${String(safe).replace(/"/g, '""')}"`;
    };
    const rows = [["Photo", "Top guess", "Confidence", "Also considered", "Saved at"]];
    history.forEach((entry) => {
      const [best, ...alternatives] = entry.predictions;
      rows.push([
        entry.name,
        formatLabel(best.className),
        `${Math.round(best.probability * 100)}%`,
        alternatives.map((prediction) => formatLabel(prediction.className)).join("; "),
        entry.savedAt
      ]);
    });
    const blob = new Blob([rows.map((row) => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fieldwork-discoveries.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Your collection is on its way.");
  }

  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSessionCsv() {
    const completed = records.filter((record) => record.status === "done" || record.status === "error");
    if (!completed.length) return;
    const quote = (value) => {
      const safe = /^[\s]*[=+\-@]/.test(String(value)) ? `'${value}` : value;
      return `"${String(safe).replace(/"/g, '""')}"`;
    };
    const rows = [["Photo", "Status", "Top guess", "Model score", "Other guesses", "Width", "Height", "Error"]];
    completed.forEach((record) => {
      const [best, ...alternatives] = record.predictions;
      rows.push([
        record.name,
        record.status === "done" ? "classified" : "error",
        best ? formatLabel(best.className) : "",
        best ? `${Math.round(best.probability * 100)}%` : "",
        alternatives.map((prediction) => `${formatLabel(prediction.className)} (${Math.round(prediction.probability * 100)}%)`).join("; "),
        record.width || "",
        record.height || "",
        record.error || ""
      ]);
    });
    const csv = `\uFEFF${rows.map((row) => row.map(quote).join(",")).join("\r\n")}`;
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "fieldwork-session.csv");
    showToast(`Exported ${completed.length} session result${completed.length === 1 ? "" : "s"}.`);
  }

  function backupCollection() {
    if (!history.length) return;
    const backup = {
      format: "fieldwork-collection",
      version: 1,
      exportedAt: new Date().toISOString(),
      discoveries: history
    };
    downloadBlob(
      new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
      `fieldwork-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    showToast("Private collection backup downloaded.");
  }

  function restoreCollection(file) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast("Backup is over 10 MB. Choose a smaller file.");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => showToast("Couldn’t read this backup file.");
    reader.onload = () => {
      try {
        const incoming = parseBackup(String(reader.result));
        const merged = new Map(history.map((entry) => [entry.id, entry]));
        incoming.forEach((entry) => merged.set(entry.id, entry));
        const previousHistory = history;
        history = Array.from(merged.values())
          .sort((left, right) => (right.savedAt || "").localeCompare(left.savedAt || ""))
          .slice(0, MAX_HISTORY);
        if (!persistHistory()) {
          history = previousHistory;
          renderHistory();
          return;
        }
        renderHistory();
        showToast(`Restored ${incoming.length} entr${incoming.length === 1 ? "y" : "ies"}; matching IDs were updated.`);
      } catch (error) {
        console.warn("Rejected a Fieldwork backup:", error);
        showToast(error instanceof Error ? error.message : "This backup could not be restored.");
      }
    };
    reader.readAsText(file);
  }

  function moveSelection(direction) {
    const index = records.findIndex((record) => record.id === activeRecordId);
    if (index < 0 || !records.length) return;
    const next = (index + direction + records.length) % records.length;
    setActive(records[next]);
  }

  browseButton.addEventListener("click", openFilePicker);
  heroCta.addEventListener("click", openFilePicker);
  changeImageButton.addEventListener("click", openFilePicker);
  cameraButton.addEventListener("click", () => cameraInput.click());
  imageInput.addEventListener("change", () => {
    addFiles(imageInput.files);
    imageInput.value = "";
  });
  cameraInput.addEventListener("change", () => {
    addFiles(cameraInput.files);
    cameraInput.value = "";
  });

  ["dragenter", "dragover"].forEach((name) => {
    dropZone.addEventListener(name, (event) => {
      event.preventDefault();
      if (name === "dragenter") dragDepth += 1;
      dropZone.classList.add("is-dragging");
    });
  });
  dropZone.addEventListener("dragleave", (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropZone.classList.remove("is-dragging");
  });
  dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropZone.classList.remove("is-dragging");
    addFiles(event.dataTransfer.files);
  });

  topKSelect.addEventListener("change", () => {
    const record = activeRecord();
    if (record && !record.historyOnly && record.status === "done") {
      record.status = "queued";
      renderQueue();
      processQueue();
    }
  });
  favoriteButton.addEventListener("click", toggleFavorite);
  copyButton.addEventListener("click", copyResults);
  shareButton.addEventListener("click", shareResult);
  clearSessionButton.addEventListener("click", clearSession);
  compareButton.addEventListener("click", compareSelected);
  $("#close-compare").addEventListener("click", () => compareDialog.close());
  compareDialog.addEventListener("click", (event) => {
    if (event.target === compareDialog) compareDialog.close();
  });
  historySearch.addEventListener("input", renderHistory);
  exportButton.addEventListener("click", downloadCsv);
  backupButton.addEventListener("click", backupCollection);
  importButton.addEventListener("click", () => backupInput.click());
  backupInput.addEventListener("change", () => {
    restoreCollection(backupInput.files[0]);
    backupInput.value = "";
  });
  sessionExportButton.addEventListener("click", exportSessionCsv);
  clearHistoryButton.addEventListener("click", clearHistory);

  themeButton.addEventListener("click", changeTheme);
  $("#shortcuts-button").addEventListener("click", () => shortcutsDialog.showModal());
  $("#close-shortcuts").addEventListener("click", () => shortcutsDialog.close());
  shortcutsDialog.addEventListener("click", (event) => {
    if (event.target === shortcutsDialog) shortcutsDialog.close();
  });

  window.addEventListener("keydown", (event) => {
    const typing = event.target instanceof HTMLElement
      && (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName));
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "u") {
      event.preventDefault();
      openFilePicker();
    } else if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      shareResult();
    } else if (!typing && event.key === "?") {
      shortcutsDialog.showModal();
    } else if (!typing && event.key === "/") {
      event.preventDefault();
      historySearch.focus();
    } else if (!typing && event.key === "ArrowLeft") {
      moveSelection(-1);
    } else if (!typing && event.key === "ArrowRight") {
      moveSelection(1);
    }
  });

  window.addEventListener("paste", (event) => {
    const images = Array.from(event.clipboardData?.items || [])
      .filter((item) => item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (images.length) {
      event.preventDefault();
      addFiles(images);
      showToast(`${images.length} photo${images.length === 1 ? "" : "s"} added from the clipboard.`);
    }
  });

  clearSessionButton.disabled = false;
  renderQueue();
  renderHistory();
  updateActiveActions(undefined);

  try {
    if (localStorage.getItem(THEME_KEY) === "dark") {
      applyTheme(true, false);
    }
  } catch (error) {
    console.warn("Could not read the theme preference:", error);
  }

  window.addEventListener("error", (event) => {
    if (!window.mobilenet && event.message.toLowerCase().includes("mobilenet")) {
      setModelStatus("error", "Couldn’t load the classifier library");
    }
  });

  window.addEventListener("beforeunload", () => {
    records.forEach((record) => URL.revokeObjectURL(record.url));
  });
})();
