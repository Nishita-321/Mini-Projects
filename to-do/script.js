const STORAGE_KEY = "daylist-tasks";
const HISTORY_KEY = "daylist-history";
const HISTORY_DURATION = 7 * 24 * 60 * 60 * 1000;

const taskForm = document.querySelector("#taskForm");
const taskInput = document.querySelector("#taskInput");
const taskList = document.querySelector("#taskList");
const taskTemplate = document.querySelector("#taskTemplate");
const historyTemplate = document.querySelector("#historyTemplate");
const emptyState = document.querySelector("#emptyState");
const remainingCount = document.querySelector("#remainingCount");
const remainingLabel = document.querySelector("#remainingLabel");
const progressBar = document.querySelector("#progressBar");
const progressText = document.querySelector("#progressText");
const clearCompleted = document.querySelector("#clearCompleted");
const filters = document.querySelectorAll(".filter");
const searchInput = document.querySelector("#searchInput");
const clearSearch = document.querySelector("#clearSearch");
const sortControl = document.querySelector("#sortControl");
const sortSelect = document.querySelector("#sortSelect");
const historyToggle = document.querySelector("#historyToggle");
const historyPopover = document.querySelector("#historyPopover");
const historyClose = document.querySelector("#historyClose");
const historyCalendar = document.querySelector("#historyCalendar");
const historyList = document.querySelector("#historyList");
const historyEmpty = document.querySelector("#historyEmpty");
const historySelectedDate = document.querySelector("#historySelectedDate");

let tasks = loadTasks();
let history = loadHistory();
saveHistory();
let currentFilter = "all";
let searchQuery = "";
let sortMode = "default";
let draggedTaskId = null;
let selectedHistoryDate = getDateKey(new Date());

function loadTasks() {
  try {
    const storedTasks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    return storedTasks.map((task) => ({ ...task, deleted: task.deleted || false }));
  } catch {
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadHistory() {
  try {
    const storedHistory = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    return storedHistory.filter((entry) => Date.now() - entry.completedAt < HISTORY_DURATION);
  } catch {
    return [];
  }
}

function saveHistory() {
  history = history.filter((entry) => Date.now() - entry.completedAt < HISTORY_DURATION);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function addHistoryEntry(task) {
  history.unshift({
    id: `${task.id}-${Date.now()}`,
    taskId: task.id,
    text: task.text,
    completedAt: Date.now()
  });
  saveHistory();
  renderHistoryCalendar();
}

function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getLastSevenDays() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return date;
  });
}

function renderHistoryCalendar() {
  historyCalendar.replaceChildren();

  getLastSevenDays().forEach((date) => {
    const key = getDateKey(date);
    const hasActivity = history.some((entry) => getDateKey(new Date(entry.completedAt)) === key);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-day";
    button.classList.toggle("active", key === selectedHistoryDate);
    button.classList.toggle("has-activity", hasActivity);
    button.dataset.date = key;
    button.setAttribute("aria-label", new Intl.DateTimeFormat("en", {
      weekday: "long",
      month: "long",
      day: "numeric"
    }).format(date));
    button.innerHTML = `
      <span class="history-day-name">${new Intl.DateTimeFormat("en", { weekday: "short" }).format(date)}</span>
      <span class="history-day-number">${date.getDate()}</span>
    `;
    historyCalendar.append(button);
  });

  renderHistoryDay();
}

function renderHistoryDay() {
  historyList.replaceChildren();
  const entries = history.filter(
    (entry) => getDateKey(new Date(entry.completedAt)) === selectedHistoryDate
  );
  const selectedDate = new Date(`${selectedHistoryDate}T00:00:00`);

  historySelectedDate.textContent = new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).format(selectedDate);

  entries.forEach((entry) => {
    const item = historyTemplate.content.firstElementChild.cloneNode(true);
    item.querySelector(".task-text").textContent = entry.text;
    item.querySelector(".history-date").textContent = new Intl.DateTimeFormat("en", {
      hour: "numeric",
      minute: "2-digit"
    }).format(new Date(entry.completedAt));
    historyList.append(item);
  });

  historyEmpty.hidden = entries.length !== 0;
  historyList.hidden = entries.length === 0;
}

function createTask(text) {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    text,
    completed: false,
    deleted: false,
    createdAt: Date.now()
  };
}

function getVisibleTasks() {
  let visibleTasks;

  if (currentFilter === "active") {
    visibleTasks = tasks.filter((task) => !task.completed && !task.deleted);
  } else if (currentFilter === "completed") {
    visibleTasks = tasks.filter((task) => task.completed && !task.deleted);
  } else if (currentFilter === "deleted") {
    visibleTasks = tasks.filter((task) => task.deleted);
  } else {
    visibleTasks = tasks.filter((task) => !task.deleted);
  }

  if (searchQuery) {
    visibleTasks = visibleTasks.filter((task) =>
      task.text.toLowerCase().includes(searchQuery)
    );
  }

  if (currentFilter === "all" && sortMode !== "default") {
    visibleTasks = [...visibleTasks].sort((a, b) => {
      if (a.completed === b.completed) return 0;
      if (sortMode === "active-first") return a.completed ? 1 : -1;
      return a.completed ? -1 : 1;
    });
  }

  return visibleTasks;
}

