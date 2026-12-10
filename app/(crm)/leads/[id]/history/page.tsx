'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, FileText, Clock, User, Calendar } from 'lucide-react';
import { CRM_API, Lead } from '../../../../../lib/api';
import { StageBadge } from '../../../../../components/ui';

export default function LeadHistoryPage() {
  const params = useParams();
  const id = params.id as string;

  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await CRM_API.getLeadById(id);
        setLead(data);
      } catch (err: any) {
        setError(err?.message || 'Failed to load lead history');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-7 h-7 border-2 border-gold border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !lead) {
    return (
      <div className="text-center py-24 space-y-3">
        <p className="text-text-muted">{error || 'Lead not found'}</p>
        <Link href="/leads" className="text-gold text-sm hover:underline flex items-center justify-center gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Back to Leads
        </Link>
      </div>
    );
  }

  const history = [...lead.history].reverse();
  const firstEntry = lead.history[0];
  const lastEntry = lead.history[lead.history.length - 1];

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-200">

      {/* Header */}
      <div className="flex items-start gap-4">
        <Link href={`/leads/${id}`}
          className="mt-1 p-2 rounded-xl border border-border-subtle hover:bg-card-bg-hover text-text-secondary hover:text-gold transition-colors">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div className="flex-1">
          <p className="text-[10px] text-text-muted uppercase tracking-wider mb-0.5">Lead Audit Trail</p>
          <h1 className="text-2xl font-heading text-text-primary font-semibold">{lead.name}</h1>
          <div className="flex items-center gap-3 mt-1.5">
            <StageBadge status={lead.leadStatus} />
            <span className="text-xs text-text-muted">{lead.phone}</span>
            {lead.assignedTo && (
              <span className="text-xs text-text-muted flex items-center gap-1">
                <User className="w-3 h-3" /> {lead.assignedTo}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card-bg border border-border-subtle rounded-xl p-4">
          <div className="flex items-center gap-2 text-text-muted mb-1">
            <FileText className="w-3.5 h-3.5" />
            <span className="text-[10px] uppercase font-medium tracking-wide">Total Events</span>
          </div>
          <p className="text-2xl font-heading font-semibold text-gold">{lead.history.length}</p>
        </div>
        <div className="bg-card-bg border border-border-subtle rounded-xl p-4">
          <div className="flex items-center gap-2 text-text-muted mb-1">
            <Calendar className="w-3.5 h-3.5" />
            <span className="text-[10px] uppercase font-medium tracking-wide">First Event</span>
          </div>
          <p className="text-sm font-medium text-text-primary">
            {firstEntry ? new Date(firstEntry.changedAt).toLocaleDateString() : '—'}
          </p>
          <p className="text-[10px] text-text-muted mt-0.5">
            {firstEntry ? new Date(firstEntry.changedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
          </p>
        </div>
        <div className="bg-card-bg border border-border-subtle rounded-xl p-4">
          <div className="flex items-center gap-2 text-text-muted mb-1">
            <Clock className="w-3.5 h-3.5" />
            <span className="text-[10px] uppercase font-medium tracking-wide">Last Event</span>
          </div>
          <p className="text-sm font-medium text-text-primary">
            {lastEntry ? new Date(lastEntry.changedAt).toLocaleDateString() : '—'}
          </p>
          <p className="text-[10px] text-text-muted mt-0.5">
            {lastEntry ? new Date(lastEntry.changedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
          </p>
        </div>
      </div>

      {/* Full Timeline */}
      <div className="bg-card-bg border border-border-subtle rounded-2xl p-6">
        <h2 className="text-sm font-heading text-gold flex items-center gap-2 mb-6">
          <FileText className="w-4 h-4" />
          Full Audit Timeline
          <span className="ml-auto text-[10px] text-text-faint font-sans font-normal">newest first</span>
        </h2>

        {history.length === 0 ? (
          <p className="text-center py-8 text-text-faint text-sm">No history events recorded.</p>
        ) : (
          <div className="relative pl-6 border-l border-border-subtle/50 ml-3 space-y-6">
            {history.map((hist, idx) => (
              <div key={idx} className="relative">
                <div className="absolute -left-7.5 top-1.5 w-3.5 h-3.5 rounded-full bg-bg-secondary border-2 border-gold" />
                <div className="space-y-1.5">
                  <div className="flex items-center gap-3 flex-wrap">
                    <StageBadge status={hist.status} />
                    <span className="text-[10px] text-text-muted flex items-center gap-1">
                      <User className="w-3 h-3" /> {hist.changedBy}
                    </span>
                    <span className="text-[10px] text-text-faint flex items-center gap-1 ml-auto">
                      <Clock className="w-3 h-3" />
                      {new Date(hist.changedAt).toLocaleString()}
                    </span>
                  </div>
                  {hist.comment && (
                    <p className="text-text-secondary text-xs bg-bg-primary/30 px-3 py-2 rounded-lg border border-border-faint/30 leading-relaxed">
                      {hist.comment}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
