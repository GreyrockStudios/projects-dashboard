import { create } from 'zustand';
import type { ProjectStatus, Priority } from '../types';

interface UIState {
  sidebarOpen: boolean;
  projectFilter: ProjectStatus | 'all';
  createProjectModalOpen: boolean;
  createTaskModalOpen: boolean;
  activeProjectId: number | null;
  taskDragState: { taskId: number | null; fromStatus: string | null };
}

interface UIActions {
  toggleSidebar: () => void;
  setProjectFilter: (filter: ProjectStatus | 'all') => void;
  openCreateProjectModal: () => void;
  closeCreateProjectModal: () => void;
  openCreateTaskModal: (projectId?: number) => void;
  closeCreateTaskModal: () => void;
  setActiveProjectId: (id: number | null) => void;
  setTaskDragState: (state: { taskId: number | null; fromStatus: string | null }) => void;
}

export const useUIStore = create<UIState & UIActions>((set) => ({
  sidebarOpen: true,
  projectFilter: 'all',
  createProjectModalOpen: false,
  createTaskModalOpen: false,
  activeProjectId: null,
  taskDragState: { taskId: null, fromStatus: null },

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setProjectFilter: (filter) => set({ projectFilter: filter }),
  openCreateProjectModal: () => set({ createProjectModalOpen: true }),
  closeCreateProjectModal: () => set({ createProjectModalOpen: false }),
  openCreateTaskModal: () => set({ createTaskModalOpen: true }),
  closeCreateTaskModal: () => set({ createTaskModalOpen: false }),
  setActiveProjectId: (id) => set({ activeProjectId: id }),
  setTaskDragState: (dragState) => set({ taskDragState: dragState }),
}));