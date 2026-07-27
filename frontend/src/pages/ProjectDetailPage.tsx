import { useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  useProject, useTasks, useProjectFiles,
  useUpdateProject, useGenerateProjectPlan, useReviewProjectPlan, useAssignAgentsToProject,
  useMoveTask, useStatusUpdates,
} from '../hooks/useQueries';
import { Card, Spinner, StatusBadge, PriorityBadge, ProgressBar, EmptyState } from '../components/UI';
import ActivityFeed from '../components/ActivityFeed';
import FileUpload from '../components/FileUpload';
import Markdown from '../components/Markdown';
import CreateTaskModal from '../components/CreateTaskModal';
import { ReviewNotesSection } from '../components/ReviewNotesSection';
import { useAgents } from '../hooks/useQueries';
import type { TaskStatus } from '../types';

const taskStatusLabels: Record<string, string> = {
  backlog: 'Backlog',
  todo: 'To Do',
  in_progress: 'In Progress',
  blocked: 'Blocked',
  review: 'In Review',
  done: 'Done',
};

const taskStatusColors: Record<string, string> = {
  backlog: 'border-l-slate-500',
  todo: 'border-l-slate-400',
  in_progress: 'border-l-blue-500',
  blocked: 'border-l-red-500',
  review: 'border-l-yellow-500',
  done: 'border-l-green-500',
};

