'use client';

import { usePathname } from 'next/navigation';
import { LeadSideList } from '../../../components/LeadSideList';

/**
 * Leads section. When a lead is open (/leads/<id>), the filtered lead list stays on the left (large screens),
 * so the next lead is one click away. The layout stays mounted while moving between leads, so the list keeps its place.
 */
export default function LeadsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const id = pathname.match(/^\/leads\/([^/]+)/)?.[1];
  if (!id) return <>{children}</>;
  return (
    <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:gap-4">
      <LeadSideList currentId={id} />
      <div className="@container flex-1 min-w-0 w-full">{children}</div>
    </div>
  );
}
