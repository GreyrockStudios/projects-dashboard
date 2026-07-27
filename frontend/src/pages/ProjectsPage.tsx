import { useMemo, useState } from 'react';
import { useProjects, useCreateProject } from '../hooks/useQueries';
import { useUIStore } from '../stores/uiStore';
import { PageHeader, Spinner, EmptyState } from '../components/UI';
import ProjectCard from '../components/ProjectCard';
import CreateProjectModal from '../components/CreateProjectModal';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived';
type Priority = 'low' | 'medium' | 'high' | 'critical';

const statusFilters: { label: string; value: ProjectStatus | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Planning', value: 'planning' },
  { label: 'On Hold', value: 'on_hold' },
  { label: 'Completed', value: 'completed' },
];

export default function ProjectsPage() {
  const { data: projects, isLoading, error } = useProjects();
  const createProject = useCreateProject();
  const { projectFilter, setProjectFilter, createProjectModalOpen, openCreateProjectModal, closeCreateProjectModal } = useUIStore();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    if (!projects) return [];
    let list = projects as AnyRecord[];
    if (projectFilter !== 'all') {
      list = list.filter((p: AnyRecord) => p.status === projectFilter);
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (p: AnyRecord) =>
          p.name.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q),
      );
    }
    return list;
  }, [projects, projectFilter, search]);

  const handleCreate = (data: Record<string, unknown>) => {
    createProject.mutate(data, {
      onSuccess: () => {
        closeCreateProjectModal();
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        subtitle={`${(projects as AnyRecord[])?.length ?? 0} total projects`}
        action={
          <button
            onClick={openCreateProjectModal}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-500 transition-colors"
          >
            + New Project
          </button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <div className="flex gap-1 bg-slate-800 rounded-lg p-1">
          {statusFilters.map((f) => (
            <button
              key={f.value}
              onClick={() => setProjectFilter(f.value as ProjectStatus | 'all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                projectFilter === f.value
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          placeholder="Search projects..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 w-full sm:w-64"
        />
      </div>

      {/* Project Grid */}
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <div className="text-red-400 text-sm">Error loading projects: {error.message}</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="📁"
          title="No projects found"
          description={projectFilter !== 'all' ? 'Try changing the filter' : 'Create your first project'}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((project: AnyRecord) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}

      <CreateProjectModal
        open={createProjectModalOpen}
        onClose={closeCreateProjectModal}
        onSubmit={handleCreate}
        loading={createProject.isPending}
      />
    </div>
  );
}