function render() {
  taskList.replaceChildren();
  const visibleTasks = getVisibleTasks();

  visibleTasks.forEach((task) => {
    const item = taskTemplate.content.firstElementChild.cloneNode(true);
    const text = item.querySelector(".task-text");
    const editInput = item.querySelector(".edit-input");
    const checkButton = item.querySelector(".check-button");

    item.dataset.id = task.id;
    item.classList.toggle("completed", task.completed);
    item.classList.toggle("deleted", task.deleted);
    item.draggable = !task.deleted && !(currentFilter === "all" && sortMode !== "default");
    text.textContent = task.text;
    editInput.value = task.text;
    checkButton.setAttribute(
      "aria-label",
      task.completed ? "Mark task active" : "Mark task complete"
    );

    taskList.append(item);
  });

  const currentTasks = tasks.filter((task) => !task.deleted);
  const completed = currentTasks.filter((task) => task.completed).length;
  const remaining = currentTasks.length - completed;
  const progress = currentTasks.length
    ? Math.round((completed / currentTasks.length) * 100)
    : 0;

  remainingCount.textContent = remaining;
  remainingLabel.textContent = remaining === 1 ? "task" : "tasks";
  progressBar.style.width = `${progress}%`;
  progressText.textContent = `${progress}% complete`;
  clearCompleted.hidden = currentFilter !== "completed";
  clearCompleted.disabled = completed === 0;
  sortControl.hidden = currentFilter !== "all";

  emptyState.hidden = visibleTasks.length !== 0;
  taskList.hidden = visibleTasks.length === 0;

  const emptyHeading = emptyState.querySelector("h2");
  const emptyMessage = emptyState.querySelector("p");
  if (searchQuery) {
    emptyHeading.textContent = "No matches.";
    emptyMessage.textContent = "Try a different search term.";
  } else if (currentFilter === "deleted") {
    emptyHeading.textContent = "Trash is empty.";
    emptyMessage.textContent = "Deleted tasks will appear here.";
  } else {
    emptyHeading.textContent = "All clear.";
    emptyMessage.textContent = "Add a task and make a little progress.";
  }
}

function updateTask(id, changes) {
  tasks = tasks.map((task) => task.id === id ? { ...task, ...changes } : task);
  saveTasks();
  render();
}

function launchConfetti(originX, originY) {
  const canvas = document.createElement("canvas");
  canvas.className = "confetti-layer";
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.append(canvas);

  const ctx = canvas.getContext("2d");
  const colors = ["#e4a47f", "#64735c", "#f0c27a", "#7ea18a", "#d98b7a", "#20231f"];
  const pieces = Array.from({ length: 80 }, () => {
    const angle = (Math.random() * Math.PI) - Math.PI / 2;
    const speed = 6 + Math.random() * 8;
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1),
      vy: Math.sin(angle) * speed - 4,
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      gravity: 0.18 + Math.random() * 0.08,
      life: 1
    };
  });

  let frame = 0;
  function animate() {
    frame += 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    pieces.forEach((piece) => {
      piece.vy += piece.gravity;
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.vx *= 0.99;
      piece.rotation += piece.spin;
      piece.life -= 0.012;

      if (piece.life <= 0) return;

      ctx.save();
      ctx.globalAlpha = Math.max(piece.life, 0);
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rotation);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.6);
      ctx.restore();
    });

    if (frame < 90) {
      requestAnimationFrame(animate);
    } else {
      canvas.remove();
    }
  }

  requestAnimationFrame(animate);
}

function beginEditing(item) {
  if (item.classList.contains("completed")) return;
  item.classList.add("editing");
  const input = item.querySelector(".edit-input");
  input.focus();
  input.select();
}

function finishEditing(item) {
  const value = item.querySelector(".edit-input").value.trim();
  if (value) {
    updateTask(item.dataset.id, { text: value });
  } else {
    render();
  }
}

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = taskInput.value.trim();
  if (!text) return;

  tasks.unshift(createTask(text));
  saveTasks();
  taskInput.value = "";
  currentFilter = "all";
  filters.forEach((filter) => filter.classList.toggle("active", filter.dataset.filter === "all"));
  render();
  taskInput.focus();
});

