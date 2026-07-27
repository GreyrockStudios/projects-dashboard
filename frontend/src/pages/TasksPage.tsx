import { useMemo, useState } from 'react';
import { useTasks, useProjects, useAgents, useMoveTask, useUpdateTask } from '../hooks/useQueries';
import { Card, Spinner, EmptyState } from '../components/UI';
import CreateTaskModal from '../components/CreateTaskModal';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'blocked' | 'review' | 'done';

const columns: { status: TaskStatus; label: string; emoji: string }[] = [
  { status: 'backlog', label: 'Backlog', emoji: '🗂' },
  { status: 'todo', label: 'To Do', emoji: '📋' },
  { status: 'in_progress', label: 'In Progress', emoji: '🔧' },
  { status: 'review', label: 'In Review', emoji: '👀' },
  { status: 'blocked', label: 'Blocked', emoji: '🚫' },
  { status: 'done', label: 'Done', emoji: '✅' },
];

const statusTransitions: Record<TaskStatus, { to: TaskStatus; label: string }[]> = {
  backlog: [{ to: 'todo', label: '→ To Do' }],
  todo: [{ to: 'in_progress', label: '→ In Progress' }],
  in_progress: [{ to: 'review', label: '→ Review' }, { to: 'done', label: '→ Done' }],
  review: [{ to: 'done', label: '→ Done' }, { to: 'blocked', label: '→ Blocked' }],
  blocked: [{ to: 'todo', label: '→ To Do' }],
  done: [],
};

