import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getReviewNotes,
  createReviewNote,
  createTaskFromReviewNote,
  resolveReviewNote,
  deleteReviewNote,
  getAgents,
} from '../api/client';
import {
  ReviewNote,
  REVIEW_KIND_LABELS,
  REVIEW_STATUS_LABELS,
  REVIEW_STATUS_COLORS,
  REVIEW_KIND_COLORS,
  REVIEW_KIND_ICONS,
  ReviewNoteKind,
  ReviewNoteStatus,
} from '../types';
import Markdown from './Markdown';

const KIND_OPTIONS: { value: ReviewNoteKind; label: string; icon: string }[] = [
  { value: 'bug', label: 'Bug', icon: '🐛' },
  { value: 'change', label: 'Change', icon: '🔧' },
  { value: 'feature', label: 'Feature', icon: '✨' },
  { value: 'question', label: 'Question', icon: '❓' },
  { value: 'completion', label: 'Completion', icon: '✅' },
  { value: 'cold_review', label: 'Cold Review', icon: '📖' },
];

interface Props {
  projectId: number;
  projectSlug: string;
}

export function ReviewNotesSection({ projectId, projectSlug }: Props) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [filterStatus, setFilterStatus] = useState<ReviewNoteStatus | ''>('');

  const { data, isLoading } = useQuery({
    queryKey: ['review-notes', projectId, filterStatus],
    queryFn: async () => {
      const res = await getReviewNotes(projectId, filterStatus || undefined);
      return res.data;
    },
  });

  const { data: agentsData } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => (await getAgents()).data,
  });

  const notes: ReviewNote[] = data?.results || [];

  const createMut = useMutation({
    mutationFn: (payload: any) => createReviewNote(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['review-notes', projectId] });
      qc.invalidateQueries({ queryKey: ['status-updates'] });
      setShowForm(false);
    },
  });

  const createTaskMut = useMutation({
    mutationFn: ({ id, title }: { id: number; title?: string }) =>
      createTaskFromReviewNote(id, title),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['review-notes', projectId] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['status-updates'] });
    },
  });

  const resolveMut = useMutation({
    mutationFn: (id: number) => resolveReviewNote(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['review-notes', projectId] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteReviewNote(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['review-notes', projectId] }),
  });

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          📝 Review Notes
          <span className="text-sm font-normal text-slate-400">({notes.length})</span>
        </h2>
        <div className="flex gap-2">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded px-3 py-1.5"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
          <button
            onClick={() => setShowForm(!showForm)}
            className="bg-purple-600 hover:bg-purple-700 text-white text-sm px-4 py-1.5 rounded"
          >
            {showForm ? 'Cancel' : '+ New Review Note'}
          </button>
        </div>
      </div>

      {showForm && (
        <ReviewNoteForm
          projectId={projectId}
          onSubmit={(payload) => createMut.mutate(payload)}
          isSubmitting={createMut.isPending}
        />
      )}

      {isLoading ? (
        <div className="text-slate-400">Loading...</div>
      ) : notes.length === 0 ? (
        <div className="text-slate-400 italic p-4 bg-slate-800/30 rounded">
          No review notes yet. Add one when you've tested something that needs fixing, changing, or extending.
        </div>
      ) : (
        <div className="space-y-3">
          {notes.map((n) => (
            <ReviewNoteCard
              key={n.id}
              note={n}
              onCreateTask={(title) => createTaskMut.mutate({ id: n.id, title })}
              onResolve={() => resolveMut.mutate(n.id)}
              onDelete={() => {
                if (confirm('Delete this review note?')) deleteMut.mutate(n.id);
              }}
              isCreatingTask={createTaskMut.isPending}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ReviewNoteForm({
  projectId,
  onSubmit,
  isSubmitting,
}: {
  projectId: number;
  onSubmit: (payload: any) => void;
  isSubmitting: boolean;
}) {
  const [kind, setKind] = useState<ReviewNoteKind>('bug');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [suggestedAction, setSuggestedAction] = useState('');
  const [autoTaskTitle, setAutoTaskTitle] = useState('');

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded p-4 mb-4 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Type</label>
          <div className="flex gap-2">
            {KIND_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setKind(opt.value)}
                className={`px-3 py-1.5 rounded text-sm border ${
                  kind === opt.value
                    ? 'bg-slate-700 border-purple-500 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {opt.icon} {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Mobile sidebar doesn't close on tap"
            className="w-full bg-slate-900 border border-slate-700 text-slate-200 rounded px-3 py-1.5"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs text-slate-400 mb-1">What you observed</label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="What happened? Steps to reproduce? Expected vs actual?"
          className="w-full bg-slate-900 border border-slate-700 text-slate-200 rounded px-3 py-1.5 font-mono text-sm"
        />
      </div>

      <details className="border border-slate-700 rounded p-2">
        <summary className="text-xs text-slate-400 cursor-pointer">
          Suggested action (becomes the task plan)
        </summary>
        <div className="mt-2 space-y-2">
          <textarea
            value={suggestedAction}
            onChange={(e) => setSuggestedAction(e.target.value)}
            rows={4}
            placeholder="## Scope&#10;What needs to change&#10;&#10;## Acceptance&#10;How we'll know it's fixed"
            className="w-full bg-slate-900 border border-slate-700 text-slate-200 rounded px-3 py-1.5 font-mono text-xs"
          />
          <input
            type="text"
            value={autoTaskTitle}
            onChange={(e) => setAutoTaskTitle(e.target.value)}
            placeholder="Auto-task title (defaults to note title if empty)"
            className="w-full bg-slate-900 border border-slate-700 text-slate-200 rounded px-3 py-1.5 text-sm"
          />
          <p className="text-xs text-slate-500">
            When you click <strong>Create Task</strong> on this note later, the suggested action becomes the task plan.
          </p>
        </div>
      </details>

      <div className="flex justify-end gap-2">
        <button
          disabled={!title.trim() || isSubmitting}
          onClick={() =>
            onSubmit({
              project: projectId,
              kind,
              title: title.trim(),
              body,
              suggested_action: suggestedAction,
              auto_task_title: autoTaskTitle,
              created_by_id: 'flint',
            })
          }
          className="bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white px-4 py-1.5 rounded"
        >
          {isSubmitting ? 'Saving...' : 'Save Note'}
        </button>
      </div>
    </div>
  );
}

function ReviewNoteCard({
  note,
  onCreateTask,
  onResolve,
  onDelete,
  isCreatingTask,
}: {
  note: ReviewNote;
  onCreateTask: (title?: string) => void;
  onResolve: () => void;
  onDelete: () => void;
  isCreatingTask: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="bg-slate-800/40 border border-slate-700 rounded p-4">
      <div className="flex items-start gap-3">
        <span className="text-2xl">{REVIEW_KIND_ICONS[note.kind]}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-xs px-2 py-0.5 rounded border ${REVIEW_KIND_COLORS[note.kind]}`}
            >
              {REVIEW_KIND_LABELS[note.kind]}
            </span>
            <span
              className={`text-xs px-2 py-0.5 rounded border ${REVIEW_STATUS_COLORS[note.status]}`}
            >
              {REVIEW_STATUS_LABELS[note.status]}
            </span>
            <h3 className="font-semibold text-slate-100">{note.title}</h3>
            {note.auto_task_id && (
              <span className="text-xs text-purple-300">
                → Task #{note.auto_task_id}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {note.created_by_emoji} {note.created_by_name} ·{' '}
            {new Date(note.created_at).toLocaleString()}
          </div>

          {note.body && (
            <div className="mt-2 text-sm text-slate-300 whitespace-pre-wrap">
              {note.body}
            </div>
          )}

          {note.suggested_action && (
            <details className="mt-2" open={expanded}>
              <summary
                className="text-xs text-purple-300 cursor-pointer"
                onClick={(e) => {
                  e.preventDefault();
                  setExpanded(!expanded);
                }}
              >
                {expanded ? '▼' : '▶'} Suggested action (becomes task plan)
              </summary>
              <div className="mt-2 p-3 bg-slate-900/50 rounded">
                <Markdown source={note.suggested_action} />
              </div>
            </details>
          )}

          <div className="flex gap-2 mt-3">
            {note.status !== 'resolved' && !note.auto_task_id && (
              <button
                onClick={() => onCreateTask()}
                disabled={isCreatingTask}
                className="bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 text-white text-xs px-3 py-1.5 rounded"
              >
                🤖 Create Task
              </button>
            )}
            {note.status !== 'resolved' && (
              <button
                onClick={onResolve}
                className="bg-green-700 hover:bg-green-800 text-white text-xs px-3 py-1.5 rounded"
              >
                ✓ Mark Resolved
              </button>
            )}
            <button
              onClick={onDelete}
              className="bg-slate-700 hover:bg-red-700 text-slate-300 hover:text-white text-xs px-3 py-1.5 rounded ml-auto"
            >
              🗑️
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}