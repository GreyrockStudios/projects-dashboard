import { useState, useEffect } from 'react';
import { useProjects, useTasks, useCreateTask, useUpdateTask, useAgents, useGenerateTaskPlan } from '../hooks/useQueries';
import Markdown from './Markdown';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  initialProjectId?: number;
  initialTask?: AnyRecord | null;
}

export default function CreateTaskModal({ open, onClose, initialProjectId, initialTask }: CreateTaskModalProps) {
  const isEdit = !!initialTask;
  const { data: projects } = useProjects();
  const { data: tasks } = useTasks();
  const { data: agents } = useAgents();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const generatePlan = useGenerateTaskPlan();

  const [project, setProject] = useState<number | ''>(initialProjectId || (initialTask?.project ?? ''));
  const [title, setTitle] = useState(initialTask?.title || '');
  const [description, setDescription] = useState(initialTask?.description || '');
  const [plan, setPlan] = useState(initialTask?.plan || '');
  const [status, setStatus] = useState(initialTask?.status || 'backlog');
  const [dueDate, setDueDate] = useState(initialTask?.due_date?.slice(0, 10) || '');
  const [assignedAgents, setAssignedAgents] = useState<string[]>(initialTask?.assigned_agents || []);
  const [blockedBy, setBlockedBy] = useState<number[]>(initialTask?.blocked_by || []);
  const [parentTask, setParentTask] = useState<number | null>(initialTask?.parent_task || null);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (open) {
      setProject(initialProjectId || (initialTask?.project ?? ''));
      setTitle(initialTask?.title || '');
      setDescription(initialTask?.description || '');
      setPlan(initialTask?.plan || '');
      setStatus(initialTask?.status || 'backlog');
      setDueDate(initialTask?.due_date?.slice(0, 10) || '');
      setAssignedAgents(initialTask?.assigned_agents || []);
      setBlockedBy(initialTask?.blocked_by || []);
      setParentTask(initialTask?.parent_task || null);
      setShowPreview(false);
    }
  }, [open, initialProjectId, initialTask]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: AnyRecord = {
      project: project || projects?.[0]?.id,
      title,
      description,
      plan,
      status,
      due_date: dueDate || null,
      assigned_agents: assignedAgents,
      blocked_by: blockedBy,
      parent_task: parentTask,
    };
    if (isEdit) {
      await updateTask.mutateAsync({ id: initialTask.id, ...payload });
    } else {
      await createTask.mutateAsync(payload);
    }
    onClose();
  };

  const handleGeneratePlan = async () => {
    if (!title) {
      alert('Add a title first — LLM uses it to draft a plan.');
      return;
    }
    if (isEdit && initialTask) {
      const res = await generatePlan.mutateAsync({ id: initialTask.id, prompt: description });
      setPlan(res.plan || '');
    } else {
      // For new tasks, create first with no plan, then generate
      if (!project) {
        alert('Pick a project first.');
        return;
      }
      const created = await createTask.mutateAsync({
        project,
        title,
        description,
        status: 'backlog',
      } as AnyRecord);
      const res = await generatePlan.mutateAsync({ id: created.id, prompt: description });
      setPlan(res.plan || '');
    }
  };

  const projectTasks = (tasks as AnyRecord[] | undefined)?.filter(
    (t: AnyRecord) => t.project === project && t.id !== initialTask?.id
  ) || [];

  const toggleAssignedAgent = (agentId: string) => {
    setAssignedAgents((prev) =>
      prev.includes(agentId) ? prev.filter((id) => id !== agentId) : [...prev, agentId]
    );
  };

  const toggleBlocker = (taskId: number) => {
    setBlockedBy((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-2xl mx-4 p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-100">
            {isEdit ? 'Edit Task' : 'Create Task'}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xl">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Project *</label>
              <select
                value={project}
                onChange={(e) => setProject(Number(e.target.value))}
                required
                disabled={isEdit}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500 disabled:opacity-60"
              >
                <option value="">Pick a project</option>
                {projects && (projects as AnyRecord[]).map((p: AnyRecord) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="backlog">Backlog</option>
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="blocked">Blocked</option>
                <option value="review">In Review</option>
                <option value="done">Done</option>
              </select>
              {status === 'todo' && !plan.trim() && (
                <p className="text-xs text-yellow-400 mt-1">
                  ⚠ Plan required to move to To Do.
                </p>
              )}
              {status === 'in_progress' && blockedBy.length > 0 && (
                <p className="text-xs text-red-400 mt-1">
                  ⚠ Blockers must be resolved first.
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Title *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              placeholder="Task title"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
              placeholder="Short description"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Parent Task</label>
              <select
                value={parentTask ?? ''}
                onChange={(e) => setParentTask(e.target.value ? Number(e.target.value) : null)}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="">— None —</option>
                {projectTasks.map((t: AnyRecord) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Assigned Agents</label>
            <p className="text-xs text-slate-500 mb-2">Multiple agents can be assigned — they'll all work the task.</p>
            <div className="flex flex-wrap gap-2">
              {agents && (agents as AnyRecord[]).map((agent: AnyRecord) => {
                const assigned = assignedAgents.includes(agent.id);
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => toggleAssignedAgent(agent.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                      assigned
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                        : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-600'
                    }`}
                  >
                    {agent.emoji} {agent.name} {assigned ? '✓' : '+'}
                  </button>
                );
              })}
            </div>
          </div>

          {projectTasks.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Blocked By (Prerequisites)</label>
              <p className="text-xs text-slate-500 mb-2">
                This task can't start until these are done.
              </p>
              <div className="space-y-1 max-h-40 overflow-y-auto bg-slate-900 border border-slate-700 rounded-lg p-2">
                {projectTasks.map((t: AnyRecord) => {
                  const blocking = blockedBy.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-800 rounded cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={blocking}
                        onChange={() => toggleBlocker(t.id)}
                        className="rounded border-slate-600 text-blue-500 focus:ring-blue-500"
                      />
                      <span className="text-sm text-slate-200 flex-1">{t.title}</span>
                      <span className="text-xs text-slate-500">{t.status}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-300">Plan (markdown)</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="text-xs px-2 py-1 bg-slate-700 text-slate-200 rounded hover:bg-slate-600"
                >
                  {showPreview ? 'Edit' : 'Preview'}
                </button>
                <button
                  type="button"
                  onClick={handleGeneratePlan}
                  disabled={generatePlan.isPending}
                  className="text-xs px-2 py-1 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded hover:bg-purple-500/30 disabled:opacity-50"
                >
                  {generatePlan.isPending ? '⏳...' : '🤖 Generate'}
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-2">
              Required for status &rarr; To Do or In Progress. Be specific enough that another agent can pick it up cold.
            </p>
            {showPreview ? (
              <div className="bg-slate-900 border border-slate-700 rounded-lg p-3 min-h-[160px]">
                <Markdown source={plan} />
              </div>
            ) : (
              <textarea
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                rows={8}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none font-mono text-xs"
                placeholder={`## Scope\n- ...\n\n## Approach\n- ...\n\n## Files to Touch\n- ...\n\n## Acceptance Criteria\n- [ ] ...`}
              />
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 bg-slate-700 rounded-lg hover:bg-slate-600 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createTask.isPending || updateTask.isPending || !title || !project}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {createTask.isPending || updateTask.isPending ? 'Saving...' : isEdit ? 'Save Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}