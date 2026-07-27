import { useState } from 'react';
import { Card, Toggle } from '../components/UI';
import Markdown from '../components/Markdown';
import { useAgentAssignments, useAssignTask, useUnassignTask, useToggleAgentActive, useClaimTask, useMoveTask } from '../hooks/useQueries';
import CreateTaskModal from '../components/CreateTaskModal';
import type { Task, TaskStatus } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

const STATUS_BADGES: Record<TaskStatus, { bg: string; label: string }> = {
  backlog: { bg: 'bg-slate-600 text-slate-300', label: 'Backlog' },
  todo: { bg: 'bg-slate-500 text-slate-200', label: 'To Do' },
  in_progress: { bg: 'bg-blue-500 text-white', label: 'In Progress' },
  blocked: { bg: 'bg-red-500 text-white', label: 'Blocked' },
  review: { bg: 'bg-yellow-500 text-slate-900', label: 'In Review' },
  done: { bg: 'bg-green-500 text-white', label: 'Done' },
};

const statusTransitions: Record<string, { to: string; label: string }[]> = {
  backlog: [{ to: 'todo', label: '→ To Do' }],
  todo: [{ to: 'in_progress', label: '→ In Progress' }],
  in_progress: [{ to: 'review', label: '→ Review' }, { to: 'done', label: '→ Done' }],
  review: [{ to: 'done', label: '→ Done' }, { to: 'blocked', label: '→ Blocked' }],
  blocked: [{ to: 'todo', label: '→ To Do' }],
  done: [],
};

