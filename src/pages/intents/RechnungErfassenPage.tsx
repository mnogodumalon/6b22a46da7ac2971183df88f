/**
 * Rechnung erfassen — 5-Schritt-Wizard.
 * Steps: 1) Kunden wählen → 2) Kategorie wählen → 3) Datum, Fälligkeit & Betrag → 4) Bemerkung → 5) Prüfen & speichern.
 * Reads: kunden, kategorien. Writes: rechnungen (Status „offen“ setzt der Ablauf, die Rechnungsnummer vergibt das System).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText } from '@/lib/journey';
import { useRechnungErfassenFlow } from '@/lib/journey/flows/RechnungErfassen';
import { tx } from '@/i18n';

export default function RechnungErfassenPage() {
  const [step, setStep] = useState(1);
  const flow = useRechnungErfassenFlow({
    steps: { kunde: 1, kategorie: 2, rechnungsdatum: 3, faelligkeitsdatum: 3, betrag: 3, bemerkung: 4 },
    items: {
      kunde: k => ({
        id: k.id,
        title: `${fieldText(k, 'kunde_firstname')} ${fieldText(k, 'kunde_lastname')}`.trim(),
        subtitle: fieldText(k, 'firma'),
      }),
      kategorie: c => ({ id: c.id, title: fieldText(c, 'bezeichnung'), subtitle: fieldText(c, 'beschreibung') }),
    },
  });
  const form = flow.forms.rechnungen;

  return (
    <IntentWizardShell
      title={tx('Rechnung erfassen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Lege eine neue Rechnung für einen Kunden an.'),
        needs: [tx('Kunde'), tx('Rechnungsdatum und Betrag')],
      }}
    >
      <WizardStep label={tx('Kunde')} description={tx('Für welchen Kunden ist die Rechnung?')}>
        <EntitySelectStep
          {...flow.picks.kunde.select}
          {...flow.pick('kunde')}
          searchPlaceholder={tx('Name oder Firma …')}
          avatar="initials"
        />
      </WizardStep>
      <WizardStep label={tx('Kategorie')} description={tx('Ordne die Rechnung einer Kategorie zu.')}>
        <EntitySelectStep
          {...flow.picks.kategorie.select}
          {...flow.pick('kategorie')}
          searchPlaceholder={tx('Kategorie suchen …')}
          avatar="none"
        />
        <StepNav
          onBack={() => setStep(1)}
          onNext={() => flow.validateStep(2)}
          nextStepLabel={tx('Datum und Betrag')}
        />
      </WizardStep>
      <WizardStep
        label={tx('Datum & Betrag')}
        description={tx('Wann wurde die Rechnung ausgestellt, bis wann ist sie fällig und wie hoch ist der Betrag?')}
        needs={['kunde']}
      >
        <div className="space-y-4">
          <Bound form={form} name="rechnungsdatum" />
          <Bound form={form} name="faelligkeitsdatum" />
          <Bound form={form} name="betrag" hint={tx('In Euro, z. B. 1250,50')} />
        </div>
        <StepNav
          onBack={() => setStep(2)}
          onNext={() => flow.validateStep(3)}
          nextStepLabel={tx('Bemerkung')}
        />
      </WizardStep>
      <WizardStep label={tx('Bemerkung')} description={tx('Eine Notiz zur Rechnung, wenn du möchtest.')}>
        <Bound form={form} name="bemerkung" rows={4} />
        <StepNav
          onBack={() => setStep(3)}
          onNext={() => flow.validateStep(4)}
          nextStepLabel={tx('Prüfen')}
        />
      </WizardStep>
      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'status', label: tx('Status'), value: tx('Offen') }]}
            whatHappensNext={tx('Die Rechnungsnummer vergibt das System, der Status startet auf „Offen“.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Rechnung als bezahlt buchen'), href: '#/intents/rechnung-bezahlt-buchen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