function StatusButtons({ task, onMove }: { task: AnyRecord; onMove: (id: number, status: string) => void }) {
  const transitions = statusTransitions[task.status as TaskStatus] || [];
  if (transitions.length === 0) return null;
  return (
    <div className="flex gap-1 mt-2 flex-wrap">
      {transitions.map((t) => (
        <button
          key={t.to}
          onClick={(e) => { e.stopPropagation(); onMove(task.id, t.to); }}
          className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white border border-slate-600 transition-colors"
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function TaskCard({ task, projectName, agentEmoji, onClick, onMove }: { task: AnyRecord; projectName?: string; agentEmoji?: string; onClick?: () => void; onMove: (id: number, status: string) => void }) {
  return (
    <Card className="!p-3 space-y-1.5 hover:border-blue-500/40 transition-all group cursor-pointer" onClick={onClick}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <span className="text-sm font-medium text-slate-200 group-hover:text-blue-300 transition-colors block">
            {task.title}
          </span>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            {!task.has_plan && task.status !== 'backlog' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                No plan
              </span>
            )}
            {task.is_blocked && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/30">
                Blocked
              </span>
            )}
            {task.assigned_agents_detail && task.assigned_agents_detail.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                {task.assigned_agents_detail.map((a: AnyRecord) => a.emoji).join(' ')} {task.assigned_agents_detail.map((a: AnyRecord) => a.name).join(', ')}
              </span>
            )}
            {task.due_date && (() => {
              const days = Math.ceil((new Date(task.due_date).getTime() - Date.now()) / 86400000);
              if (days <= 2 && days >= 0 && task.status === 'in_progress') {
                return (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30">
                    ⏰ Due in {days}d
                  </span>
                );
              }
              return null;
            })()}
          </div>
        </div>
      </div>
      {task.description && (
        <p className="text-xs text-slate-500 line-clamp-2">{task.description}</p>
      )}
      <div className="flex items-center justify-between text-xs text-slate-600">
        {projectName ? <span>📁 {projectName}</span> : <span className="text-slate-600 italic">Unassigned</span>}
        {task.due_date && <span>📅 {new Date(task.due_date).toLocaleDateString()}</span>}
      </div>
      <StatusButtons task={task} onMove={onMove} />
    </Card>
  );
}

export default function TasksPage() {
  const { data: tasks, isLoading: tasksLoading } = useTasks();
  const { data: projects } = useProjects();
  const { data: agents } = useAgents();
  const moveTask = useMoveTask();
  const updateTask = useUpdateTask();

  const [showCreate, setShowCreate] = useState(false);
  const [editingTask, setEditingTask] = useState<AnyRecord | null>(null);
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');

  const projectMap = useMemo(() => {
    if (!projects) return new Map<number, string>();
    return new Map((projects as AnyRecord[]).map((p: AnyRecord) => [p.id, p.name]));
  }, [projects]);

  const tasksByStatus = useMemo(() => {
    if (!tasks) return new Map<TaskStatus, AnyRecord[]>();
    const map = new Map<TaskStatus, AnyRecord[]>();
    for (const col of columns) {
      map.set(col.status, []);
    }
    for (const task of tasks as AnyRecord[]) {
      const status = task.status as TaskStatus;
      if (map.has(status)) {
        map.get(status)!.push(task);
      }
    }
    return map;
  }, [tasks]);

  const handleCardDrop = async (taskId: number, newStatus: string) => {
    try {
      await moveTask.mutateAsync({ id: taskId, status: newStatus });
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.error || 'Failed to move task';
      alert(msg);
    }
  };

  if (tasksLoading) return <Spinner />;

  const totalTasks = (tasks as AnyRecord[] | undefined)?.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Tasks</h1>
          <p className="text-sm text-slate-400">{totalTasks} tasks across all projects</p>
        </div>
        <div className="flex items-center gap-3">
          {/* View toggle */}
          <div className="flex bg-slate-800 rounded-lg p-1">
            <button
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'kanban' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700'
              }`}
            >
              Kanban
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700'
              }`}
            >
              List
            </button>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-500 transition-colors"
          >
            + New Task
          </button>
        </div>
      </div>

      {totalTasks === 0 ? (
        <EmptyState icon="✅" title="No tasks yet" description="Create your first task to get started." />
      ) : viewMode === 'kanban' ? (
        /* Kanban view */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4">
          {columns.map(({ status, label, emoji }) => {
            const columnTasks = tasksByStatus.get(status) || [];
            return (
              <div
                key={status}
                className="space-y-3"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const id = Number(e.dataTransfer.getData('taskId'));
                  if (id) handleCardDrop(id, status);
                }}
              >
                <div className="flex items-center gap-2 px-1">
                  <span>{emoji}</span>
                  <h3 className="text-sm font-semibold text-slate-300">{label}</h3>
                  <span className="text-xs bg-slate-700 text-slate-400 px-1.5 py-0.5 rounded-full">
                    {columnTasks.length}
                  </span>
                </div>
                <div className="space-y-2 min-h-[120px]">
                  {columnTasks.length === 0 ? (
                    <div className="border border-dashed border-slate-700 rounded-lg p-4 text-center text-xs text-slate-600">
                      No tasks
                    </div>
                  ) : (
                    columnTasks.map((task: AnyRecord) => (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('taskId', String(task.id))}
                      >
                        <TaskCard
                          task={task}
                          projectName={projectMap.get(task.project)}
                          onClick={() => setEditingTask(task)}
                          onMove={handleCardDrop}
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List view */
        <div className="space-y-2">
          {(tasks as AnyRecord[])
            .sort((a: AnyRecord, b: AnyRecord) => {
              const order: Record<string, number> = { in_progress: 0, todo: 1, review: 2, blocked: 3, backlog: 4, done: 5 };
              return (order[a.status] ?? 6) - (order[b.status] ?? 6);
            })
            .map((task: AnyRecord) => (
              <TaskCard
                key={task.id}
                task={task}
                projectName={projectMap.get(task.project)}
                onClick={() => setEditingTask(task)}
                onMove={handleCardDrop}
              />
            ))}
        </div>
      )}

      <CreateTaskModal
        open={showCreate || !!editingTask}
        onClose={() => {
          setShowCreate(false);
          setEditingTask(null);
        }}
        initialTask={editingTask}
      />
    </div>
  );
}
