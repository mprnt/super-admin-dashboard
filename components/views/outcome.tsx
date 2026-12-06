'use client';

import { useMemo, useState } from 'react';
import { call, messageOf, seg } from '../../lib/client/api';
import { useResource } from '../../lib/client/console';
import { dateTime } from '../../lib/format';
import { Modal } from '../ui/dialogs';
import { Button, Field, Input, Loading, Notice, Pill, Select, Textarea, cx } from '../ui/primitives';

/**
 * What actually came out of the printer, for one paid job. The job's status says what the
 * system believes. This records what a person saw, once, after the job is final, and the
 * backend refuses a second answer. The printer can attach its own evidence (the CUPS state of
 * each attempt) but that never settles the outcome: only this form does.
 */

type Outcome = 'printed' | 'partial' | 'blank' | 'not_printed';
type Finding = 'never_submitted' | 'cups_completed_printed' | 'cups_completed_partial' | 'cups_completed_blank' | 'cups_failed' | 'unknown';

interface OutcomeRead {
  jobStatus: string;
  totalPages: number;
  attemptsComplete: boolean;
  missingAttemptHistory: number[];
  physicalOutcome: 'unknown' | Outcome;
  verifiedPages: number | null;
  method: string | null;
  reason: string | null;
  recordedAt: string | null;
  attemptFindings: { attempt: number; printerId: string | null; finding: Finding }[] | null;
  attempts: { attempt: number; printerId: string | null; source: string; assignedAt: string }[];
  evidence: { attempt: number; printerId: string; cupsJobId: string; cupsState: string; reportedAt: string }[];
}

const OUTCOMES: { value: Outcome; label: string; hint: string }[] = [
  { value: 'printed', label: 'Printed in full', hint: 'Every page came out and was readable.' },
  { value: 'partial', label: 'Printed in part', hint: 'Some pages came out, some did not.' },
  { value: 'blank', label: 'Came out blank', hint: 'Paper came out with nothing on it.' },
  { value: 'not_printed', label: 'Nothing printed', hint: 'No paper came out at all.' },
];

const OUTCOME_LABEL: Record<string, string> = {
  unknown: 'Not recorded yet',
  printed: 'Printed in full',
  partial: 'Printed in part',
  blank: 'Came out blank',
  not_printed: 'Nothing printed',
};

const FINDINGS: { value: Finding; label: string }[] = [
  { value: 'unknown', label: 'Cannot tell' },
  { value: 'never_submitted', label: 'Never reached the printer' },
  { value: 'cups_completed_printed', label: 'Printer finished, and it printed' },
  { value: 'cups_completed_partial', label: 'Printer finished, partly printed' },
  { value: 'cups_completed_blank', label: 'Printer finished, but blank' },
  { value: 'cups_failed', label: 'Printer reported a failure' },
];

const FINAL = ['completed', 'failed', 'cancelled'];

function outcomeTone(o: string) {
  if (o === 'printed') return 'ok' as const;
  if (o === 'unknown') return 'muted' as const;
  return 'bad' as const;
}

