import { useState, useCallback } from 'react';
import { useUploadProjectFile } from '../hooks/useQueries';

interface FileUploadProps {
  projectId?: number;
  projectSlug?: string;
  description?: string;
}

export default function FileUpload({ projectId, projectSlug, description }: FileUploadProps) {
  const [dragOver, setDragOver] = useState(false);
  const upload = useUploadProjectFile();

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files) return;
      Array.from(files).forEach((file) => {
        const slug = projectSlug || (projectId ? String(projectId) : '');
        upload.mutate({ projectSlug: slug, file, description });
      });
    },
    [projectSlug, projectId, description, upload],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles],
  );

  const inputId = `file-upload-${projectSlug || projectId || 'new'}`;

  return (
    <div
      className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
        dragOver
          ? 'border-blue-500 bg-blue-500/10'
          : 'border-slate-600 hover:border-slate-500'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <input
        type="file"
        id={inputId}
        className="hidden"
        multiple
        onChange={(e) => handleFiles(e.target.files)}
      />
      <label htmlFor={inputId} className="cursor-pointer">
        <div className="text-3xl mb-2">📎</div>
        <p className="text-sm text-slate-300">
          Drop files here or <span className="text-blue-400 underline">browse</span>
        </p>
        <p className="text-xs text-slate-500 mt-1">Plans, docs, images — anything for the agent</p>
      </label>
      {upload.isPending && (
        <p className="text-xs text-blue-400 mt-2">Uploading...</p>
      )}
      {upload.isError && (
        <p className="text-xs text-red-400 mt-2">Upload failed. Try again.</p>
      )}
    </div>
  );
}