function TaskCard({ task, onAssign, onUnassign, onClaim, onMove }: { task: Task; onAssign?: (agentId: string) => void; onUnassign?: (agentId: string) => void; onClaim?: (agentId: string) => void; onMove?: (id: number, status: string) => void }) {
  const transitions = statusTransitions[task.status] || [];
  return (
    <Card className="!p-3 hover:border-blue-500/40 transition-all">
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs px-1.5 py-0.5 rounded ${STATUS_BADGES[task.status as TaskStatus]?.bg || 'bg-slate-700 text-slate-300'}`}>
              {STATUS_BADGES[task.status as TaskStatus]?.label || task.status}
            </span>
            {!task.has_plan && (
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
          <h4 className="text-sm font-medium text-slate-100 truncate">{task.title}</h4>
          <p className="text-xs text-slate-400 mt-0.5">
            {task.project_name || 'Unassigned'}
            {task.due_date && <span className="ml-2">📅 {new Date(task.due_date).toLocaleDateString()}</span>}
          </p>
        </div>
      </div>

      {task.plan && (
        <details className="mt-2">
          <summary className="text-xs text-blue-400 cursor-pointer hover:text-blue-300">View plan</summary>
          <div className="mt-2 p-2 bg-slate-900/50 rounded border border-slate-700 max-h-48 overflow-y-auto">
            <Markdown source={task.plan} />
          </div>
        </details>
      )}

      {task.blocked_by_detail && task.blocked_by_detail.length > 0 && (
        <div className="mt-2 text-xs text-slate-400">
          🚫 Blocked by: {task.blocked_by_detail.map((b) => b.title).join(', ')}
        </div>
      )}

      {task.assigned_agents_detail && task.assigned_agents_detail.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.assigned_agents_detail.map((a) => (
            <span
              key={a.id}
              className="inline-flex items-center gap-1 text-xs px-2 py-0.5 bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded-full"
            >
              {a.emoji} {a.name}
              {onUnassign && (
                <button
                  onClick={() => onUnassign(a.id)}
                  className="ml-1 hover:text-red-300"
                  title="Unassign"
                >
                  ✕
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Quick status transition buttons */}
      {transitions.length > 0 && onMove && (
        <div className="flex gap-1 mt-2">
          {transitions.map((t) => (
            <button
              key={t.to}
              onClick={() => onMove(task.id, t.to)}
              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white border border-slate-600 transition-colors"
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {onAssign && task.status === 'todo' && (
        <div className="mt-2 space-y-1">
          <button
            onClick={() => onClaim?.("flint")}
            className="w-full text-xs px-2 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded font-medium transition-colors"
            title="Atomic claim — runs all gates (active agent, no race, no blockers)"
          >
            🎯 Claim as 🪨 Flint
          </button>
          <div className="flex gap-1">
            {['flint', 'steel', 'ember']
              .filter((id) => !task.assigned_agents.includes(id))
              .map((id) => (
                <button
                  key={id}
                  onClick={() => onAssign(id)}
                  className="flex-1 text-xs px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded transition-colors"
                  title="Manual assign (no gates)"
                >
                  + {id === 'flint' ? '🪨' : id === 'steel' ? '🛠️' : '🔥'}
                </button>
              ))}
          </div>
        </div>
      )}
    </Card>
  );
}

export default function AgentsPage() {
  const { data, isLoading } = useAgentAssignments();
  const assignTask = useAssignTask();
  const claimTask = useClaimTask();
  const unassignTask = useUnassignTask();
  const toggleActive = useToggleAgentActive();
  const moveTask = useMoveTask();
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateTask, setShowCreateTask] = useState(false);

  const handleTaskMove = async (taskId: number, newStatus: string) => {
    try {
      await moveTask.mutateAsync({ id: taskId, status: newStatus });
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.error || 'Failed to move task';
      alert(msg);
    }
  };

  if (isLoading) {
    return <div className="text-slate-400">Loading...</div>;
  }

  const agents = data?.agents || [];
  const availableTasks = (data?.available_tasks || []) as Task[];

  // Filter available tasks by search
  const filteredAvailable = availableTasks.filter(
    (t) =>
      !searchTerm ||
      t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.project_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Agent Swarm</h1>
          <p className="text-sm text-slate-400">
            Toggle agents on/off to control who picks up tasks from the pool.
          </p>
        </div>
        <button
          onClick={() => setShowCreateTask(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-500 transition-colors"
        >
          + New Task
        </button>
      </div>

      {/* Agent Status Cards with toggle switches */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {agents.map((agent: AnyRecord) => {
          const summary = agent.task_summary || {};
          const isActive = agent.is_active;
          return (
            <Card key={agent.id} className={isActive ? 'border-green-500/30' : 'border-slate-700 opacity-60'}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-3xl">{agent.emoji}</span>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-100">{agent.name}</h3>
                    <p className="text-xs text-slate-400">
                      {agent.last_heartbeat
                        ? `Last seen ${new Date(agent.last_heartbeat).toLocaleTimeString()}`
                        : 'No heartbeat yet'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-medium ${isActive ? 'text-green-400' : 'text-slate-500'}`}>
                    {isActive ? 'Active' : 'Off'}
                  </span>
                  <Toggle
                    checked={isActive}
                    onChange={(checked) => toggleActive.mutate({ agentId: agent.id, isActive: checked })}
                    label={`${agent.name} ${isActive ? 'active' : 'inactive'}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1 text-center">
                <div>
                  <div className="text-lg font-bold text-blue-400">{summary.in_progress || 0}</div>
                  <div className="text-[10px] text-slate-500 uppercase">Doing</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-slate-300">{summary.todo || 0}</div>
                  <div className="text-[10px] text-slate-500 uppercase">To Do</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-yellow-400">{summary.review || 0}</div>
                  <div className="text-[10px] text-slate-500 uppercase">Review</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-red-400">{summary.blocked || 0}</div>
                  <div className="text-[10px] text-slate-500 uppercase">Blocked</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-slate-400">{summary.backlog || 0}</div>
                  <div className="text-[10px] text-slate-500 uppercase">Backlog</div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Two-column layout: Agent columns on left, Unassigned tasks on right */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Agent task columns */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Active Workload</h2>
          {agents.map((agent: AnyRecord) => {
            const tasks = (agent.current_tasks || []) as Task[];
            return (
              <Card key={agent.id} className="!p-4">
                <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-700">
                  <span className="text-xl">{agent.emoji}</span>
                  <h3 className="font-medium text-slate-100">{agent.name}</h3>
                  <span className="text-xs text-slate-500">· {tasks.length} active tasks</span>
                </div>
                {tasks.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No active tasks. Pick from available →</p>
                ) : (
                  <div className="space-y-2">
                    {tasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onUnassign={(agentId) => unassignTask.mutate({ taskId: task.id, agentId })}
                        onMove={handleTaskMove}
                      />
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>

        {/* Available unassigned tasks */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
              Available Tasks ({filteredAvailable.length})
            </h2>
            <input
              type="text"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 w-32"
            />
          </div>
          <Card className="!p-4">
            {filteredAvailable.length === 0 ? (
              <p className="text-sm text-slate-500">No unassigned tasks. Every task is owned.</p>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {filteredAvailable.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onAssign={(agentId) => assignTask.mutate({ taskId: task.id, agentId })}
                    onMove={handleTaskMove}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <CreateTaskModal
        open={showCreateTask}
        onClose={() => setShowCreateTask(false)}
      />
    </div>
  );
}
