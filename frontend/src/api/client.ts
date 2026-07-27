import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Projects
export const getProjects = () => api.get('/projects/');
export const getProject = (slug: string) => api.get(`/projects/${slug}/`);
export const createProject = (data: Record<string, unknown>) => api.post('/projects/', data);
export const updateProject = (id: number, data: Record<string, unknown>) => api.patch(`/projects/${id}/`, data);
export const deleteProject = (id: number) => api.delete(`/projects/${id}/`);
export const uploadProjectFile = (projectSlug: string, file: File, description = '') => {
  const formData = new FormData();
  formData.append('file', file);
  if (description) formData.append('description', description);
  return api.post(`/projects/${projectSlug}/upload_file/`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};
export const getProjectFiles = (projectId: number) => api.get(`/projects/${projectId}/files/`);
export const generateProjectPlan = (projectSlug: string, prompt = '') =>
  api.post(`/projects/${projectSlug}/generate_plan/`, prompt ? { prompt } : {});
export const reviewProjectPlan = (projectSlug: string, agentId: string) =>
  api.post(`/projects/${projectSlug}/review_plan/`, { agent_id: agentId });
export const assignAgentsToProject = (projectSlug: string, agentIds: string[]) =>
  api.post(`/projects/${projectSlug}/assign_agents/`, { agent_ids: agentIds });

// Tasks
export const getTasks = () => api.get('/tasks/');
export const getTask = (id: number) => api.get(`/tasks/${id}/`);
export const createTask = (data: Record<string, unknown>) => api.post('/tasks/', data);
export const updateTask = (id: number, data: Record<string, unknown>) => api.patch(`/tasks/${id}/`, data);
export const deleteTask = (id: number) => api.delete(`/tasks/${id}/`);
export const moveTask = (id: number, status: string) => api.patch(`/tasks/${id}/move/`, { status });
export const generateTaskPlan = (taskId: number, prompt = '') =>
  api.post(`/tasks/${taskId}/generate_plan/`, prompt ? { prompt } : {});

// Agents
export const getAgents = () => api.get('/agents/');

// Dashboard
export const getDashboardStats = () => api.get('/dashboard/stats/');

// Status Updates
export const getStatusUpdates = () => api.get('/status-updates/');

// Agent Assignments (the new "pick which agents are working" page)
export const getAgentAssignments = () => api.get('/agent-assignments/');
export const assignTask = (taskId: number, agentId: string) =>
  api.post('/agent-assignments/', { task_id: taskId, agent_id: agentId, action: 'assign' });
export const unassignTask = (taskId: number, agentId: string) =>
  api.post('/agent-assignments/', { task_id: taskId, agent_id: agentId, action: 'unassign' });
export const toggleAgentActive = (agentId: string, isActive: boolean) =>
  api.post('/agent-assignments/', { agent_id: agentId, action: 'set_active', is_active: isActive });

// Heartbeat
export const sendHeartbeat = (data: Record<string, unknown>) => api.post('/heartbeat/', data);


// === Review Notes ===
export interface ReviewNoteData {
  project: number;
  task?: number | null;
  kind: 'bug' | 'change' | 'feature' | 'question';
  title: string;
  body?: string;
  status?: 'open' | 'acknowledged' | 'in_progress' | 'resolved' | 'wontfix';
  suggested_action?: string;
  auto_task_title?: string;
  created_by_id?: string;
}

export const getReviewNotes = (projectId?: number, status?: string) => {
  const params: Record<string, string> = {};
  if (projectId) params.project = String(projectId);
  if (status) params.status = status;
  return api.get('/review-notes/', { params });
};

export const getReviewNote = (id: number) => api.get(`/review-notes/${id}/`);

export const createReviewNote = (data: ReviewNoteData) =>
  api.post('/review-notes/', data);

export const updateReviewNote = (id: number, data: Partial<ReviewNoteData>) =>
  api.patch(`/review-notes/${id}/`, data);

export const deleteReviewNote = (id: number) =>
  api.delete(`/review-notes/${id}/`);

export const createTaskFromReviewNote = (id: number, title?: string, agentId?: string) =>
  api.post(`/review-notes/${id}/create_task/`, {
    title: title || undefined,
    agent_id: agentId || 'flint',
  });

export const resolveReviewNote = (id: number) =>
  api.post(`/review-notes/${id}/resolve/`, {});

export const claimTask = (taskId: number, agentId: string) =>
  api.post(`/tasks/${taskId}/claim/`, { agent_id: agentId });

export const coldStartReview = (taskId: number, agentId: string, skipped?: string[], notes?: string) =>
  api.post(`/tasks/${taskId}/cold_start_review/`, {
    agent_id: agentId,
    skipped: skipped || [],
    notes: notes || '',
  });
export default api;