/**
 * Smart Task Manager — Application Logic, State Management & DOM Controller
 * Pure Vanilla JavaScript (ES Module) with window.localStorage persistence,
 * dynamic DOM manipulation, and parent-level event delegation.
 */

export const STORAGE_KEY = 'smart_task_manager_tasks_v1';
export const THEME_STORAGE_KEY = 'smart_task_manager_theme_v1';

export const PRIORITY_WEIGHT = {
  high: 3,
  medium: 2,
  low: 1,
};

const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);

/**
 * Formats a Date object into a local YYYY-MM-DD calendar string.
 */
export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Generates a unique identifier for a task record.
 */
function generateTaskId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Validates and normalizes task form input.
 * Rejects empty/whitespace-only titles and invalid date strings.
 */
export function validateTaskInput({ title, description = '', priority = 'medium', dueDate = '' }) {
  const errors = {};
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanDescription = typeof description === 'string' ? description.trim() : '';
  const cleanPriority = VALID_PRIORITIES.has(priority) ? priority : 'medium';
  const cleanDueDate = typeof dueDate === 'string' ? dueDate.trim() : '';

  if (!cleanTitle) {
    errors.title = 'Please enter a task title.';
  } else if (cleanTitle.length > 120) {
    errors.title = 'Task title must be 120 characters or fewer.';
  }

  if (cleanDueDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDueDate)) {
    errors.dueDate = 'Please select a valid due date.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    cleanData: {
      title: cleanTitle,
      description: cleanDescription,
      priority: cleanPriority,
      dueDate: cleanDueDate,
    },
  };
}

/**
 * Creates a normalized task record object.
 */
export function createTaskRecord(input, now = new Date()) {
  const validation = validateTaskInput(input);
  if (!validation.valid) {
    throw new Error(validation.errors.title || validation.errors.dueDate || 'Invalid task input');
  }

  return {
    id: generateTaskId(),
    title: validation.cleanData.title,
    description: validation.cleanData.description,
    priority: validation.cleanData.priority,
    dueDate: validation.cleanData.dueDate,
    completed: false,
    createdAt: now.toISOString(),
  };
}

/**
 * Returns a new tasks array with the matching task updated.
 */
export function updateTaskRecord(tasks, taskId, updates) {
  const validation = validateTaskInput(updates);
  if (!validation.valid) {
    throw new Error(validation.errors.title || validation.errors.dueDate || 'Invalid task update');
  }

  return tasks.map((task) => {
    if (task.id !== taskId) {
      return task;
    }
    return {
      ...task,
      title: validation.cleanData.title,
      description: validation.cleanData.description,
      priority: validation.cleanData.priority,
      dueDate: validation.cleanData.dueDate,
    };
  });
}

/**
 * Toggles completion state for a task (completed <-> active).
 */
export function toggleTaskRecord(tasks, taskId) {
  return tasks.map((task) =>
    task.id === taskId ? { ...task, completed: !task.completed } : task
  );
}

/**
 * Removes a single task by ID.
 */
export function deleteTaskRecord(tasks, taskId) {
  return tasks.filter((task) => task.id !== taskId);
}

/**
 * Removes all completed tasks and keeps active tasks.
 */
export function clearCompletedRecords(tasks) {
  return tasks.filter((task) => !task.completed);
}

/**
 * Determines whether an active task has passed its due date.
 */
export function isTaskOverdue(task, todayDateStr = getLocalDateString()) {
  if (!task || task.completed || !task.dueDate) {
    return false;
  }
  return task.dueDate < todayDateStr;
}

/**
 * Computes dashboard metrics: total, active, completed, percentage, and overdue count.
 */
export function computeTaskStats(tasks, todayDateStr = getLocalDateString()) {
  const total = tasks.length;
  let completed = 0;
  let overdue = 0;

  for (const task of tasks) {
    if (task.completed) {
      completed += 1;
    } else if (isTaskOverdue(task, todayDateStr)) {
      overdue += 1;
    }
  }

  const active = total - completed;
  const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

  return { total, active, completed, percentage, overdue };
}

/**
 * Filters tasks by status and title search query, then sorts by the active sort option.
 */
