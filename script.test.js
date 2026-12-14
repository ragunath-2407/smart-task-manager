import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateTaskInput,
  createTaskRecord,
  updateTaskRecord,
  toggleTaskRecord,
  deleteTaskRecord,
  clearCompletedRecords,
  isTaskOverdue,
  computeTaskStats,
  filterAndSortTasks,
  parseStoredTasks,
  serializeTasks,
} from './script.js';

test('validateTaskInput rejects empty or whitespace-only titles', () => {
  const emptyResult = validateTaskInput({ title: '   ', priority: 'high' });
  assert.equal(emptyResult.valid, false);
  assert.ok(emptyResult.errors.title);

  const validResult = validateTaskInput({
    title: '  Ship Task Manager  ',
    description: '  Complete QA  ',
    priority: 'high',
    dueDate: '2026-12-20',
  });
  assert.equal(validResult.valid, true);
  assert.equal(validResult.cleanData.title, 'Ship Task Manager');
  assert.equal(validResult.cleanData.description, 'Complete QA');
});

test('create, update, toggle, delete, and clearCompleted manage immutable state', () => {
  const created = createTaskRecord(
    {
      title: 'Draft specification',
      description: 'Write core acceptance checks',
      priority: 'medium',
      dueDate: '2026-12-22',
    },
    new Date('2026-12-14T10:00:00.000Z')
  );

  assert.equal(created.completed, false);
  assert.equal(created.priority, 'medium');

  let tasks = [created];

  tasks = updateTaskRecord(tasks, created.id, {
    title: 'Finalize specification',
    description: 'Updated description',
    priority: 'high',
    dueDate: '2026-12-18',
  });
  assert.equal(tasks[0].title, 'Finalize specification');
  assert.equal(tasks[0].priority, 'high');

  tasks = toggleTaskRecord(tasks, created.id);
  assert.equal(tasks[0].completed, true);

  tasks = toggleTaskRecord(tasks, created.id);
  assert.equal(tasks[0].completed, false);

  tasks = toggleTaskRecord(tasks, created.id);
  const afterClear = clearCompletedRecords(tasks);
  assert.equal(afterClear.length, 0);

  const afterDelete = deleteTaskRecord([created], created.id);
  assert.equal(afterDelete.length, 0);
});

test('computeTaskStats and isTaskOverdue calculate counters and percentage accurately', () => {
  const tasks = [
    {
      id: '1',
      title: 'Past due active',
      description: '',
      priority: 'high',
      dueDate: '2026-12-10',
      completed: false,
      createdAt: '2026-12-09T10:00:00.000Z',
    },
    {
      id: '2',
      title: 'Due today active',
      description: '',
      priority: 'medium',
      dueDate: '2026-12-14',
      completed: false,
      createdAt: '2026-12-11T10:00:00.000Z',
    },
    {
      id: '3',
      title: 'Done even if old due date',
      description: '',
      priority: 'low',
      dueDate: '2026-12-01',
      completed: true,
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  assert.equal(isTaskOverdue(tasks[0], '2026-12-14'), true);
  assert.equal(isTaskOverdue(tasks[1], '2026-12-14'), false);
  assert.equal(isTaskOverdue(tasks[2], '2026-12-14'), false);

  const stats = computeTaskStats(tasks, '2026-12-14');
  assert.deepEqual(stats, {
    total: 3,
    active: 2,
    completed: 1,
    percentage: 33,
    overdue: 1,
  });
});

test('filterAndSortTasks filters by status, searches by title, and sorts by priority and due date', () => {
  const tasks = [
    {
      id: 'a',
      title: 'Alpha low task',
      description: '',
      priority: 'low',
      dueDate: '2026-12-30',
      completed: false,
      createdAt: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'b',
      title: 'Beta high task',
      description: '',
      priority: 'high',
      dueDate: '2026-12-16',
      completed: false,
      createdAt: '2026-12-12T10:00:00.000Z',
    },
    {
      id: 'c',
      title: 'Gamma completed task',
      description: '',
      priority: 'medium',
      dueDate: '2026-12-15',
      completed: true,
      createdAt: '2026-12-13T10:00:00.000Z',
    },
  ];

  assert.deepEqual(
    filterAndSortTasks(tasks, { filter: 'active', sortBy: 'priority-desc' }).map((t) => t.id),
    ['b', 'a']
  );

  assert.deepEqual(
    filterAndSortTasks(tasks, { filter: 'completed' }).map((t) => t.id),
    ['c']
  );

  assert.deepEqual(
    filterAndSortTasks(tasks, { searchQuery: 'beta' }).map((t) => t.id),
    ['b']
  );

  assert.deepEqual(
    filterAndSortTasks(tasks, { filter: 'all', sortBy: 'due-asc' }).map((t) => t.id),
    ['c', 'b', 'a']
  );
});

test('parseStoredTasks handles valid, empty, and corrupted localStorage payloads safely', () => {
  assert.deepEqual(parseStoredTasks(null), { tasks: [], recoveredFromInvalid: false });
  assert.deepEqual(parseStoredTasks('{bad json'), { tasks: [], recoveredFromInvalid: true });
  assert.deepEqual(parseStoredTasks('{"not":"array"}'), {
    tasks: [],
    recoveredFromInvalid: true,
  });

  const validPayload = serializeTasks([
    {
      id: 't1',
      title: 'Valid Task',
      description: 'Notes',
      priority: 'high',
      dueDate: '2026-12-20',
      completed: false,
      createdAt: '2026-12-14T00:00:00.000Z',
    },
    { id: 'bad', title: '   ' },
  ]);

  const parsed = parseStoredTasks(validPayload);
  assert.equal(parsed.recoveredFromInvalid, false);
  assert.equal(parsed.tasks.length, 1);
  assert.equal(parsed.tasks[0].title, 'Valid Task');
});
