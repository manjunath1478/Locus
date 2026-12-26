import { useState } from 'react';
import { backup, restore } from '@/lib/backup';
export function WorkspaceBackup() {
  const [message, set] = useState(''),
    [file, choose] = useState<File>(),
    [busy, wait] = useState(false);
  return (
    <details className="pulse-card">
      <summary className="cursor-pointer font-medium">Workspace backup · JSON</summary>
      <p className="my-3">
        Includes local workspace data, media, projects and chats. Keep this file private. Restore
        merges records and overwrites matching local data for this account.
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          wait(true);
          try {
            const url = URL.createObjectURL(await backup()),
              a = document.createElement('a');
            a.href = url;
            a.download = 'LOCUS-' + new Date().toISOString().slice(0, 10) + '.json';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            set('Backup created');
          } catch (e) {
            set(String(e));
          } finally {
            wait(false);
          }
        }}
      >
        Export workspace
      </button>{' '}
      <label className="cursor-pointer p-2">
        Import JSON
        <input
          className="sr-only"
          type="file"
          accept=".json"
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </label>
      {file && (
        <button
          disabled={busy}
          onClick={async () => {
            wait(true);
            try {
              await restore(file);
              location.reload();
            } catch (e) {
              set(String(e));
              wait(false);
            }
          }}
        >
          Restore {file.name} and reload
        </button>
      )}
      <p role="status">{busy ? 'Working…' : message}</p>
    </details>
  );
}