export function filterAndSortTasks(
  tasks,
  { filter = 'all', searchQuery = '', sortBy = 'created-desc' } = {}
) {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (filter === 'active' && task.completed) {
      return false;
    }
    if (filter === 'completed' && !task.completed) {
      return false;
    }
    if (normalizedQuery && !task.title.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered];

  sorted.sort((a, b) => {
    if (sortBy === 'priority-desc') {
      const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === 'priority-asc') {
      const diff = (PRIORITY_WEIGHT[a.priority] || 0) - (PRIORITY_WEIGHT[b.priority] || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === 'due-asc') {
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
    } else if (sortBy === 'due-desc') {
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return b.dueDate.localeCompare(a.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
    }

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return sorted;
}

/**
 * Safely parses and sanitizes task records retrieved from localStorage.
 */
export function parseStoredTasks(rawJson) {
  if (rawJson === null || rawJson === undefined || rawJson === '') {
    return { tasks: [], recoveredFromInvalid: false };
  }

  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return { tasks: [], recoveredFromInvalid: true };
    }

    const sanitized = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!title) {
        continue;
      }
      const dueDate =
        typeof item.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate)
          ? item.dueDate
          : '';
      const createdAt =
        typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
          ? item.createdAt
          : new Date().toISOString();

      sanitized.push({
        id: typeof item.id === 'string' && item.id.trim() ? item.id : generateTaskId(),
        title: title.slice(0, 120),
        description: typeof item.description === 'string' ? item.description.slice(0, 500) : '',
        priority: VALID_PRIORITIES.has(item.priority) ? item.priority : 'medium',
        dueDate,
        completed: Boolean(item.completed),
        createdAt,
      });
    }

    return { tasks: sanitized, recoveredFromInvalid: false };
  } catch {
    return { tasks: [], recoveredFromInvalid: true };
  }
}

/**
 * Serializes tasks for localStorage storage.
 */
export function serializeTasks(tasks) {
  return JSON.stringify(tasks);
}

/**
 * Formats an ISO timestamp or YYYY-MM-DD date string for clean display.
 */
export function formatDisplayDate(value) {
  if (!value) {
    return 'No due date';
  }

  // Handle YYYY-MM-DD cleanly in local time to prevent off-by-one timezone shifts
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    const localDate = new Date(year, month - 1, day);
    return localDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Invalid date';
  }
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Builds deterministic starter tasks on the user's first visit.
 */
export function buildSeedTasks(now = new Date()) {
  const offsetDate = (days) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return getLocalDateString(d);
  };

  return [
    {
      id: 'seed-task-1',
      title: 'Audit API authentication & rate-limit rules',
      description: 'Verify token expiration headers and document endpoint limits before release.',
      priority: 'high',
      dueDate: offsetDate(-1),
      completed: false,
      createdAt: new Date(now.getTime() - 1000 * 60 * 60 * 48).toISOString(),
    },
    {
      id: 'seed-task-2',
      title: 'Prepare sprint retrospective slides',
      description: 'Summarize velocity metrics, resolved blockers, and Q1 backlog priorities.',
      priority: 'medium',
      dueDate: offsetDate(2),
      completed: false,
      createdAt: new Date(now.getTime() - 1000 * 60 * 60 * 24).toISOString(),
    },
    {
      id: 'seed-task-3',
      title: 'Update localStorage state persistence schema',
      description: 'Add defensive JSON parsing and automatic migration checks on page load.',
      priority: 'low',
      dueDate: offsetDate(-2),
      completed: true,
      createdAt: new Date(now.getTime() - 1000 * 60 * 60 * 72).toISOString(),
    },
  ];
}

