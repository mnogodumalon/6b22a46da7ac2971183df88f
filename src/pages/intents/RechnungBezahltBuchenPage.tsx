/**
 * Rechnung als bezahlt buchen — 3-Schritt-Wizard.
 * Steps: 1) Offene/überfällige Rechnung wählen → 2) Betrag und Kunde prüfen → 3) Als bezahlt buchen.
 * Reads: rechnungen. Writes: rechnungen (status → bezahlt, via useRechnungBezahltBuchenFlow).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep, SuccessStep, StatusBadge.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { StatusBadge } from '@/components/blocks/StatusBadge';
import { fieldText, fieldNumber, fieldDate, fieldLookup } from '@/lib/journey';
import { useRechnungBezahltBuchenFlow } from '@/lib/journey/flows/RechnungBezahltBuchen';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { tx } from '@/i18n';

export default function RechnungBezahltBuchenPage() {
  const [step, setStep] = useState(1);
  const flow = useRechnungBezahltBuchenFlow({
    steps: { rechnungen: 1 },
    items: {
      rechnungen: (r, ctx) => {
        const betrag = fieldNumber(r, 'betrag');
        const faellig = fieldDate(r, 'faelligkeitsdatum');
        return {
          id: r.id,
          title: fieldText(r, 'rechnungsnummer'),
          subtitle: [ctx.ref('kunde'), betrag != null ? formatCurrency(betrag) : null, faellig ? tx`fällig ${formatDate(faellig)}` : null]
            .filter(Boolean).join(' · '),
          status: fieldLookup(r, 'status') ?? undefined,
        };
      },
    },
  });

  const rec = flow.targets.rechnungen.record;
  const betrag = rec ? fieldNumber(rec, 'betrag') : null;
  const faellig = rec ? fieldDate(rec, 'faelligkeitsdatum') : null;
  const status = rec ? fieldLookup(rec, 'status') : null;
  const kunde = rec ? flow.picks.rechnungen.refLabel(rec, 'kunde') : undefined;

  return (
    <IntentWizardShell
      title={tx('Rechnung als bezahlt buchen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine offene Rechnung auswählen und als bezahlt kennzeichnen.'),
        needs: [tx('Rechnungsnummer oder Kundenname')],
      }}
    >
      <WizardStep label={tx('Rechnung')} description={tx('Welche offene oder überfällige Rechnung wurde bezahlt?')}>
        <EntitySelectStep
          {...flow.picks.rechnungen.select}
          {...flow.pick('rechnungen')}
          avatar="none"
          searchPlaceholder={tx('Rechnungsnummer suchen …')}
          emptyText={tx('Keine offene oder überfällige Rechnung vorhanden.')}
        />
      </WizardStep>

      <WizardStep label={tx('Prüfen')} heading={tx('Betrag und Kunde prüfen')} description={tx('Stimmen Betrag und Kunde mit dem Zahlungseingang überein?')}>
        {rec ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border bg-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-lg font-semibold min-w-0 truncate">{fieldText(rec, 'rechnungsnummer')}</span>
                {status && <StatusBadge statusKey={status.key} label={status.label} />}
              </div>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{tx('Kunde')}</dt>
                  <dd className="truncate font-medium">{kunde ?? '—'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{tx('Betrag')}</dt>
                  <dd className="truncate text-lg font-semibold">{betrag != null ? formatCurrency(betrag) : '—'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{tx('Fällig am')}</dt>
                  <dd className="truncate font-medium">{faellig ? formatDate(faellig) : '—'}</dd>
                </div>
              </dl>
            </div>
            <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(1)} nextStepLabel={tx('Als bezahlt buchen')} />
          </div>
        ) : (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl einer Rechnung aus Schritt 1.')}
          </StepNav>
        )}
      </WizardStep>

      <WizardStep label={tx('Buchen')} heading={tx('Als bezahlt buchen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            confirmLabel={tx('Als bezahlt buchen')}
            whatHappensNext={tx('Der Status der Rechnung wechselt auf „Bezahlt“. Alle anderen Angaben bleiben unverändert.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          title={tx('Rechnung als bezahlt gebucht')}
          actions={{ copy: false, print: false }}
          next={[
            { label: tx('Weitere Rechnung buchen'), onClick: () => { flow.reset(); setStep(1); } },
            { label: tx('Rechnung erfassen'), href: '#/intents/rechnung-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
