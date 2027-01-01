import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Columns2,
  Plus,
  Save,
  Trash2,
  RefreshCw,
  Copy,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import {
  deleteNote,
  deleteTask,
  fetchNotes,
  fetchTasks,
  saveNote,
  saveTask,
} from '../api/vaultApi';

const NOTE_CATS = ['story', 'mechanics', 'world', 'art', 'general'];
const TASK_CATS = ['Story', 'Mechanics', 'Art / Blender', 'World', 'Audio', 'General'];
const TASK_STATUSES = [
  { id: 'backlog', label: 'Ideas / Backlog' },
  { id: 'todo', label: 'To Do' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'done', label: 'Done' },
];

export default function NotesTasksView({ assets, onOpenAssetInStudio, showToast }) {
  const [subView, setSubView] = useState('split'); // notes | tasks | split

  // Notes state
  const [notes, setNotes] = useState([]);
  const [notesDir, setNotesDir] = useState('');
  const [noteFilterCat, setNoteFilterCat] = useState('all');
  const [noteSearch, setNoteSearch] = useState('');
  const [activeNote, setActiveNote] = useState(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState('story');
  const [noteTagsText, setNoteTagsText] = useState('');
  const [noteLinkedAsset, setNoteLinkedAsset] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  // Tasks state
  const [tasks, setTasks] = useState([]);
  const [tasksFile, setTasksFile] = useState('');
  const [taskFilterCat, setTaskFilterCat] = useState('All');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCat, setNewTaskCat] = useState('Mechanics');
  const [newTaskPriority, setNewTaskPriority] = useState('medium');
  const [newTaskAsset, setNewTaskAsset] = useState('');

  const loadAll = useCallback(
    async (silent = false) => {
      try {
        const [nRes, tRes] = await Promise.all([fetchNotes(), fetchTasks()]);
        setNotes(nRes.notes || []);
        setNotesDir(nRes.notesDir || '');
        setTasks(tRes.tasks || []);
        setTasksFile(tRes.tasksFile || '');
        if (!silent) showToast('Synced notes & tasks from vault');
      } catch (err) {
        if (!silent) showToast(err.message);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadAll(true);
    const onFocus = () => loadAll(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadAll]);

  const selectNote = (note) => {
    setActiveNote(note);
    setNoteTitle(note.title);
    setNoteCategory(note.category);
    setNoteTagsText((note.tags || []).join(', '));
    setNoteLinkedAsset(note.linkedAsset || '');
    setNoteBody(note.body || '');
    setNoteDirty(false);
  };

  const handleNewNote = () => {
    setActiveNote(null);
    setNoteTitle('');
    setNoteCategory(noteFilterCat === 'all' ? 'story' : noteFilterCat);
    setNoteTagsText('');
    setNoteLinkedAsset('');
    setNoteBody('');
    setNoteDirty(false);
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      const tags = noteTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await saveNote({
        prevId: activeNote?.id || '',
        title: noteTitle || 'Untitled Note',
        category: noteCategory,
        tags,
        linkedAsset: noteLinkedAsset,
        body: noteBody,
      });
      selectNote(res.note);
      await loadAll(true);
      showToast(`Saved note to vault/notes/${res.note.id}.md`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!activeNote) return;
    if (!window.confirm(`Delete "${activeNote.title}"?`)) return;
    try {
      await deleteNote(activeNote.category, activeNote.slug);
      handleNewNote();
      await loadAll(true);
      showToast('Note deleted');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handlePromoteNoteToTask = async () => {
    const titleToUse = (noteTitle || activeNote?.title || '').trim();
    if (!titleToUse) {
      showToast('Give your note a title first to turn it into a task');
      return;
    }
    const catMap = {
      story: 'Story',
      mechanics: 'Mechanics',
      world: 'World',
      art: 'Art / Blender',
      general: 'General',
    };
    try {
      const res = await saveTask({
        title: titleToUse,
        description: (noteBody || '').slice(0, 180),
        category: catMap[noteCategory] || 'General',
        status: 'todo',
        priority: 'medium',
        linkedAsset: noteLinkedAsset,
        linkedNote: activeNote?.id || '',
      });
      setTasks(res.tasks || []);
      showToast(`Added "${titleToUse}" to Task Board!`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleQuickAddTask = async (e) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      const res = await saveTask({
        title: newTaskTitle.trim(),
        category: newTaskCat,
        status: 'todo',
        priority: newTaskPriority,
        linkedAsset: newTaskAsset,
      });
      setTasks(res.tasks || []);
      setNewTaskTitle('');
      showToast('Task added to vault/tasks/tasks.json');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleMoveTask = async (task, delta) => {
    const idx = TASK_STATUSES.findIndex((s) => s.id === task.status);
    const nextIdx = Math.max(0, Math.min(TASK_STATUSES.length - 1, idx + delta));
    if (nextIdx === idx) return;
    try {
      const res = await saveTask({
        ...task,
        status: TASK_STATUSES[nextIdx].id,
      });
      setTasks(res.tasks || []);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDeleteTask = async (id) => {
    try {
      const res = await deleteTask(id);
      setTasks(res.tasks || []);
      showToast('Task removed');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleCopyAgentPrompt = async () => {
    const prompt = [
      'Please help me organize my game ideas into my Idea Studio vault:',
      `- Notes folder (Markdown with frontmatter): ${notesDir || 'e:\\Project\\OnlineGame\\idea-studio\\vault\\notes'}`,
      `- Tasks file (JSON array): ${tasksFile || 'e:\\Project\\OnlineGame\\idea-studio\\vault\\tasks\\tasks.json'}`,
      '',
      'Here are my new ideas / prompt to organize into notes and actionable tasks:',
      '[Describe your story, mechanic, or task ideas here...]',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(prompt);
      showToast('Copied Antigravity Notebook prompt! Paste it in chat.');
    } catch {
      showToast('Prompt ready for Antigravity');
    }
  };

  const filteredNotes = notes.filter((n) => {
    const catOk = noteFilterCat === 'all' || n.category === noteFilterCat;
    const q = noteSearch.trim().toLowerCase();
    const qOk =
      !q ||
      n.title.toLowerCase().includes(q) ||
      (n.body || '').toLowerCase().includes(q) ||
      (n.tags || []).some((t) => t.toLowerCase().includes(q));
    return catOk && qOk;
  });

  const filteredTasks = tasks.filter(
    (t) => taskFilterCat === 'All' || t.category === taskFilterCat
  );

  const assetById = Object.fromEntries((assets || []).map((a) => [a.id, a]));

  return (
    <div className="notebook-shell">
      {/* Sub-header */}
      <div className="notebook-bar">
        <div className="toolbar-group">
          <div className="nav-tabs">
            <button
              type="button"
              className={`nav-tab ${subView === 'notes' ? 'active' : ''}`}
              onClick={() => setSubView('notes')}
            >
              <BookOpen size={13} /> Notes ({notes.length})
            </button>
            <button
              type="button"
              className={`nav-tab ${subView === 'split' ? 'active' : ''}`}
              onClick={() => setSubView('split')}
            >
              <Columns2 size={13} /> Split View
            </button>
            <button
              type="button"
              className={`nav-tab ${subView === 'tasks' ? 'active' : ''}`}
              onClick={() => setSubView('tasks')}
            >
              <CheckSquare size={13} /> Task Board ({tasks.length})
            </button>
          </div>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn btn-sm btn-brass"
            onClick={handleCopyAgentPrompt}
            title="Copy a prompt so Antigravity can add organized notes & tasks straight to your vault"
          >
            <Sparkles size={13} /> Add via Antigravity Prompt
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => loadAll(false)}
            title="Refresh notes & tasks from disk"
          >
            <RefreshCw size={13} /> Sync Vault
          </button>
        </div>
      </div>

      {/* Main Split / Single Body */}
      <div className="notebook-body">
        {/* NOTES SECTION */}
        {(subView === 'notes' || subView === 'split') && (
          <div
            style={{
              display: 'flex',
              flex: subView === 'split' ? '0 0 48%' : 1,
              minWidth: 0,
              borderRight: subView === 'split' ? '1px solid var(--border-soft)' : 'none',
            }}
          >
            {/* Notes list sidebar */}
            <aside className="notes-sidebar" style={{ width: subView === 'split' ? 215 : 270 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search
                    size={13}
                    style={{
                      position: 'absolute',
                      left: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--ink-muted)',
                    }}
                  />
                  <input
                    type="text"
                    className="text-input"
                    style={{ paddingLeft: 26 }}
                    placeholder="Search notes..."
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-icon"
                  onClick={handleNewNote}
                  title="New Note"
                >
                  <Plus size={15} />
                </button>
              </div>

              <div className="cat-pills">
                <button
                  type="button"
                  className={`cat-pill ${noteFilterCat === 'all' ? 'active' : ''}`}
                  onClick={() => setNoteFilterCat('all')}
                >
                  All
                </button>
                {NOTE_CATS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`cat-pill ${noteFilterCat === cat ? 'active' : ''}`}
                    onClick={() => setNoteFilterCat(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {filteredNotes.length === 0 ? (
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--ink-muted)',
                      textAlign: 'center',
                      padding: '20px 6px',
                    }}
                  >
                    No notes yet. Click <b>+</b> or ask Antigravity to brainstorm!
                  </div>
                ) : (
                  filteredNotes.map((n) => (
                    <div
                      key={n.id}
                      className={`note-list-item ${activeNote?.id === n.id ? 'active' : ''}`}
                      onClick={() => selectNote(n)}
                    >
                      <div className="note-item-title">{n.title}</div>
                      {n.body && <div className="note-item-excerpt">{n.body}</div>}
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                        <span className="badge" style={{ textTransform: 'capitalize' }}>
                          {n.category}
                        </span>
                        {n.linkedAsset && assetById[n.linkedAsset] && (
                          <span className="badge badge-brass">
                            <ImageIcon size={10} /> {assetById[n.linkedAsset].title}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </aside>

            {/* Active Note Editor */}
            <div className="note-editor-pane">
              <div className="note-page-card">
                <input
                  type="text"
                  className="note-title-field"
                  placeholder="Note title (e.g., Main Hero Backstory, Orb Combat Loop)..."
                  value={noteTitle}
                  onChange={(e) => {
                    setNoteTitle(e.target.value);
                    setNoteDirty(true);
                  }}
                />

                <div className="note-meta-row">
                  <select
                    className="select-input"
                    style={{ width: 'auto', textTransform: 'capitalize' }}
                    value={noteCategory}
                    onChange={(e) => {
                      setNoteCategory(e.target.value);
                      setNoteDirty(true);
                    }}
                  >
                    {NOTE_CATS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    className="text-input"
                    style={{ width: 170 }}
                    placeholder="tags (comma separated)"
                    value={noteTagsText}
                    onChange={(e) => {
                      setNoteTagsText(e.target.value);
                      setNoteDirty(true);
                    }}
                  />

                  <select
                    className="select-input"
                    style={{ width: 'auto', maxWidth: 190 }}
                    value={noteLinkedAsset}
                    onChange={(e) => {
                      setNoteLinkedAsset(e.target.value);
                      setNoteDirty(true);
                    }}
                  >
                    <option value="">Link Drawn Asset...</option>
                    {(assets || []).map((a) => (
                      <option key={a.id} value={a.id}>
                        Asset: {a.title}
                      </option>
                    ))}
                  </select>

                  {noteLinkedAsset && assetById[noteLinkedAsset] && (
                    <button
                      type="button"
                      className="btn btn-sm btn-sage"
                      onClick={() => onOpenAssetInStudio(noteLinkedAsset)}
                    >
                      Open Sketch
                    </button>
                  )}
                </div>

                <textarea
                  className="note-body-textarea"
                  placeholder="Write your story ideas, game mechanics, world rules, or bullet lists here... (saved as plain Markdown in vault/notes/)"
                  value={noteBody}
                  onChange={(e) => {
                    setNoteBody(e.target.value);
                    setNoteDirty(true);
                  }}
                />

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleSaveNote}
                      disabled={savingNote}
                    >
                      <Save size={13} />
                      {savingNote ? 'Saving...' : noteDirty ? 'Save Note *' : 'Save Note'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-brass"
                      onClick={handlePromoteNoteToTask}
                    >
                      <CheckSquare size={13} /> Promote to Task
                    </button>
                  </div>

                  {activeNote && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={handleDeleteNote}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TASKS BOARD SECTION */}
        {(subView === 'tasks' || subView === 'split') && (
          <div className="tasks-pane">
            {/* Quick Add Task Bar */}
            <form className="task-quick-add" onSubmit={handleQuickAddTask}>
              <input
                type="text"
                className="text-input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Add a task (e.g., Model hero bust in Blender, Design orb cooldown)..."
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
              />
              <select
                className="select-input"
                style={{ width: 'auto' }}
                value={newTaskCat}
                onChange={(e) => setNewTaskCat(e.target.value)}
              >
                {TASK_CATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                className="select-input"
                style={{ width: 'auto' }}
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value)}
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                className="select-input"
                style={{ width: 'auto', maxWidth: 150 }}
                value={newTaskAsset}
                onChange={(e) => setNewTaskAsset(e.target.value)}
              >
                <option value="">No Asset</option>
                {(assets || []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary">
                <Plus size={14} /> Add Task
              </button>
            </form>

            {/* Category filter strip */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div className="cat-pills">
                <button
                  type="button"
                  className={`cat-pill ${taskFilterCat === 'All' ? 'active' : ''}`}
                  onClick={() => setTaskFilterCat('All')}
                >
                  All ({tasks.length})
                </button>
                {TASK_CATS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`cat-pill ${taskFilterCat === c ? 'active' : ''}`}
                    onClick={() => setTaskFilterCat(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* 4-Column Kanban Board */}
            <div
              className="kanban-grid"
              style={{
                gridTemplateColumns:
                  subView === 'split'
                    ? 'repeat(2, minmax(210px, 1fr))'
                    : 'repeat(4, minmax(220px, 1fr))',
              }}
            >
              {TASK_STATUSES.map((col, colIdx) => {
                const colTasks = filteredTasks.filter((t) => t.status === col.id);
                return (
                  <div key={col.id} className="kanban-col">
                    <div className="kanban-col-header">
                      <span>{col.label}</span>
                      <span className="badge">{colTasks.length}</span>
                    </div>
                    <div className="kanban-col-body">
                      {colTasks.length === 0 ? (
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--ink-muted)',
                            textAlign: 'center',
                            padding: '16px 4px',
                          }}
                        >
                          Empty
                        </div>
                      ) : (
                        colTasks.map((task) => {
                          const linked = task.linkedAsset
                            ? assetById[task.linkedAsset]
                            : null;
                          return (
                            <div key={task.id} className="task-card">
                              <div className="task-card-title">{task.title}</div>
                              {task.description && (
                                <div className="task-card-desc">{task.description}</div>
                              )}
                              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                <span className="badge">{task.category}</span>
                                <span
                                  className={`badge priority-${task.priority || 'medium'}`}
                                  style={{ textTransform: 'capitalize' }}
                                >
                                  {task.priority || 'medium'}
                                </span>
                                {linked && (
                                  <button
                                    type="button"
                                    className="badge badge-brass"
                                    style={{ cursor: 'pointer' }}
                                    onClick={() => onOpenAssetInStudio(linked.id)}
                                    title="Open linked sketch in Sketch Studio"
                                  >
                                    <ImageIcon size={10} /> {linked.title}
                                  </button>
                                )}
                              </div>
                              <div className="task-card-footer">
                                <div style={{ display: 'flex', gap: 4 }}>
                                  {colIdx > 0 && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-icon"
                                      style={{ width: 24, height: 24 }}
                                      onClick={() => handleMoveTask(task, -1)}
                                      title="Move left"
                                    >
                                      <ArrowLeft size={12} />
                                    </button>
                                  )}
                                  {colIdx < TASK_STATUSES.length - 1 && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-icon"
                                      style={{ width: 24, height: 24 }}
                                      onClick={() => handleMoveTask(task, 1)}
                                      title="Move right"
                                    >
                                      <ArrowRight size={12} />
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-icon"
                                  style={{ width: 24, height: 24 }}
                                  onClick={() => handleDeleteTask(task.id)}
                                  title="Delete task"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
