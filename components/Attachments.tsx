'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FileAudio, Paperclip, Play, Square } from 'lucide-react';
import { CRM_API, ActivityFile, errMsg } from '../lib/api';

const isAudio = (f: ActivityFile) => /^audio\//.test(f.mimeType || '') || /\.(mp3|m4a|wav|amr|aac|ogg|opus|3gp)$/i.test(f.name);

/**
 * Files saved together with a call or remark (e.g. the call recording), shown under it.
 * A recording plays in place; other files download.
 */
export function Attachments({ leadId, files }: { leadId: string; files?: ActivityFile[] }) {
  const [player, setPlayer] = useState<{ id: string; url: string } | null>(null);
  const [loading, setLoading] = useState('');
  useEffect(() => () => { if (player) URL.revokeObjectURL(player.url); }, [player]);
  if (!files?.length) return null;

  const open = async (f: ActivityFile) => {
    if (!isAudio(f)) {
      CRM_API.downloadFile(leadId, { _id: f.fileId, originalName: f.name, mimeType: f.mimeType || '', size: 0, category: '', uploadedByName: '', createdAt: '' })
        .catch((e) => toast.error(errMsg(e)));
      return;
    }
    if (player?.id === f.fileId) { setPlayer(null); return; }
    setLoading(f.fileId);
    try { setPlayer({ id: f.fileId, url: await CRM_API.fileObjectUrl(leadId, f.fileId) }); }
    catch (e) { toast.error(errMsg(e)); }
    finally { setLoading(''); }
  };

  return (
    <div className="mt-1.5 space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {files.map((f) => {
          const audio = isAudio(f);
          const playing = player?.id === f.fileId;
          return (
            <button key={f.fileId} type="button" onClick={() => open(f)} disabled={loading === f.fileId}
              title={audio ? (playing ? 'Stop' : 'Play recording') : 'Download'}
              className="inline-flex items-center gap-1.5 max-w-full rounded-lg border border-gold/30 bg-gold/5 px-2 py-1 text-[11px] text-gold hover:bg-gold/10 cursor-pointer disabled:opacity-60">
              {audio ? <FileAudio className="w-3.5 h-3.5 shrink-0" /> : <Paperclip className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{audio ? 'Call recording' : f.name}</span>
              {audio && (playing ? <Square className="w-3 h-3 shrink-0" /> : <Play className="w-3 h-3 shrink-0" />)}
            </button>
          );
        })}
      </div>
      {player && (
        <audio controls autoPlay src={player.url} className="w-full h-8"
          onError={() => toast.error('This recording format cannot play in the browser. Download it from the Files tab.')} />
      )}
    </div>
  );
}