taskList.addEventListener("click", (event) => {
  const item = event.target.closest(".task-item");
  if (!item) return;

  const task = tasks.find(({ id }) => id === item.dataset.id);
  if (!task) return;

  if (event.target.closest(".check-button")) {
    const willComplete = !task.completed;
    if (willComplete) {
      const rect = event.target.closest(".check-button").getBoundingClientRect();
      launchConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
      addHistoryEntry(task);
    }
    updateTask(task.id, { completed: willComplete });
  } else if (event.target.closest(".delete-button")) {
    updateTask(task.id, { deleted: true });
  } else if (event.target.closest(".restore-button")) {
    updateTask(task.id, { deleted: false });
  } else if (event.target.closest(".permanent-delete-button")) {
    if (!window.confirm(`Permanently delete "${task.text}"? This cannot be undone.`)) return;
    tasks = tasks.filter(({ id }) => id !== task.id);
    saveTasks();
    render();
  } else if (event.target.closest(".edit-button") && !task.completed) {
    beginEditing(item);
  }
});

taskList.addEventListener("keydown", (event) => {
  if (!event.target.matches(".edit-input")) return;
  const item = event.target.closest(".task-item");

  if (event.key === "Enter") finishEditing(item);
  if (event.key === "Escape") render();
});

taskList.addEventListener("focusout", (event) => {
  if (event.target.matches(".edit-input")) {
    finishEditing(event.target.closest(".task-item"));
  }
});

filters.forEach((filter) => {
  filter.addEventListener("click", () => {
    currentFilter = filter.dataset.filter;
    filters.forEach((button) => button.classList.toggle("active", button === filter));
    render();
  });
});

historyToggle.addEventListener("click", () => {
  const willOpen = historyPopover.hidden;
  historyPopover.hidden = !willOpen;
  historyToggle.setAttribute("aria-expanded", String(willOpen));
  if (willOpen) renderHistoryCalendar();
});

historyClose.addEventListener("click", () => {
  historyPopover.hidden = true;
  historyToggle.setAttribute("aria-expanded", "false");
  historyToggle.focus();
});

historyCalendar.addEventListener("click", (event) => {
  const day = event.target.closest(".history-day");
  if (!day) return;
  selectedHistoryDate = day.dataset.date;
  renderHistoryCalendar();
});

document.addEventListener("click", (event) => {
  if (
    historyPopover.hidden ||
    historyPopover.contains(event.target) ||
    historyToggle.contains(event.target)
  ) return;

  historyPopover.hidden = true;
  historyToggle.setAttribute("aria-expanded", "false");
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || historyPopover.hidden) return;
  historyPopover.hidden = true;
  historyToggle.setAttribute("aria-expanded", "false");
  historyToggle.focus();
});

sortSelect.addEventListener("change", () => {
  sortMode = sortSelect.value;
  render();
});

clearCompleted.addEventListener("click", () => {
  tasks = tasks.map((task) => (
    task.completed && !task.deleted ? { ...task, deleted: true } : task
  ));
  saveTasks();
  render();
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim().toLowerCase();
  clearSearch.hidden = !searchQuery;
  render();
});

clearSearch.addEventListener("click", () => {
  searchInput.value = "";
  searchQuery = "";
  clearSearch.hidden = true;
  render();
  searchInput.focus();
});

taskList.addEventListener("dragstart", (event) => {
  const item = event.target.closest(".task-item");
  if (
    !item ||
    item.classList.contains("deleted") ||
    (currentFilter === "all" && sortMode !== "default")
  ) {
    event.preventDefault();
    return;
  }

  draggedTaskId = item.dataset.id;
  item.classList.add("dragging");
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", draggedTaskId);
});

taskList.addEventListener("dragover", (event) => {
  const target = event.target.closest(".task-item");
  if (!target || target.dataset.id === draggedTaskId || target.classList.contains("deleted")) return;

  event.preventDefault();
  taskList.querySelectorAll(".drag-over").forEach((item) => item.classList.remove("drag-over"));
  target.classList.add("drag-over");
});

taskList.addEventListener("drop", (event) => {
  const target = event.target.closest(".task-item");
  if (!target || !draggedTaskId || target.dataset.id === draggedTaskId) return;
  event.preventDefault();

  const fromIndex = tasks.findIndex((task) => task.id === draggedTaskId);
  const targetIndex = tasks.findIndex((task) => task.id === target.dataset.id);
  const [movedTask] = tasks.splice(fromIndex, 1);
  tasks.splice(targetIndex, 0, movedTask);
  saveTasks();
  render();
});

taskList.addEventListener("dragend", () => {
  draggedTaskId = null;
  taskList.querySelectorAll(".dragging, .drag-over").forEach((item) => {
    item.classList.remove("dragging", "drag-over");
  });
});

document.querySelector("#todayDate").textContent = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric"
}).format(new Date());

renderHistoryCalendar();
render();
