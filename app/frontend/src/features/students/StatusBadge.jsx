import { Badge } from '../../components/ui/index.js';
import { CODE, GROUP_CLASS, GROUP_CLASS_TONE } from '../../lib/status.js';

const WAITING = ['1A', '1B'];

export default function StatusBadge({ r }) {
  const label = r.statusCode ? CODE[r.statusCode] || r.statusCode : r.group === 'notwilling' ? CODE['6A'] : r.admitStatus || 'Not listed';
  const tone = WAITING.includes(r.statusCode) ? 'outline' : r.statusCode === '7A' ? 'warn' : r.statusCode === '8Z' ? 'bad' : GROUP_CLASS_TONE[GROUP_CLASS[r.group]] || 'neutral';
  return <>
    <Badge tone={tone}>{label}</Badge>
    {r.convinced && <span title="The Not Joined request was rejected; the student was convinced to join"><Badge tone="info">Convinced to join</Badge></span>}
  </>;
}
