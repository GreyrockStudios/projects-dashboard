import { Link } from 'react-router-dom';
import { Card } from './UI';

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const updateTypeIcons: Record<string, string> = {
  agent_toggle: '🔄',
  task_claimed: '🎯',
  task_blocked: '🚫',
  plan_approved: '✅',
  task_completed: '🏁',
  status_change: '🔀',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function ActivityFeed({ updates }: { updates: any[] }) {
  if (!updates || updates.length === 0) {
    return <p className="text-slate-500 text-sm">No recent activity</p>;
  }

  return (
    <div className="space-y-2">
      {updates.slice(0, 15).map((update: any) => {
        const typeIcon = updateTypeIcons[update.update_type] || (update.is_blocker ? '🚨' : '💬');
        return (
          <Card key={update.id} className="!p-3">
            <div className="flex items-start gap-2">
              <span className="text-lg flex-shrink-0">{update.agent_emoji || '🤖'}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium text-slate-200">{update.agent_name || 'Agent'}</span>
                  {update.update_type && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400 border border-slate-600">
                      {typeIcon} {update.update_type.replace(/_/g, ' ')}
                    </span>
                  )}
                  <span className="text-xs text-slate-500">{timeAgo(update.created_at)}</span>
                </div>
                <p className="text-sm text-slate-300">{update.message}</p>
                {update.project_slug ? (
                  <Link to={`/projects/${update.project_slug}`} className="text-xs text-blue-400 hover:text-blue-300 mt-0.5 inline-flex items-center gap-1 transition-colors">
                    📁 {update.project_name}
                  </Link>
                ) : update.project_name ? (
                  <span className="text-xs text-blue-400 mt-0.5 inline-block">
                    📁 {update.project_name}
                  </span>
                ) : null}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