/* ==========================================================================
   Browser Application Controller (runs only when DOM is available)
   ========================================================================== */

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const initApp = () => {
    // Application State
    const state = {
      tasks: [],
      filter: 'all',
      searchQuery: '',
      sortBy: 'created-desc',
      theme: 'light',
      pendingConfirmAction: null,
    };

    // DOM Element References
    const htmlEl = document.documentElement;
    const themeToggleBtn = document.getElementById('theme-toggle');
    const themeToggleLabel = document.getElementById('theme-toggle-label');

    const statTotalEl = document.getElementById('stat-total');
    const statActiveEl = document.getElementById('stat-active');
    const statCompletedEl = document.getElementById('stat-completed');
    const statPercentageEl = document.getElementById('stat-percentage');
    const progressBarEl = document.getElementById('completion-progress-bar');
    const overdueBannerEl = document.getElementById('overdue-banner');
    const overdueSummaryTextEl = document.getElementById('overdue-summary-text');

    const taskFormEl = document.getElementById('task-form');
    const titleInputEl = document.getElementById('task-title');
    const descriptionInputEl = document.getElementById('task-description');
    const prioritySelectEl = document.getElementById('task-priority');
    const dueDateInputEl = document.getElementById('task-due-date');
    const titleErrorEl = document.getElementById('title-error');
    const dueDateErrorEl = document.getElementById('due-date-error');

    const filterGroupEl = document.querySelector('.filter-group');
    const searchInputEl = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const sortSelectEl = document.getElementById('sort-select');
    const clearCompletedBtn = document.getElementById('clear-completed-btn');
    const resultsSummaryEl = document.getElementById('results-summary');

    const taskListEl = document.getElementById('task-list');
    const emptyStateEl = document.getElementById('empty-state');
    const emptyTitleEl = document.getElementById('empty-state-title');
    const emptyMessageEl = document.getElementById('empty-state-message');
    const emptyActionBtn = document.getElementById('empty-action-btn');

    const editModalEl = document.getElementById('edit-modal');
    const editFormEl = document.getElementById('edit-task-form');
    const editIdInputEl = document.getElementById('edit-task-id');
    const editTitleInputEl = document.getElementById('edit-task-title');
    const editDescriptionInputEl = document.getElementById('edit-task-description');
    const editPrioritySelectEl = document.getElementById('edit-task-priority');
    const editDueDateInputEl = document.getElementById('edit-task-due-date');
    const editTitleErrorEl = document.getElementById('edit-title-error');
    const closeEditModalBtn = document.getElementById('close-edit-modal');
    const cancelEditBtn = document.getElementById('cancel-edit-btn');

    const confirmModalEl = document.getElementById('confirm-modal');
    const confirmTitleEl = document.getElementById('confirm-modal-title');
    const confirmMessageEl = document.getElementById('confirm-modal-message');
    const closeConfirmModalBtn = document.getElementById('close-confirm-modal');
    const cancelConfirmBtn = document.getElementById('cancel-confirm-btn');
    const acceptConfirmBtn = document.getElementById('accept-confirm-btn');

    const toastContainerEl = document.getElementById('toast-container');

    /* ----------------------------------------------------------------------
       Storage Helpers
       ---------------------------------------------------------------------- */
    function saveTasksToStorage() {
      try {
        window.localStorage.setItem(STORAGE_KEY, serializeTasks(state.tasks));
      } catch {
        showToast('Could not save tasks to localStorage.', 'danger');
      }
    }

    function loadTasksFromStorage() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === null) {
          state.tasks = buildSeedTasks();
          saveTasksToStorage();
          return;
        }
        const { tasks, recoveredFromInvalid } = parseStoredTasks(raw);
        state.tasks = tasks;
        if (recoveredFromInvalid) {
          saveTasksToStorage();
          showToast('Reset corrupted local task data safely.', 'info');
        }
      } catch {
        state.tasks = [];
      }
    }

    function applyTheme(theme) {
      const normalized = theme === 'dark' ? 'dark' : 'light';
      state.theme = normalized;
      htmlEl.setAttribute('data-theme', normalized);

      const isDark = normalized === 'dark';
      themeToggleBtn.setAttribute('aria-pressed', String(isDark));
      themeToggleBtn.setAttribute(
        'aria-label',
        isDark ? 'Switch to light mode' : 'Switch to dark mode'
      );
      themeToggleLabel.textContent = isDark ? 'Light Mode' : 'Dark Mode';

      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
      } catch {
        // Ignore storage write errors for theme preference
      }
    }

    function loadThemeFromStorage() {
      try {
        const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (storedTheme === 'dark' || storedTheme === 'light') {
          applyTheme(storedTheme);
          return;
        }
      } catch {
        // Fallback to light theme
      }
      applyTheme('light');
    }

    /* ----------------------------------------------------------------------
       Toast Notification System (Dynamic DOM Elements)
       ---------------------------------------------------------------------- */
    function showToast(message, variant = 'info') {
      while (toastContainerEl.children.length >= 2) {
        toastContainerEl.firstElementChild.remove();
      }

      const toastEl = document.createElement('div');
      toastEl.classList.add('toast', `toast-${variant}`);
      toastEl.setAttribute('role', 'status');

      const messageSpan = document.createElement('span');
      messageSpan.textContent = message;

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.classList.add('toast-close');
      closeBtn.setAttribute('aria-label', 'Dismiss notification');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', () => {
        toastEl.remove();
      });

      toastEl.appendChild(messageSpan);
      toastEl.appendChild(closeBtn);
      toastContainerEl.appendChild(toastEl);

      window.setTimeout(() => {
        if (toastEl.isConnected) {
          toastEl.remove();
        }
      }, 3200);
    }

    /* ----------------------------------------------------------------------
       Dashboard Stats & Empty State Rendering
       ---------------------------------------------------------------------- */
    function renderStats() {
      const todayStr = getLocalDateString();
      const stats = computeTaskStats(state.tasks, todayStr);

      statTotalEl.textContent = String(stats.total);
      statActiveEl.textContent = String(stats.active);
      statCompletedEl.textContent = String(stats.completed);
      statPercentageEl.textContent = `${stats.percentage}%`;
      progressBarEl.style.width = `${stats.percentage}%`;
      progressBarEl.style.opacity = stats.percentage === 0 ? '0' : '1';

      clearCompletedBtn.disabled = stats.completed === 0;

      if (stats.overdue > 0) {
        overdueBannerEl.classList.remove('hidden');
        overdueSummaryTextEl.textContent =
          stats.overdue === 1 ? '1 overdue task' : `${stats.overdue} overdue tasks`;
      } else {
        overdueBannerEl.classList.add('hidden');
      }
    }

    function updateEmptyState(visibleCount) {
      if (visibleCount > 0) {
        emptyStateEl.classList.add('hidden');
        taskListEl.classList.remove('hidden');
        return;
      }

      taskListEl.classList.add('hidden');
      emptyStateEl.classList.remove('hidden');

      if (state.tasks.length === 0) {
        emptyTitleEl.textContent = 'No tasks yet';
        emptyMessageEl.textContent =
          'Create your first task using the form to start tracking priorities and deadlines.';
        emptyActionBtn.textContent = 'Create First Task';
        emptyActionBtn.dataset.emptyAction = 'focus-create';
      } else {
        emptyTitleEl.textContent = 'No matching tasks';
        emptyMessageEl.textContent =
          'Try adjusting your active filter or clearing your search query to see other tasks.';
        emptyActionBtn.textContent = 'Show All Tasks';
        emptyActionBtn.dataset.emptyAction = 'reset-filters';
      }
    }

    /* ----------------------------------------------------------------------
       Dynamic Task Card Creation (createElement, appendChild, classList, textContent)
       ---------------------------------------------------------------------- */
    function createTaskCardElement(task, todayStr) {
      const overdue = isTaskOverdue(task, todayStr);

      const li = document.createElement('li');
      li.classList.add('task-card');
      li.dataset.taskId = task.id;
      if (task.completed) {
        li.classList.add('is-completed');
      }
      if (overdue) {
        li.classList.add('is-overdue');
      }

      // Left side: checkbox + content
      const mainDiv = document.createElement('div');
      mainDiv.classList.add('task-card-main');

      const checkboxWrap = document.createElement('div');
      checkboxWrap.classList.add('task-checkbox-wrap');

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.classList.add('task-checkbox');
      checkbox.checked = task.completed;
      checkbox.dataset.action = 'toggle';
      checkbox.dataset.taskId = task.id;
      checkbox.setAttribute(
        'aria-label',
        task.completed
          ? `Mark "${task.title}" as active`
          : `Mark "${task.title}" as completed`
      );

      checkboxWrap.appendChild(checkbox);

      const contentDiv = document.createElement('div');
      contentDiv.classList.add('task-content');

      const titleEl = document.createElement('h3');
      titleEl.classList.add('task-title');
      titleEl.textContent = task.title;
      contentDiv.appendChild(titleEl);

      if (task.description) {
        const descEl = document.createElement('p');
        descEl.classList.add('task-description');
        descEl.textContent = task.description;
        contentDiv.appendChild(descEl);
      }

      // Metadata row (clean unboxed text with typographic separators)
      const metaDiv = document.createElement('div');
      metaDiv.classList.add('task-meta');

      const appendMetaSeparator = () => {
        const sep = document.createElement('span');
        sep.classList.add('meta-sep');
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '·';
        metaDiv.appendChild(sep);
      };

      const prioritySpan = document.createElement('span');
      prioritySpan.classList.add('meta-priority', `meta-priority-${task.priority}`);
      const priorityLabel =
        task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
      prioritySpan.textContent = `${priorityLabel} Priority`;
      metaDiv.appendChild(prioritySpan);

      appendMetaSeparator();

      const statusSpan = document.createElement('span');
      statusSpan.classList.add(
        'meta-status',
        task.completed ? 'meta-status-completed' : 'meta-status-active'
      );
      statusSpan.textContent = task.completed ? 'Completed' : 'Active';
      metaDiv.appendChild(statusSpan);

      appendMetaSeparator();

      const dueSpan = document.createElement('span');
      dueSpan.classList.add('meta-date');
      dueSpan.textContent = task.dueDate
        ? `Due ${formatDisplayDate(task.dueDate)}`
        : 'No due date';
      metaDiv.appendChild(dueSpan);

      if (overdue) {
        appendMetaSeparator();
        const overdueSpan = document.createElement('span');
        overdueSpan.classList.add('meta-overdue');
        overdueSpan.textContent = 'Overdue';
        metaDiv.appendChild(overdueSpan);
      }

      appendMetaSeparator();

      const createdSpan = document.createElement('span');
      createdSpan.classList.add('meta-date');
      createdSpan.textContent = `Created ${formatDisplayDate(task.createdAt)}`;
      metaDiv.appendChild(createdSpan);

      contentDiv.appendChild(metaDiv);

      mainDiv.appendChild(checkboxWrap);
      mainDiv.appendChild(contentDiv);

      // Right side: Edit and Delete actions
      const actionsDiv = document.createElement('div');
      actionsDiv.classList.add('task-actions');

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.classList.add('task-action-btn');
      editBtn.dataset.action = 'edit';
      editBtn.dataset.taskId = task.id;
      editBtn.setAttribute('aria-label', `Edit "${task.title}"`);
      editBtn.textContent = 'Edit';

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.classList.add('task-action-btn', 'is-delete');
      deleteBtn.dataset.action = 'delete';
      deleteBtn.dataset.taskId = task.id;
      deleteBtn.setAttribute('aria-label', `Delete "${task.title}"`);
      deleteBtn.textContent = 'Delete';

      actionsDiv.appendChild(editBtn);
      actionsDiv.appendChild(deleteBtn);

      li.appendChild(mainDiv);
      li.appendChild(actionsDiv);

      return li;
    }

    function renderTasks() {
      const todayStr = getLocalDateString();
      const visibleTasks = filterAndSortTasks(state.tasks, {
        filter: state.filter,
        searchQuery: state.searchQuery,
        sortBy: state.sortBy,
      });

      // Clear previous list items cleanly
      while (taskListEl.firstChild) {
        taskListEl.firstChild.remove();
      }

      const fragment = document.createDocumentFragment();
      for (const task of visibleTasks) {
        fragment.appendChild(createTaskCardElement(task, todayStr));
      }
      taskListEl.appendChild(fragment);

      resultsSummaryEl.textContent =
        visibleTasks.length === 1
          ? 'Showing 1 task'
          : `Showing ${visibleTasks.length} tasks`;

      updateEmptyState(visibleTasks.length);
      renderStats();
    }

    /* ----------------------------------------------------------------------
       Modal Helpers (Edit & Confirmation)
       ---------------------------------------------------------------------- */
    function openDialog(dialogEl) {
      if (typeof dialogEl.showModal === 'function') {
        if (!dialogEl.open) {
          dialogEl.showModal();
        }
      } else {
        dialogEl.setAttribute('open', '');
      }
    }

    function closeDialog(dialogEl) {
      if (typeof dialogEl.close === 'function') {
        if (dialogEl.open) {
          dialogEl.close();
        }
      } else {
        dialogEl.removeAttribute('open');
      }
    }

    function openEditModal(taskId) {
      const task = state.tasks.find((item) => item.id === taskId);
      if (!task) return;

      editIdInputEl.value = task.id;
      editTitleInputEl.value = task.title;
      editDescriptionInputEl.value = task.description || '';
      editPrioritySelectEl.value = task.priority;
      editDueDateInputEl.value = task.dueDate || '';
      editTitleErrorEl.textContent = '';
      editTitleInputEl.classList.remove('is-invalid');

      openDialog(editModalEl);
      editTitleInputEl.focus();
    }

    function openConfirmModal({ title, message, confirmLabel, onConfirm }) {
      confirmTitleEl.textContent = title;
      confirmMessageEl.textContent = message;
      acceptConfirmBtn.textContent = confirmLabel;
      state.pendingConfirmAction = onConfirm;
      openDialog(confirmModalEl);
      acceptConfirmBtn.focus();
    }

    /* ----------------------------------------------------------------------
       Event Handlers & Event Delegation
       ---------------------------------------------------------------------- */
    function handleCreateSubmit(event) {
      event.preventDefault();

      const validation = validateTaskInput({
        title: titleInputEl.value,
        description: descriptionInputEl.value,
        priority: prioritySelectEl.value,
        dueDate: dueDateInputEl.value,
      });

      titleErrorEl.textContent = validation.errors.title || '';
      dueDateErrorEl.textContent = validation.errors.dueDate || '';
      titleInputEl.classList.toggle('is-invalid', Boolean(validation.errors.title));
      dueDateInputEl.classList.toggle('is-invalid', Boolean(validation.errors.dueDate));

      if (!validation.valid) {
        if (validation.errors.title) {
          titleInputEl.focus();
        } else if (validation.errors.dueDate) {
          dueDateInputEl.focus();
        }
        showToast('Please enter a valid task title before adding.', 'danger');
        return;
      }

      const newTask = createTaskRecord(validation.cleanData);
      state.tasks.unshift(newTask);
      saveTasksToStorage();

      taskFormEl.reset();
      prioritySelectEl.value = 'medium';
      renderTasks();
      showToast(`Added "${newTask.title}".`, 'success');
      titleInputEl.focus();
    }

    function handleEditSubmit(event) {
      event.preventDefault();

      const taskId = editIdInputEl.value;
      const validation = validateTaskInput({
        title: editTitleInputEl.value,
        description: editDescriptionInputEl.value,
        priority: editPrioritySelectEl.value,
        dueDate: editDueDateInputEl.value,
      });

      editTitleErrorEl.textContent = validation.errors.title || '';
      editTitleInputEl.classList.toggle('is-invalid', Boolean(validation.errors.title));

      if (!validation.valid) {
        editTitleInputEl.focus();
        return;
      }

      state.tasks = updateTaskRecord(state.tasks, taskId, validation.cleanData);
      saveTasksToStorage();
      closeDialog(editModalEl);
      renderTasks();
      showToast('Task updated.', 'success');
    }

    // Event Delegation on Parent Task List Container for Edit and Delete buttons
    function handleTaskListClick(event) {
      const actionBtn = event.target.closest('button[data-action]');
      if (!actionBtn || !taskListEl.contains(actionBtn)) {
        return;
      }

      const { action, taskId } = actionBtn.dataset;
      if (!taskId) return;

      if (action === 'edit') {
        openEditModal(taskId);
      } else if (action === 'delete') {
        const targetTask = state.tasks.find((item) => item.id === taskId);
        if (!targetTask) return;

        openConfirmModal({
          title: 'Delete Task',
          message: `Delete "${targetTask.title}"? This action cannot be undone.`,
          confirmLabel: 'Delete Task',
          onConfirm: () => {
            state.tasks = deleteTaskRecord(state.tasks, taskId);
            saveTasksToStorage();

            // Remove DOM card directly with element.remove() then refresh stats/summary
            const cardEl = taskListEl.querySelector(`li[data-task-id="${CSS.escape(taskId)}"]`);
            if (cardEl) {
              cardEl.remove();
            }

            const remainingVisible = taskListEl.children.length;
            resultsSummaryEl.textContent =
              remainingVisible === 1
                ? 'Showing 1 task'
                : `Showing ${remainingVisible} tasks`;
            updateEmptyState(remainingVisible);
            renderStats();
            showToast(`Deleted "${targetTask.title}".`, 'info');
          },
        });
      }
    }

    // Event Delegation on Parent Task List Container for Completion Checkbox
    function handleTaskListChange(event) {
      const checkbox = event.target.closest('input[type="checkbox"][data-action="toggle"]');
      if (!checkbox || !taskListEl.contains(checkbox)) {
        return;
      }

      const { taskId } = checkbox.dataset;
      if (!taskId) return;

      state.tasks = toggleTaskRecord(state.tasks, taskId);
      saveTasksToStorage();

      const updatedTask = state.tasks.find((item) => item.id === taskId);
      renderTasks();

      if (updatedTask) {
        showToast(
          updatedTask.completed
            ? `Completed "${updatedTask.title}".`
            : `Reactivated "${updatedTask.title}".`,
          updatedTask.completed ? 'success' : 'info'
        );
      }
    }

    function setActiveFilter(nextFilter) {
      state.filter = nextFilter;
      const buttons = filterGroupEl.querySelectorAll('.filter-btn');
      buttons.forEach((btn) => {
        const isCurrent = btn.dataset.filter === nextFilter;
        btn.classList.toggle('is-active', isCurrent);
        btn.setAttribute('aria-pressed', String(isCurrent));
      });
      renderTasks();
    }

    /* ----------------------------------------------------------------------
       Wire Static Listeners & Initialize
       ---------------------------------------------------------------------- */
    themeToggleBtn.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    taskFormEl.addEventListener('submit', handleCreateSubmit);

    titleInputEl.addEventListener('input', () => {
      if (titleInputEl.value.trim()) {
        titleErrorEl.textContent = '';
        titleInputEl.classList.remove('is-invalid');
      }
    });

    editTitleInputEl.addEventListener('input', () => {
      if (editTitleInputEl.value.trim()) {
        editTitleErrorEl.textContent = '';
        editTitleInputEl.classList.remove('is-invalid');
      }
    });

    // Parent-container Event Delegation
    taskListEl.addEventListener('click', handleTaskListClick);
    taskListEl.addEventListener('change', handleTaskListChange);

    // Filter button delegation
    filterGroupEl.addEventListener('click', (event) => {
      const btn = event.target.closest('.filter-btn[data-filter]');
      if (!btn) return;
      setActiveFilter(btn.dataset.filter);
    });

    searchInputEl.addEventListener('input', () => {
      state.searchQuery = searchInputEl.value;
      clearSearchBtn.classList.toggle('hidden', state.searchQuery.length === 0);
      renderTasks();
    });

    clearSearchBtn.addEventListener('click', () => {
      searchInputEl.value = '';
      state.searchQuery = '';
      clearSearchBtn.classList.add('hidden');
      renderTasks();
      searchInputEl.focus();
    });

    sortSelectEl.addEventListener('change', () => {
      state.sortBy = sortSelectEl.value;
      renderTasks();
    });

    clearCompletedBtn.addEventListener('click', () => {
      const completedCount = state.tasks.filter((task) => task.completed).length;
      if (completedCount === 0) return;

      openConfirmModal({
        title: 'Clear Completed Tasks',
        message: `Remove ${completedCount} completed ${
          completedCount === 1 ? 'task' : 'tasks'
        } from your list?`,
        confirmLabel: 'Clear Completed',
        onConfirm: () => {
          state.tasks = clearCompletedRecords(state.tasks);
          saveTasksToStorage();
          renderTasks();
          showToast(
            `Cleared ${completedCount} completed ${
              completedCount === 1 ? 'task' : 'tasks'
            }.`,
            'info'
          );
        },
      });
    });

    emptyActionBtn.addEventListener('click', () => {
      if (emptyActionBtn.dataset.emptyAction === 'reset-filters') {
        searchInputEl.value = '';
        state.searchQuery = '';
        clearSearchBtn.classList.add('hidden');
        setActiveFilter('all');
      } else {
        titleInputEl.focus();
        titleInputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    editFormEl.addEventListener('submit', handleEditSubmit);
    closeEditModalBtn.addEventListener('click', () => closeDialog(editModalEl));
    cancelEditBtn.addEventListener('click', () => closeDialog(editModalEl));

    closeConfirmModalBtn.addEventListener('click', () => {
      state.pendingConfirmAction = null;
      closeDialog(confirmModalEl);
    });
    cancelConfirmBtn.addEventListener('click', () => {
      state.pendingConfirmAction = null;
      closeDialog(confirmModalEl);
    });
    acceptConfirmBtn.addEventListener('click', () => {
      const callback = state.pendingConfirmAction;
      state.pendingConfirmAction = null;
      closeDialog(confirmModalEl);
      if (typeof callback === 'function') {
        callback();
      }
    });

    // Close dialogs when clicking backdrop
    [editModalEl, confirmModalEl].forEach((dialogEl) => {
      dialogEl.addEventListener('click', (event) => {
        if (event.target === dialogEl) {
          closeDialog(dialogEl);
        }
      });
    });

    // Boot application
    loadThemeFromStorage();
    loadTasksFromStorage();
    renderTasks();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}
