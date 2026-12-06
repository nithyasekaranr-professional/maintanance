import { useState } from 'react'
import { Card } from '../../components/Chart'
import { Badge } from '../../components/ui'
import { useMotor } from '../context'
import { cards } from '../insights'
import { JobsTable } from '../parts'

const TONE = { red: '#d63a3b', orange: '#e76624', amber: '#d28e05', blue: '#257de0', green: '#0a8f3c' }

export default function Insights() {
  const { jobs, year } = useMotor()
  const list = cards(jobs)
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="space-y-5">
      <Card title="Insights and actions" sub={`${year} register: each finding is counted from the lines, with the action it points to. Amounts at stake are the cost involved, not a promised saving.`} delay={0}>
        <p className="text-sm sub">Open a card to see the motors behind it.</p>
      </Card>
      <div className="grid lg:grid-cols-2 gap-5">
        {list.map((k, i) => (
          <Card key={k.id} lift delay={i * 60} className="mo-insight" >
            <div className="flex items-start gap-4" style={{ borderColor: TONE[k.tone] }}>
              <div className="shrink-0 text-center min-w-[92px]">
                <div className="text-2xl font-black tabular-nums" style={{ color: TONE[k.tone] }}>{k.big}</div>
                <div className="sub text-[11px] leading-tight">{k.bigSub}</div>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-extrabold text-[15px] leading-tight">{k.title}</h3>
                <ul className="text-[13px] mt-2 space-y-1 list-disc pl-4">{k.evidence.map((e, j) => <li key={j}>{e}</li>)}</ul>
                <p className="text-[13px] mt-3 rounded-lg p-2.5" style={{ background: 'color-mix(in srgb, var(--accent) 10%, transparent)' }}><b>Action: </b>{k.action}</p>
                {k.jobs && k.jobs.length > 0 && <button className="chip mt-3" onClick={() => setOpen(open === k.id ? null : k.id)}>{open === k.id ? 'Hide' : 'Show'} {k.jobs.length} motors</button>}
              </div>
            </div>
            {open === k.id && k.jobs && <div className="mt-3"><JobsTable jobs={k.jobs} /></div>}
          </Card>))}
      </div>
      {!list.length && <Badge tone="gray">No jobs in the chosen months.</Badge>}
    </div>
  )
}
