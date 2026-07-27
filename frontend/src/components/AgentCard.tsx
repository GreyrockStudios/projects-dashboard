import { Card } from './UI';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AgentCard({ agent }: { agent: Record<string, any> }) {
  const isActive = agent.is_active ?? (agent.status === 'active');
  const statusColor = isActive ? 'bg-green-500' : 'bg-slate-500';
  const taskInfo = agent.assigned_count !== undefined
    ? `${agent.assigned_count} tasks · ${agent.done_count} done`
    : (agent.current_task || 'No current task');

  return (
    <Card className="flex items-center gap-3">
      <span className="text-2xl">{agent.emoji || '🤖'}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-100 truncate">{agent.name}</span>
          <span className={`w-2 h-2 rounded-full ${statusColor}`} />
        </div>
        <p className="text-xs text-slate-400 truncate">
          {taskInfo}
        </p>
      </div>
    </Card>
  );
}