'use client';

import Link from 'next/link';
import { jdate } from '../lib/format';

export function InboxRow({ item }) {
  const kind = item.type === 'referral' ? 'ref' : item.type === 'task' ? 'task' : '';
  const kindLabel = item.type === 'referral' ? 'ارجاعیه' : item.type === 'task' ? 'وظیفه' : 'گردش کار';
  const letterId = item.letterId || item.letter_id;
  return (
    <div className="item">
      <div className={`item-icon ${kind}`} aria-hidden="true">{kindLabel.slice(0, 1)}</div>
      <div className="item-main">
        <div className="item-title">{item.title}</div>
        <div className="small muted">{kindLabel} · مهلت: {jdate(item.deadline_at || item.deadlineAt)}</div>
      </div>
      {letterId && <Link className="btn btn-ghost btn-sm" href={`/letters/${letterId}`}>مشاهده</Link>}
    </div>
  );
}
