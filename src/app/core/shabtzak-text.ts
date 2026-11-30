import { ShabtzakData, Soldier } from './models';
import { formatDate } from './share';

/** WhatsApp-ready text: vehicle -> role: full name – personal number. */
export function shabtzakText(
  title: string,
  date: string,
  notes: string,
  data: ShabtzakData,
  soldiers: Map<string, Soldier>,
): string {
  const lines: string[] = [];
  const head = ['שבצ"ק', title.trim(), formatDate(date)].filter(Boolean).join(' – ');
  lines.push(`*${head}*`);
  for (const v of data.vehicles) {
    lines.push('');
    lines.push(`🚙 *${v.name}*${v.plate ? ` (${v.plate})` : ''}`);
    let any = false;
    for (const slot of v.slots) {
      const s = slot.soldierId ? soldiers.get(slot.soldierId) : undefined;
      if (!s) continue;
      any = true;
      const role = slot.role.trim() ? `${slot.role}: ` : '';
      lines.push(`• ${role}${s.full_name} – ${s.personal_number}`);
    }
    if (!any) lines.push('• (ריק)');
  }
  if (notes.trim()) {
    lines.push('');
    lines.push(`📝 ${notes.trim()}`);
  }
  return lines.join('\n');
}
