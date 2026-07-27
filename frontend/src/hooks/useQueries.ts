import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as api from '../api/client';

// Helper: unwrap paginated or plain responses
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function unwrap(data: any): any[] {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.results)) return data.results;
  return data;
}

// Projects
export const useProjects = () =>
  useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const { data } = await api.getProjects();
      return unwrap(data);
    },
  });

export const useProject = (slug: string) =>
  useQuery({
    queryKey: ['project', slug],
    queryFn: async () => {
      const { data } = await api.getProject(slug);
      return data;
    },
    enabled: !!slug,
  });

export const useCreateProject = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api.createProject(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  });
};

export const useUpdateProject = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { id: number } & Record<string, unknown>) =>
      api.updateProject(params.id, params).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project'] });
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
    },
  });
};

// Plan generation
export const useGenerateProjectPlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, prompt }: { slug: string; prompt?: string }) =>
      api.generateProjectPlan(slug, prompt).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project'] });
    },
  });
};

export const useReviewProjectPlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, agentId }: { slug: string; agentId: string }) =>
      api.reviewProjectPlan(slug, agentId).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project'] });
    },
  });
};

export const useAssignAgentsToProject = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, agentIds }: { slug: string; agentIds: string[] }) =>
      api.assignAgentsToProject(slug, agentIds).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project'] });
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
    },
  });
};

// Tasks
export const useTasks = () =>
  useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const { data } = await api.getTasks();
      return unwrap(data);
    },
  });

export const useCreateTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api.createTask(data).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project'] });
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
    },
  });
};

export const useUpdateTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { id: number } & Record<string, unknown>) =>
      api.updateTask(params.id, params).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project'] });
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
    },
  });
};

export const useMoveTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.moveTask(id, status).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project'] });
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
    },
  });
};

export const useGenerateTaskPlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, prompt }: { id: number; prompt?: string }) =>
      api.generateTaskPlan(id, prompt).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
};

// Agents
export const useAgents = () =>
  useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const { data } = await api.getAgents();
      return unwrap(data);
    },
  });

// Agent Assignments (the "pick which agents are working" page)
export const useAgentAssignments = () =>
  useQuery({
    queryKey: ['agentAssignments'],
    queryFn: async () => {
      const { data } = await api.getAgentAssignments();
      return data;
    },
    refetchInterval: 30000, // refresh every 30s so heartbeats update
  });

export const useAssignTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, agentId }: { taskId: number; agentId: string }) =>
      api.assignTask(taskId, agentId).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['statusUpdates'] });
    },
  });
};

export const useClaimTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, agentId }: { taskId: number; agentId: string }) =>
      api.claimTask(taskId, agentId).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['statusUpdates'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
};

export const useColdStartReview = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, agentId, skipped, notes }: { taskId: number; agentId: string; skipped?: string[]; notes?: string }) =>
      api.coldStartReview(taskId, agentId, skipped, notes).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['statusUpdates'] });
    },
  });
};

export const useUnassignTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, agentId }: { taskId: number; agentId: string }) =>
      api.unassignTask(taskId, agentId).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
};

export const useToggleAgentActive = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ agentId, isActive }: { agentId: string; isActive: boolean }) =>
      api.toggleAgentActive(agentId, isActive).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agentAssignments'] });
      qc.invalidateQueries({ queryKey: ['agents'] });
    },
  });
};

// Dashboard
export const useDashboardStats = () =>
  useQuery({
    queryKey: ['dashboardStats'],
    queryFn: async () => {
      const { data } = await api.getDashboardStats();
      return data;
    },
  });

// Status Updates
export const useStatusUpdates = () =>
  useQuery({
    queryKey: ['statusUpdates'],
    queryFn: async () => {
      const { data } = await api.getStatusUpdates();
      return unwrap(data);
    },
  });

// Project Files
export const useUploadProjectFile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectSlug, file, description }: { projectSlug: string; file: File; description?: string }) =>
      api.uploadProjectFile(projectSlug, file, description),
    onSuccess: (_data, { projectSlug }) => {
      qc.invalidateQueries({ queryKey: ['project', projectSlug] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
};

export const useProjectFiles = (projectId: number) =>
  useQuery({
    queryKey: ['projectFiles', projectId],
    queryFn: async () => {
      const { data } = await api.getProjectFiles(projectId);
      if (Array.isArray(data)) return data;
      if (data && Array.isArray(data.results)) return data.results;
      return data;
    },
    enabled: !!projectId,
  });