const statusTransitions: Record<string, { to: string; label: string }[]> = {
  backlog: [{ to: 'todo', label: '→ To Do' }],
  todo: [{ to: 'in_progress', label: '→ In Progress' }],
  in_progress: [{ to: 'review', label: '→ Review' }, { to: 'done', label: '→ Done' }],
  review: [{ to: 'done', label: '→ Done' }, { to: 'blocked', label: '→ Blocked' }],
  blocked: [{ to: 'todo', label: '→ To Do' }],
  done: [],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

export default function ProjectDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data: project, isLoading: projectLoading } = useProject(slug!);
  const { data: allTasks } = useTasks();
  const { data: files } = useProjectFiles(project?.id ?? 0);
  const { data: agents } = useAgents();
  const { data: allUpdates } = useStatusUpdates();

  const updateProject = useUpdateProject();
  const generatePlan = useGenerateProjectPlan();
  const reviewPlan = useReviewProjectPlan();
  const assignAgents = useAssignAgentsToProject();
  const moveTask = useMoveTask();

  const [editingPlan, setEditingPlan] = useState(false);
  const [planDraft, setPlanDraft] = useState('');
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [editingTask, setEditingTask] = useState<AnyRecord | null>(null);

  const tasks = (allTasks as AnyRecord[] | undefined)?.filter((t: AnyRecord) => {
    if (!project) return false;
    return t.project === (project as AnyRecord).id;
  }) || [];

  // Status breakdown
  const statusBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tasks) {
      counts[t.status] = (counts[t.status] || 0) + 1;
    }
    return counts;
  }, [tasks]);

  // Activity timeline: last 5 status updates for this project
  const recentUpdates = useMemo(() => {
    if (!project || !allUpdates) return [];
    const projId = (project as AnyRecord).id;
    return (allUpdates as AnyRecord[])
      .filter((u: AnyRecord) => u.project === projId)
      .slice(0, 5);
  }, [project, allUpdates]);

  const tasksByStatus = Object.entries(taskStatusLabels).map(([status, label]) => ({
    status: status as TaskStatus,
    label,
    tasks: tasks.filter((t: AnyRecord) => t.status === status),
  }));

  if (projectLoading) return <Spinner />;
  if (!project) {
    return (
      <EmptyState icon="🔍" title="Project not found" description="The project you're looking for doesn't exist." />
    );
  }

  const proj = project as AnyRecord;

  const openPlanEditor = () => {
    setPlanDraft(proj.plan || '');
    setEditingPlan(true);
    setShowPlanModal(true);
  };

  const savePlan = async () => {
    await updateProject.mutateAsync({ id: proj.id, plan: planDraft });
    setEditingPlan(false);
    setShowPlanModal(false);
  };

  const handleGeneratePlan = async () => {
    await generatePlan.mutateAsync({ slug: proj.slug });
    setEditingPlan(false);
    setShowPlanModal(false);
  };

  const handleReviewPlan = async (agentId: string) => {
    await reviewPlan.mutateAsync({ slug: proj.slug, agentId });
  };

  const toggleAssignedAgent = async (agentId: string) => {
    const current = (proj.assigned_agents as string[]) || [];
    const next = current.includes(agentId)
      ? current.filter((id) => id !== agentId)
      : [...current, agentId];
    await assignAgents.mutateAsync({ slug: proj.slug, agentIds: next });
  };

  const handleTaskMove = async (taskId: number, newStatus: string) => {
    try {
      await moveTask.mutateAsync({ id: taskId, status: newStatus });
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.error || 'Failed to move task';
      alert(msg);
    }
  };

  // Agent emoji avatars
  const assignedAgentDetails = proj.assigned_agents_detail || [];
  const progress = proj.progress ?? 0;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <Link to="/projects" className="hover:text-blue-400 transition-colors">Projects</Link>
        <span>/</span>
        <span className="text-slate-200">{proj.name}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">{proj.name}</h1>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <StatusBadge status={proj.status} />
            <PriorityBadge priority={proj.priority} />
            {!proj.has_plan && (
              <span className="text-xs px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                No plan yet
              </span>
            )}
            {proj.has_plan && !proj.plan_reviewed && (
              <span className="text-xs px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30">
                Plan not reviewed
              </span>
            )}
            {proj.plan_reviewed && (
              <span className="text-xs px-2 py-0.5 rounded bg-green-500/20 text-green-300 border border-green-500/30">
                ✓ Plan reviewed by {proj.plan_reviewed_by_emoji} {proj.plan_reviewed_by_name}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {proj.github_repo && (
            <a
              href={proj.github_repo}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-slate-700 text-slate-200 rounded-lg text-sm hover:bg-slate-600 transition-colors"
            >
              🔗 GitHub
            </a>
          )}
          {proj.production_url && (
            <a
              href={proj.production_url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-green-700 text-green-200 rounded-lg text-sm hover:bg-green-600 transition-colors"
            >
              🌐 Live
            </a>
          )}
        </div>
      </div>

      {/* Description */}
      {proj.description && (
        <Card>
          <p className="text-slate-300 whitespace-pre-wrap">{proj.description}</p>
        </Card>
      )}

      {/* Progress + Status Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="md:col-span-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-300">Progress</span>
            <span className="text-sm font-mono text-slate-400">{progress}% — {proj.task_done}/{proj.task_count} tasks</span>
          </div>
          <ProgressBar value={progress} className="h-3" />
          {typeof proj.tasks_needing_plans === 'number' && proj.tasks_needing_plans > 0 && (
            <p className="text-xs text-yellow-400 mt-2">
              ⚠ {proj.tasks_needing_plans} task{proj.tasks_needing_plans === 1 ? '' : 's'} still need plans before they can move to To Do.
            </p>
          )}
        </Card>

        {/* Status breakdown */}
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 mb-3">Status Breakdown</h3>
          <div className="space-y-2">
            {Object.entries(taskStatusLabels).map(([status, label]) => {
              const count = statusBreakdown[status] || 0;
              if (count === 0) return null;
              const pct = tasks.length > 0 ? Math.round((count / tasks.length) * 100) : 0;
              const barColor: Record<string, string> = {
                backlog: 'bg-slate-500', todo: 'bg-slate-400', in_progress: 'bg-blue-500',
                blocked: 'bg-red-500', review: 'bg-yellow-500', done: 'bg-green-500',
              };
              return (
                <div key={status} className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 w-20">{label}</span>
                  <div className="flex-1 bg-slate-700 rounded-full h-2 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor[status] || 'bg-slate-500'}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-xs text-slate-400 w-6 text-right">{count}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Agent avatars */}
      {agents && Array.isArray(agents) && (
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 mb-3">👥 Assigned Agents</h3>
          <p className="text-xs text-slate-500 mb-3">
            Pick which agents work this project. Tasks inherit, but you can override per-task in the Agents page.
          </p>
          <div className="flex flex-wrap gap-2">
            {(agents as AnyRecord[]).map((agent: AnyRecord) => {
              const assigned = (proj.assigned_agents as string[])?.includes(agent.id);
              return (
                <button
                  key={agent.id}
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
        </Card>
      )}

      {/* Plan */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold text-slate-100">📋 Project Plan</h3>
          <div className="flex items-center gap-2">
            {!editingPlan && (
              <>
                <button
                  onClick={handleGeneratePlan}
                  disabled={generatePlan.isPending}
                  className="text-xs px-3 py-1.5 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded-lg hover:bg-purple-500/30 disabled:opacity-50"
                >
                  {generatePlan.isPending ? '⏳ Generating...' : '🤖 Generate Plan'}
                </button>
                <button
                  onClick={openPlanEditor}
                  className="text-xs px-3 py-1.5 bg-slate-700 text-slate-200 border border-slate-600 rounded-lg hover:bg-slate-600"
                >
                  ✏️ Edit
                </button>
              </>
            )}
          </div>
        </div>

        {showPlanModal && editingPlan ? (
          <div>
            <textarea
              value={planDraft}
              onChange={(e) => setPlanDraft(e.target.value)}
              rows={20}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-slate-100 font-mono focus:outline-none focus:border-blue-500"
              placeholder="# Project Plan&#10;&#10;## Objectives&#10;- ...&#10;&#10;## Approach&#10;- ...&#10;&#10;## Acceptance Criteria&#10;- ..."
            />
            <div className="flex gap-2 mt-3">
              <button
                onClick={savePlan}
                disabled={updateProject.isPending}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50"
              >
                Save Plan
              </button>
              <button
                onClick={() => setShowPlanModal(false)}
                className="px-4 py-2 bg-slate-700 text-slate-200 rounded-lg text-sm hover:bg-slate-600"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-700 rounded-lg p-4">
            <Markdown source={proj.plan} />
          </div>
        )}

        {/* Plan review controls */}
        {proj.has_plan && !proj.plan_reviewed && (
          <div className="mt-4 p-3 bg-orange-500/10 border border-orange-500/30 rounded-lg">
            <p className="text-sm text-orange-300 mb-2">
              ⚠ Plan needs agent review before tasks can move to To Do.
            </p>
            <div className="flex gap-2">
              {(['flint', 'steel', 'ember'] as const).map((agentId) => {
                const agent = (agents as AnyRecord[] | undefined)?.find((a: AnyRecord) => a.id === agentId);
                if (!agent) return null;
                return (
                  <button
                    key={agentId}
                    onClick={() => handleReviewPlan(agentId)}
                    disabled={reviewPlan.isPending}
                    className="text-xs px-3 py-1.5 bg-green-500/20 text-green-300 border border-green-500/30 rounded-lg hover:bg-green-500/30 disabled:opacity-50"
                  >
                    ✓ Approve as {agent.emoji} {agent.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      {/* Notes */}
      {proj.notes && (
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 mb-2">📝 Notes</h3>
          <p className="text-sm text-slate-400 whitespace-pre-wrap">{proj.notes}</p>
        </Card>
      )}

      {/* Recent Activity Timeline */}
      {recentUpdates.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold text-slate-300 mb-3">🕐 Recent Activity</h3>
          <div className="space-y-2">
            {recentUpdates.map((update: AnyRecord) => (
              <div key={update.id} className="flex items-start gap-2 text-sm">
                <span className="text-lg flex-shrink-0">{update.agent_emoji || '🤖'}</span>
                <div className="flex-1 min-w-0">
                  <span className="font-medium text-slate-200">{update.agent_name || 'Agent'}</span>
                  <span className="text-slate-400 mx-1">·</span>
                  <span className="text-slate-400">{update.message}</span>
                  {update.update_type && (
                    <span className="ml-1 text-[10px] px-1 py-0.5 rounded bg-slate-700 text-slate-500">{update.update_type}</span>
                  )}
                  <span className="text-xs text-slate-600 ml-2">
                    {new Date(update.created_at).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Tasks by Status */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-100">Tasks ({tasks.length})</h2>
          <button
            onClick={() => setShowCreateTask(true)}
            className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-500 transition-colors"
          >
            + New Task
          </button>
        </div>
        <div className="space-y-4">
          {tasksByStatus.map(({ status, label, tasks: statusTasks }) => (
            <div
              key={status}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = Number(e.dataTransfer.getData('taskId'));
                if (id) handleTaskMove(id, status);
              }}
            >
              <h3 className="text-sm font-medium text-slate-400 mb-2">
                {label} <span className="text-slate-500">({statusTasks.length})</span>
              </h3>
              {statusTasks.length === 0 ? (
                <p className="text-xs text-slate-600 pl-3">No tasks</p>
              ) : (
                <div className="space-y-2">
                  {statusTasks.map((task: AnyRecord) => {
                    const transitions = statusTransitions[task.status] || [];
                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('taskId', String(task.id))}
                        onClick={() => setEditingTask(task)}
                        className={`bg-slate-800 border border-slate-700 border-l-4 rounded-lg p-3 cursor-pointer hover:border-blue-500/40 transition-all ${taskStatusColors[task.status] || 'border-l-slate-400'}`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium text-slate-200">{task.title}</span>
                            {!task.has_plan && task.status !== 'backlog' && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                                No plan
                              </span>
                            )}
                            {task.is_blocked && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/30">
                                Blocked
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            {task.assigned_agents_detail && task.assigned_agents_detail.length > 0 && (
                              <span>{task.assigned_agents_detail.map((a: AnyRecord) => a.emoji).join(' ')}</span>
                            )}
                            {task.due_date && (
                              <span>📅 {new Date(task.due_date).toLocaleDateString()}</span>
                            )}
                          </div>
                        </div>
                        {task.description && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{task.description}</p>
                        )}
                        {task.blocked_by_detail && task.blocked_by_detail.length > 0 && (
                          <div className="mt-1 text-xs text-slate-500">
                            🚫 Waiting on: {task.blocked_by_detail.map((b: AnyRecord) => b.title).join(', ')}
                          </div>
                        )}
                        {/* Quick status transition buttons */}
                        {transitions.length > 0 && (
                          <div className="flex gap-1 mt-2" onClick={(e) => e.stopPropagation()}>
                            {transitions.map((t) => (
                              <button
                                key={t.to}
                                onClick={() => handleTaskMove(task.id, t.to)}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white border border-slate-600 transition-colors"
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Review Notes */}
      <ReviewNotesSection projectId={proj.id} projectSlug={proj.slug} />

      {/* File Upload */}
      <div>
        <h2 className="text-lg font-semibold text-slate-100 mb-4">📎 Files</h2>
        {files && Array.isArray(files) && files.length > 0 && (
          <div className="space-y-2 mb-4">
            {files.map((file: AnyRecord) => (
              <div key={file.id} className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-lg p-2">
                <span>📄</span>
                <span className="text-sm text-slate-200">{file.filename || file.file}</span>
                <span className="text-xs text-slate-500 ml-auto">{new Date(file.uploaded_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        )}
        <FileUpload projectId={proj.id} projectSlug={proj.slug} />
      </div>

      {/* Back */}
      <button
        onClick={() => navigate('/projects')}
        className="text-sm text-slate-400 hover:text-blue-400 transition-colors"
      >
        ← Back to Projects
      </button>

      {/* Task modal */}
      <CreateTaskModal
        open={showCreateTask || !!editingTask}
        onClose={() => {
          setShowCreateTask(false);
          setEditingTask(null);
        }}
        initialProjectId={proj.id}
        initialTask={editingTask}
      />
    </div>
  );
}
