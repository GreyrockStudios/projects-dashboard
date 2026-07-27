import { Link } from 'react-router-dom';
import { Card, StatusBadge, PriorityBadge, ProgressBar } from './UI';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function ProjectCard({ project }: { project: Record<string, any> }) {
  return (
    <Link to={`/projects/${project.slug}`}>
      <Card className="group hover:border-blue-500/50 transition-all">
        <div className="flex items-start justify-between mb-2">
          <h3 className="font-semibold text-slate-100 group-hover:text-blue-400 transition-colors truncate pr-2">
            {project.name}
          </h3>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <PriorityBadge priority={project.priority} />
            <StatusBadge status={project.status} />
          </div>
        </div>
        {project.description && (
          <p className="text-sm text-slate-400 line-clamp-2 mb-3">
            {project.description}
          </p>
        )}
        <div className="flex items-center gap-3 mb-2">
          <ProgressBar value={project.progress ?? 0} className="flex-1" />
          <span className="text-xs text-slate-400 font-mono w-8 text-right">{project.progress ?? 0}%</span>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span>📋 {project.task_done ?? 0}/{project.task_count ?? 0} tasks</span>
          {project.lead && <span>👤 Lead</span>}
          {project.github_repo && <span>🔗 GitHub</span>}
          {project.production_url && <span>🌐 Live</span>}
        </div>
      </Card>
    </Link>
  );
}