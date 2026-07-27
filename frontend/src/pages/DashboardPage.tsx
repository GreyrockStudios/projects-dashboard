import { useDashboardStats, useAgents, useProjects, useStatusUpdates } from '../hooks/useQueries';
import { Card, Spinner, StatusBadge, ProgressBar } from '../components/UI';
import AgentCard from '../components/AgentCard';
import ActivityFeed from '../components/ActivityFeed';
import { Link } from 'react-router-dom';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

function StatCard({ label, value, icon }: { label: string; value: number | string; icon: string }) {
  return (
    <Card className="flex items-center gap-3">
      <span className="text-2xl">{icon}</span>
      <div>
        <div className="text-2xl font-bold text-slate-100">{value}</div>
        <div className="text-xs text-slate-400">{label}</div>
      </div>
    </Card>
  );
}

function ProjectMiniCard({ project }: { project: AnyRecord }) {
  return (
    <Link to={`/projects/${project.slug}`}>
      <Card className="group hover:border-blue-500/50 transition-all">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-medium text-slate-100 group-hover:text-blue-400 transition-colors truncate">
            {project.name}
          </h3>
          <StatusBadge status={project.status} />
        </div>
        {project.description && (
          <p className="text-xs text-slate-400 line-clamp-1 mb-2">{project.description}</p>
        )}
        <div className="flex items-center gap-2">
          <ProgressBar value={project.progress ?? 0} className="flex-1" />
          <span className="text-xs text-slate-500 font-mono">{project.progress ?? 0}%</span>
        </div>
      </Card>
    </Link>
  );
}

export default function DashboardPage() {
  const { data: stats, isLoading: statsLoading } = useDashboardStats();
  const { data: agents, isLoading: agentsLoading } = useAgents();
  const { data: projects, isLoading: projectsLoading } = useProjects();
  const { data: updates } = useStatusUpdates();

  if (statsLoading && agentsLoading && projectsLoading) {
    return <Spinner />;
  }

  const activeProjects = (projects as AnyRecord[] | undefined)?.filter((p: AnyRecord) => p.status === 'active') || [];
  const statsData = stats as AnyRecord | undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Dashboard</h1>
        <p className="text-sm text-slate-400">Greyrock Studio project overview</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          icon="📁"
          label="Total Projects"
          value={statsData?.total_projects ?? (projects as AnyRecord[])?.length ?? 0}
        />
        <StatCard
          icon="🟢"
          label="Active Projects"
          value={statsData?.active_projects ?? activeProjects.length}
        />
        <StatCard
          icon="✅"
          label="Tasks Done"
          value={statsData?.completed_tasks ?? 0}
        />
        <StatCard
          icon="🤖"
          label="Agents"
          value={statsData?.agents_count ?? (agents as AnyRecord[])?.length ?? 0}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Agent Cards */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Agents</h2>
          {agentsLoading ? (
            <Spinner />
          ) : agents && (agents as AnyRecord[]).length > 0 ? (
            <div className="space-y-2">
              {(agents as AnyRecord[]).map((agent: AnyRecord) => (
                <AgentCard key={agent.id} agent={agent} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No agents online</p>
          )}
        </div>

        {/* Project Cards */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Active Projects</h2>
            <Link to="/projects" className="text-xs text-blue-400 hover:text-blue-300">
              View all →
            </Link>
          </div>
          {projectsLoading ? (
            <Spinner />
          ) : activeProjects.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeProjects.slice(0, 6).map((project: AnyRecord) => (
                <ProjectMiniCard key={project.id} project={project} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No active projects</p>
          )}
        </div>
      </div>

      {/* Activity Feed */}
      <div>
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Recent Activity</h2>
        <ActivityFeed updates={(updates as AnyRecord[]) ?? statsData?.recent_updates ?? []} />
      </div>
    </div>
  );
}