export function PhysicalOutcomeDialog({ jobId, onClose, onDone }: { jobId: string; onClose: () => void; onDone: () => void }) {
  const read = useResource<OutcomeRead>(`print-jobs/${seg(jobId)}/physical-outcome`);
  const data = read.data;

  return (
    <Modal open onClose={onClose} title={`Did job ${jobId.slice(0, 8)} print?`} wide focusField={false}>
      {read.error &&
        (/not found/i.test(read.error) ? (
          <Notice tone="info">
            This job never entered the print queue, so no printer was ever given it and there is nothing to check. If the customer paid, the way to settle it
            is a refund.
          </Notice>
        ) : (
          <Notice tone="bad">{read.error}</Notice>
        ))}
      {read.loading && !data && <Loading label="Reading the attempts" />}
      {data && <OutcomeBody key={jobId} jobId={jobId} data={data} onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

function OutcomeBody({ jobId, data, onClose, onDone }: { jobId: string; data: OutcomeRead; onClose: () => void; onDone: () => void }) {
  const recorded = data.physicalOutcome !== 'unknown';
  const final = FINAL.includes(data.jobStatus);

  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [pages, setPages] = useState('');
  const [method, setMethod] = useState('Physical inspection');
  const [reason, setReason] = useState('');
  const [findings, setFindings] = useState<Record<number, Finding>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const evidenceByAttempt = useMemo(() => {
    const map = new Map<number, OutcomeRead['evidence']>();
    for (const e of data.evidence) map.set(e.attempt, [...(map.get(e.attempt) ?? []), e]);
    return map;
  }, [data.evidence]);

  const pagesNumber = pages.trim() === '' ? null : Number(pages);
  const pagesValid = pagesNumber !== null && Number.isInteger(pagesNumber) && pagesNumber >= 0 && pagesNumber <= 10000;
  const everyAttemptAnswered = data.attempts.every((a) => Boolean(findings[a.attempt]));
  const ready = !recorded && final && outcome !== null && pagesValid && method.trim().length >= 3 && reason.trim().length >= 10 && everyAttemptAnswered;

  async function submit() {
    if (!ready || outcome === null) return;
    setBusy(true);
    setError(null);
    try {
      await call('POST', `print-jobs/${seg(jobId)}/physical-outcome`, {
        outcome,
        verifiedPages: pagesNumber,
        method: method.trim(),
        reason: reason.trim(),
        attemptFindings: data.attempts.map((a) => ({ attempt: a.attempt, printerId: a.printerId, finding: findings[a.attempt] ?? 'unknown' })),
      });
      onDone();
      onClose();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-mute">
        <span>Job status</span>
        <Pill tone={data.jobStatus === 'completed' ? 'ok' : data.jobStatus === 'failed' ? 'bad' : 'muted'} dot>
          {data.jobStatus}
        </Pill>
        <span>·</span>
        <span>{data.totalPages} pages charged</span>
        <span>·</span>
        <span>Physical outcome</span>
        <Pill tone={outcomeTone(data.physicalOutcome)}>{OUTCOME_LABEL[data.physicalOutcome]}</Pill>
      </div>

      {!data.attemptsComplete && (
        <Notice tone="warn">
          The record is missing attempt {data.missingAttemptHistory.join(', ')}. Check the printer log before you decide, and say so in the reason.
        </Notice>
      )}

      <section aria-labelledby="attempts-h">
        <h3 id="attempts-h" className="mb-2 text-[14px] font-semibold text-ink">
          Attempts
        </h3>
        {data.attempts.length === 0 ? (
          <p className="rounded-[6px] border border-dashed border-line-strong px-4 py-5 text-center text-[13.5px] text-mute">
            No printer ever took this job, so there are no attempts to account for.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.attempts.map((a) => {
              const ev = evidenceByAttempt.get(a.attempt) ?? [];
              const saved = data.attemptFindings?.find((f) => f.attempt === a.attempt)?.finding;
              return (
                <li key={a.attempt} className="rounded-[6px] border border-line p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[14px] font-semibold text-ink">
                      Attempt {a.attempt}
                      <span className="ml-2 font-mono text-[12px] font-normal text-mute">{a.printerId ? a.printerId.slice(0, 8) : 'no printer'}</span>
                    </p>
                    <p className="text-[12.5px] text-mute">
                      {a.source} · {dateTime(a.assignedAt)}
                    </p>
                  </div>
                  <p className="mt-1.5 text-[13px] text-mute">
                    {ev.length === 0
                      ? 'The printer sent no evidence for this attempt.'
                      : ev.map((e) => `Printer reported “${e.cupsState}” (job ${e.cupsJobId}) at ${dateTime(e.reportedAt)}`).join('. ')}
                  </p>
                  {ev.length > 0 && <p className="mt-1 text-[12px] text-mute">Printer evidence is a clue, not proof. It never decides the outcome.</p>}
                  {recorded ? (
                    <p className="mt-2 text-[13px] text-ink">
                      Recorded: <span className="font-medium">{FINDINGS.find((f) => f.value === saved)?.label ?? '—'}</span>
                    </p>
                  ) : (
                    <div className="mt-3">
                      <Field label="What happened on this attempt?">
                        <Select value={findings[a.attempt] ?? ''} onChange={(e) => setFindings((f) => ({ ...f, [a.attempt]: e.target.value as Finding }))}>
                          <option value="" disabled>
                            Choose…
                          </option>
                          {FINDINGS.map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {recorded ? (
        <Notice tone="ok">
          Recorded {data.recordedAt ? dateTime(data.recordedAt) : ''}: <strong>{OUTCOME_LABEL[data.physicalOutcome]}</strong>, {data.verifiedPages ?? 0} pages
          verified by {data.method ?? 'inspection'}. “{data.reason}” An outcome is recorded once and cannot be changed.
        </Notice>
      ) : !final ? (
        <Notice tone="warn">This job is still {data.jobStatus}. An outcome can be recorded once it has finished, failed or been cancelled.</Notice>
      ) : (
        <section aria-labelledby="record-h" className="space-y-4">
          <h3 id="record-h" className="text-[14px] font-semibold text-ink">
            What you saw
          </h3>
          <div role="radiogroup" aria-label="Outcome" className="grid gap-2 sm:grid-cols-2">
            {OUTCOMES.map((o) => (
              <label
                key={o.value}
                className={cx(
                  'flex cursor-pointer gap-3 rounded-[6px] border p-3.5 transition',
                  outcome === o.value ? 'border-brand-text bg-brand-soft' : 'border-line hover:border-line-strong'
                )}
              >
                <input type="radio" name="outcome" value={o.value} checked={outcome === o.value} onChange={() => setOutcome(o.value)} className="mt-1 h-4 w-4 accent-brand" />
                <span>
                  <span className="block text-[14px] font-semibold text-ink">{o.label}</span>
                  <span className="block text-[12.5px] text-mute">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Pages you counted" hint={`Count the pages that came out, in total across all copies. Use 0 if none did. ${data.totalPages} were charged.`} error={pages !== '' && !pagesValid ? 'Enter a whole number from 0 to 10,000.' : null}>
              <Input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/[^0-9]/g, ''))} />
            </Field>
            <Field label="How you checked" hint="For example: physical inspection, shop owner call.">
              <Input value={method} onChange={(e) => setMethod(e.target.value)} maxLength={100} />
            </Field>
          </div>
          <Field label="What did you check?" hint="At least 10 characters. This goes in the audit trail with your name." error={reason.length > 0 && reason.trim().length < 10 ? 'Say what was checked, in at least 10 characters.' : null}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
          </Field>

          {error && <Notice tone="bad">{error}</Notice>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:justify-end">
            <Button onClick={onClose} disabled={busy} className="w-full md:w-auto">
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void submit()} disabled={!ready || busy} className="w-full md:w-auto">
              {busy ? 'Recording…' : 'Record, cannot be changed'}
            </Button>
          </div>
          {!everyAttemptAnswered && data.attempts.length > 0 && <p className="text-[12.5px] text-mute">Answer every attempt above to record.</p>}
        </section>
      )}

      {recorded && (
        <div className="flex justify-end">
          <Button onClick={onClose}>Close</Button>
        </div>
      )}
    </div>
  );
}
