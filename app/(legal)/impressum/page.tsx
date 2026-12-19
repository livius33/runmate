import type { Metadata } from 'next'
import { LegalPage, Op } from '@/components/legal/Template'
import { billingEnabled } from '@/lib/billing/config'
import { operator } from '@/lib/legal/operator'

export const metadata: Metadata = { title: 'Impressum – runmate' }

// Template (Phase 4): §5 DDG (Digitale-Dienste-Gesetz), §36 VSBG. Every value comes from the environment or is a
// placeholder. A VAT id and a register entry are only owed when they exist, so those sections appear once they are set;
// the Paddle note comes with billing. §18 Abs. 2 MStV is left out: the site has no journalistic content (a blog would
// need it).
export default function ImpressumPage() {
  return (
    <LegalPage title="Impressum" updated="19.12.2026">
      <h2>Angaben gemäß § 5 DDG</h2>
      <p>
        <Op field="name">Vor- und Nachname bzw. Firma (mit Rechtsform)</Op><br />
        <Op field="street">Straße und Hausnummer (ladungsfähige Anschrift, kein Postfach)</Op><br />
        <Op field="city">PLZ und Ort</Op><br />
        Deutschland
      </p>

      <h2>Kontakt</h2>
      <p>
        E-Mail: <Op field="email">E-Mail-Adresse für Anfragen</Op><br />
        Telefon: <Op field="phone">zweiter schneller Kontaktweg, z. B. Telefonnummer</Op>
      </p>

      {operator('vat') && <>
        <h2>Umsatzsteuer</h2>
        <p>{operator('vat')}</p>
      </>}

      {operator('register') && <>
        <h2>Registereintrag</h2>
        <p>{operator('register')}</p>
      </>}

      {billingEnabled() && <>
        <h2>Verkauf der Abos</h2>
        <p>
          Die Abonnements werden über unseren Vertriebspartner Paddle.com Market Limited verkauft, der als Händler (Merchant of
          Record) auftritt und die Rechnungen ausstellt.
        </p>
      </>}

      <h2>Verbraucherstreitbeilegung</h2>
      <p>
        Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle
        teilzunehmen.
      </p>

      <h2>Open Source</h2>
      <p>
        Der Quellcode von runmate steht unter der GNU Affero General Public License v3.0 (AGPL-3.0). Er ist öffentlich:{' '}
        <Op field="source">Link zum öffentlichen Repository</Op>
      </p>
    </LegalPage>
  )
}
