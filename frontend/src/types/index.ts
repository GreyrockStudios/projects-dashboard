// Project types
export type ProjectStatus = 'planning' | 'plan_reviewed' | 'active' | 'on_hold' | 'completed' | 'archived';
export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'blocked' | 'review' | 'done';
export type Priority = 'low' | 'medium' | 'high' | 'critical';

export interface Agent {
  id: string;
  name: string;
  emoji: string;
  is_active: boolean;
  last_heartbeat: string | null;
  current_task: number | null;
  task_count?: number;
  primary_task_count?: number;
  in_progress_count?: number;
}

export interface AgentTaskSummary {
  in_progress: number;
  todo: number;
  blocked: number;
  review: number;
  backlog: number;
}

export interface AgentAssignments {
  id: string;
  name: string;
  emoji: string;
  is_active: boolean;
  last_heartbeat: string | null;
  current_tasks: Task[];
  current_projects: { id: number; name: string; slug: string; status: string; priority: string }[];
  task_summary: AgentTaskSummary;
}

export interface ProjectFile {
  id: number;
  project: number;
  file: string;
  file_url?: string;
  filename?: string;
  name: string;
  uploaded_at?: string;
  uploaded_by?: number | null;
  uploaded_by_name?: string | null;
  size?: number;
  file_size?: number;
  content_type?: string;
  description?: string;
  created_at: string;
}

export interface Project {
  id: number;
  name: string;
  slug: string;
  description: string;
  status: ProjectStatus;
  priority: Priority;
  progress: number;
  owner: number | null;
  owner_name: string | null;
  contributors: number[];
  task_count: number;
  task_done: number;
  github_repo: string | null;
  production_url: string | null;
  notes: string | null;
  url: string;
  lead: string | null;
  lead_name: string | null;
  lead_emoji: string | null;
  parent: number | null;
  plan: string;
  has_plan: boolean;
  plan_reviewed: boolean;
  plan_reviewed_by: string | null;
  plan_reviewed_by_name: string | null;
  plan_reviewed_by_emoji: string | null;
  plan_reviewed_at: string | null;
  assigned_agents: string[];
  assigned_agents_detail: Agent[];
  tasks_needing_plans?: number;
  files?: ProjectFile[];
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: number;
  project: number;
  project_name?: string;
  project_slug?: string;
  parent_task: number | null;
  title: string;
  description: string;
  plan: string;
  has_plan: boolean;
  status: TaskStatus;
  due_date: string | null;
  sort_order: number;
  assigned_to: string | null;
  assigned_to_name?: string;
  assigned_to_emoji?: string;
  assigned_agents: string[];
  assigned_agents_detail: Agent[];
  blocked_by: number[];
  blocked_by_detail: { id: number; title: string; status: TaskStatus }[];
  is_blocked: boolean;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface StatusUpdate {
  id: number;
  agent: string;
  agent_name: string;
  agent_emoji: string;
  message: string;
  update_type?: string;
  project: number | null;
  project_name: string | null;
  project_slug: string | null;
  created_at: string;
}

export interface DashboardStats {
  total_projects: number;
  active_projects: number;
  total_tasks: number;
  completed_tasks: number;
  blocked_tasks: number;
  agents_count: number;
  projects_needing_plans?: number;
  tasks_needing_plans?: number;
  recent_updates: StatusUpdate[];
}

export interface CreateProjectData {
  name: string;
  description?: string;
  priority?: Priority;
  status?: ProjectStatus;
  github_repo?: string;
  production_url?: string;
  notes?: string;
  plan?: string;
  assigned_agents?: string[];
}

export interface CreateTaskData {
  project: number;
  title: string;
  description?: string;
  status?: TaskStatus;
  due_date?: string | null;
  assigned_to?: string | null;
  assigned_agents?: string[];
  blocked_by?: number[];
  plan?: string;
}// Add to /opt/projects-dashboard/frontend/src/types/index.ts

export type ReviewNoteKind = 'bug' | 'change' | 'feature' | 'question' | 'completion' | 'cold_review';
export type ReviewNoteStatus = 'open' | 'acknowledged' | 'in_progress' | 'resolved' | 'wontfix';

export interface ReviewNote {
  id: number;
  project: number;
  project_name: string;
  project_slug: string;
  task: number | null;
  task_title: string | null;
  kind: ReviewNoteKind;
  title: string;
  body: string;
  status: ReviewNoteStatus;
  suggested_action: string;
  auto_task_title: string;
  auto_task_created: number | null;
  auto_task_id: number | null;
  created_by: string | null;
  created_by_name: string | null;
  created_by_emoji: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export const REVIEW_KIND_LABELS: Record<ReviewNoteKind, string> = {
  bug: 'Bug',
  change: 'Change Request',
  feature: 'New Feature',
  question: 'Question',
  completion: 'Completion Note',
  cold_review: 'Cold-Start Review',
};

export const REVIEW_STATUS_LABELS: Record<ReviewNoteStatus, string> = {
  open: 'Open',
  acknowledged: 'Acknowledged',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  wontfix: "Won't Fix",
};

export const REVIEW_STATUS_COLORS: Record<ReviewNoteStatus, string> = {
  open: 'bg-red-900/40 text-red-300 border-red-800',
  acknowledged: 'bg-yellow-900/40 text-yellow-300 border-yellow-800',
  in_progress: 'bg-blue-900/40 text-blue-300 border-blue-800',
  resolved: 'bg-green-900/40 text-green-300 border-green-800',
  wontfix: 'bg-slate-800 text-slate-400 border-slate-700',
};

export const REVIEW_KIND_COLORS: Record<ReviewNoteKind, string> = {
  bug: 'bg-red-900/30 text-red-400 border-red-800',
  change: 'bg-yellow-900/30 text-yellow-300 border-yellow-800',
  feature: 'bg-purple-900/30 text-purple-300 border-purple-800',
  question: 'bg-blue-900/30 text-blue-300 border-blue-800',
  completion: 'bg-green-900/30 text-green-300 border-green-800',
  cold_review: 'bg-indigo-900/30 text-indigo-300 border-indigo-800',
};

export const REVIEW_KIND_ICONS: Record<ReviewNoteKind, string> = {
  bug: '🐛',
  change: '🔧',
  feature: '✨',
  question: '❓',
  completion: '✅',
  cold_review: '📖',
};