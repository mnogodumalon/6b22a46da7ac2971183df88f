import { useMemo } from 'react';
import { format, differenceInCalendarDays, parseISO } from 'date-fns';
import { IconAlertTriangle, IconPlus, IconClockHour4, IconReceipt } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor } from '@/config/plan';
import type { EnrichedRechnungen } from '@/types/enriched';
import { LOOKUP_OPTIONS } from '@/types/app';
import { formatDate, formatCurrency, lookupKey } from '@/lib/formatters';
import { useClock, gruss, namen } from '@/lib/polish';
import { tx, appLabel } from '@/i18n';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { HeroBanner } from '@/components/HeroBanner';
import { Button } from '@/components/ui/button';
import { KanbanWidget, type KanbanCard, type KanbanColumn, type KanbanTone } from '@/components/widgets/KanbanWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const crud = useEntityCrud(data);
  const enrichedRechnungen = crud.enriched.rechnungen;
  const clock = useClock();
  const today = format(clock, 'yyyy-MM-dd');

  const columns = useMemo<KanbanColumn[]>(
    () => (LOOKUP_OPTIONS['rechnungen']?.['status'] ?? []).map(o => ({ key: o.key, label: o.label })),
    [],
  );

  // Effective status: an open invoice past its due date counts as overdue.
  const effStatus = (r: EnrichedRechnungen): string => {
    const s = lookupKey(r.fields.status) ?? 'offen';
    const due = r.fields.faelligkeitsdatum?.slice(0, 10);
    if (s === 'offen' && due && due < today) return 'ueberfaellig';
    return s;
  };

  const { overdue, open, dueSoon, openSum, paidMonth } = useMemo(() => {
    const overdue: EnrichedRechnungen[] = [];
    const open: EnrichedRechnungen[] = [];
    let paidMonth = 0;
    const month = today.slice(0, 7);
    for (const r of enrichedRechnungen) {
      const s = effStatus(r);
      if (s === 'ueberfaellig') overdue.push(r);
      else if (s === 'offen') open.push(r);
      else if (s === 'bezahlt' && (r.fields.faelligkeitsdatum ?? r.fields.rechnungsdatum ?? '').startsWith(month)) {
        paidMonth += r.fields.betrag ?? 0;
      }
    }
    const byDue = (a: EnrichedRechnungen, b: EnrichedRechnungen) =>
      (a.fields.faelligkeitsdatum ?? '').localeCompare(b.fields.faelligkeitsdatum ?? '');
    overdue.sort(byDue);
    open.sort(byDue);
    const dueSoon = open.filter(r => {
      const d = r.fields.faelligkeitsdatum;
      return d && differenceInCalendarDays(parseISO(d), clock) <= 14;
    });
    const sum = (xs: EnrichedRechnungen[]) => xs.reduce((a, r) => a + (r.fields.betrag ?? 0), 0);
    return { overdue, open, dueSoon, openSum: sum(overdue) + sum(open), paidMonth };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrichedRechnungen, today, clock]);

  const overdueSum = overdue.reduce((a, r) => a + (r.fields.betrag ?? 0), 0);

  // Marking as paid is owned by the flow (records who/when) — we only open it.
  const payAction = (r: EnrichedRechnungen) => {
    const go = flowActionFor('rechnungen', 'status', r.record_id, 'bezahlt');
    return go ? { label: tx('✓ Bezahlt buchen'), onClick: go } : undefined;
  };

  const toneFor = (s: string): KanbanTone =>
    s === 'ueberfaellig' ? 'destructive' : s === 'offen' ? 'warning' : s === 'bezahlt' ? 'success' : 'default';

  const cards = useMemo<KanbanCard[]>(
    () => enrichedRechnungen.map(r => {
      const s = effStatus(r);
      return {
        id: `rechnung:${r.record_id}`,
        column: s,
        title: `${r.fields.rechnungsnummer ?? '—'} · ${r.kundeName || tx('Ohne Kunde')}`,
        subtitle: `${formatCurrency(r.fields.betrag)} · ${tx('fällig')} ${formatDate(r.fields.faelligkeitsdatum)}`,
        tone: toneFor(s),
      };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enrichedRechnungen, today],
  );

  const openRecord = (id: string) => {
    const rec = data.rechnungen.find(r => r.record_id === id);
    if (rec) crud.rechnungen.openDetail(rec);
  };

  const chartRows = useMemo<ChartRow<EnrichedRechnungen>[]>(
    () => [...overdue, ...open].map(r => ({ id: `rechnung:${r.record_id}`, data: r })),
    [overdue, open],
  );

  const dueLine = (r: EnrichedRechnungen) => {
    const d = r.fields.faelligkeitsdatum;
    const days = d ? differenceInCalendarDays(parseISO(d), clock) : null;
    const cls = days != null && days < 0 ? 'font-medium text-destructive'
      : days != null && days <= 3 ? 'font-medium text-amber-600' : 'text-muted-foreground';
    const word = days == null ? '' : days < 0 ? tx`${-days} Tage überfällig` : days === 0 ? tx('heute fällig') : tx`in ${days} Tagen fällig`;
    return (
      <>
        <span className={cls}>{word}</span>
        <span className="text-muted-foreground"> · {formatDate(d)} · {formatCurrency(r.fields.betrag)}</span>
      </>
    );
  };

  const first = overdue[0];
  const heroAction = first
    ? (payAction(first) ?? { label: tx('Rechnung öffnen'), onClick: () => openRecord(first.record_id) })
    : null;

  let context: string;
  if (overdue.length > 0) {
    const who = namen(overdue.map(r => r.kundeName || (r.fields.rechnungsnummer ?? '')));
    context = overdue.length === 1 ? tx`${who} hat eine überfällige Rechnung.` : tx`${who} haben überfällige Rechnungen.`;
  } else if (dueSoon.length > 0) {
    context = tx`Als Nächstes fällig: ${dueSoon[0].fields.rechnungsnummer ?? ''} von ${dueSoon[0].kundeName || '—'} am ${formatDate(dueSoon[0].fields.faelligkeitsdatum)}.`;
  } else if (enrichedRechnungen.length === 0) {
    context = tx('Erfasse deine erste Rechnung, dann siehst du hier alles auf einen Blick.');
  } else {
    context = tx('Alle Rechnungen sind im Griff — nichts Offenes.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{context}</p>
        </div>
        {crud.rechnungen.canWrite && (
          <Button onClick={() => crud.rechnungen.openCreate({ status: 'offen', rechnungsdatum: today })}>
            <IconPlus size={16} className="shrink-0" />
            <span>{tx('Neue Rechnung')}</span>
          </Button>
        )}
      </div>

      <DashboardGrid
        variant="wide"
        hero={first && heroAction ? (
          <HeroBanner icon={<IconAlertTriangle size={18} />} action={heroAction}>
            {overdue.length === 1
              ? tx`${first.kundeName || first.fields.rechnungsnummer || ''}: ${formatCurrency(first.fields.betrag)} seit ${formatDate(first.fields.faelligkeitsdatum)} überfällig.`
              : tx`${overdue.length} Rechnungen über ${formatCurrency(overdueSum)} überfällig — älteste: ${first.kundeName || first.fields.rechnungsnummer || ''} seit ${formatDate(first.fields.faelligkeitsdatum)}.`}
          </HeroBanner>
        ) : undefined}
        kpis={enrichedRechnungen.length > 0 ? (
          <StatStrip>
            <StatStripItem title={tx('Offener Betrag')} value={formatCurrency(openSum)} icon={<IconReceipt size={16} className="text-muted-foreground" />} />
            <StatStripItem title={tx('Offene Rechnungen')} value={open.length} icon={<IconClockHour4 size={16} className="text-muted-foreground" />} />
            <StatStripItem title={tx('Bald fällig (14 Tage)')} value={dueSoon.length} tone={dueSoon.length > 0 ? 'warning' : 'default'} />
            <StatStripItem title={tx('Diesen Monat bezahlt')} value={formatCurrency(paidMonth)} tone={paidMonth > 0 ? 'success' : 'default'} />
          </StatStrip>
        ) : undefined}
        primary={
          <KanbanWidget
            cards={cards}
            columns={columns}
            defaultCollapsed={['storniert']}
            onCardClick={card => openRecord(card.id.split(':')[1] ?? '')}
            onAddCard={crud.rechnungen.canWrite ? col => crud.rechnungen.openCreate({ status: col === 'ueberfaellig' ? 'offen' : col }) : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Als Nächstes fällig')}
              icon={<IconClockHour4 size={14} />}
              items={dueSoon.map(r => ({
                id: r.record_id,
                title: `${r.fields.rechnungsnummer ?? '—'} · ${r.kundeName || tx('Ohne Kunde')}`,
                secondLine: dueLine(r),
                action: payAction(r),
              }))}
              onItemClick={openRecord}
              empty={{ text: tx('Nichts in den nächsten 14 Tagen fällig.') }}
            />
            <ChartWidget<EnrichedRechnungen>
              title={tx('Offener Betrag nach Kategorie')}
              rows={chartRows}
              dimension={{ kind: 'category', accessor: r => r.data.kategorieName || null, label: appLabel('kategorien') }}
              measure={{ aggregate: 'sum', label: tx('Offen'), value: r => r.data.fields.betrag ?? null, format: 'currency' }}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
