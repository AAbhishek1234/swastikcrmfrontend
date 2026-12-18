'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Check, Clock, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import { CRM_API, Task, errMsg, formatDateTime, timeAgo, fromLocalInput } from '../lib/api';
import { Button, Input, cx } from './ui';
import { useCrm } from '../lib/store/store';

export default function TaskRow({ task, onChanged, onEdit, showLead }: { task: Task; onChanged: () => void; onEdit: () => void; showLead?: boolean }) {
  const { isManager } = useCrm(); // only admins delete follow-ups; agents complete or reschedule them
  const [completing, setCompleting] = useState(false);
  const [outcome, setOutcome] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const overdue = task.status === 'Pending' && new Date(task.dueAt).getTime() < Date.now();

  const complete = async () => {
    setBusy(true);
    try {
      await CRM_API.completeTask(task._id, outcome, fromLocalInput(next));
      toast.success('Done ✔'); setCompleting(false); onChanged();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="px-4 sm:px-5 py-3">
      <div className="flex items-start sm:items-center gap-3">
        <button aria-label="Complete task" disabled={task.status !== 'Pending'} onClick={() => setCompleting(!completing)}
          className={cx('w-6 h-6 sm:w-5 sm:h-5 mt-0.5 sm:mt-0 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer',
            task.status === 'Completed' ? 'bg-emerald-500 border-emerald-500 text-white' : overdue ? 'border-rose-400' : 'border-border-subtle hover:border-gold')}>
          {task.status === 'Completed' && <Check className="w-3 h-3" />}
        </button>
        <div className="flex-1 min-w-0">
          <div className={cx('text-sm break-words sm:truncate', task.status === 'Completed' ? 'text-text-muted line-through' : 'text-text-primary')}>{task.title}</div>
          <div className="text-[11px] text-text-muted flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5 sm:mt-0">
            <span>{task.type}</span>
            <span className={overdue ? 'text-rose-400 font-medium' : ''}><Clock className="w-3 h-3 inline -mt-0.5" /> {formatDateTime(task.dueAt)} ({timeAgo(task.dueAt)})</span>
            {task.assignedUser && <span>· {task.assignedUser.name || task.assignedUser.username}</span>}
            {task.priority === 'High' && <span className="sm:hidden text-rose-400 font-medium">· High</span>}
            {showLead && task.lead && <Link href={`/leads/${task.lead._id}`} className="text-gold basis-full sm:basis-auto"><span className="hidden sm:inline">· </span>{task.lead.name} ({task.lead.phone})</Link>}
            {task.outcome && <span className="text-emerald-400">· {task.outcome}</span>}
          </div>
        </div>
        {task.priority === 'High' && <span className="hidden sm:inline text-[10px] text-rose-400 border border-rose-500/30 px-1.5 rounded">High</span>}
        {task.status === 'Pending' && (
          <div className="flex shrink-0 -mr-2 sm:mr-0">
            <Button size="sm" variant="ghost" aria-label="Edit task" className="max-sm:px-2" onClick={onEdit}><Pencil className="w-3.5 h-3.5" /></Button>
            {isManager && (
            <Button size="sm" variant="ghost" aria-label="Delete task" className="max-sm:px-2 hover:!text-rose-400"
              onClick={async () => { if (!confirm('Delete this task?')) return; try { await CRM_API.deleteTask(task._id); onChanged(); } catch (e) { toast.error(errMsg(e)); } }}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
            )}
          </div>
        )}
      </div>
      {completing && (
        <div className="mt-3 ml-9 sm:ml-8 grid grid-cols-1 md:grid-cols-[1fr_200px_auto] gap-2">
          <Input value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="Outcome (optional)" />
          <label className="block space-y-1 min-w-0">
            <span className="md:hidden text-[10px] text-text-muted uppercase tracking-wide">Next follow-up (optional)</span>
            <Input type="datetime-local" value={next} onChange={(e) => setNext(e.target.value)} title="Schedule the next follow-up (optional)" />
          </label>
          <Button variant="success" loading={busy} onClick={complete}><CheckCircle2 className="w-4 h-4" />Mark done</Button>
        </div>
      )}
    </div>
  );
}
