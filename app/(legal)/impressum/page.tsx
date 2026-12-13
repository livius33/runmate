import type { Metadata } from 'next'
import { LegalPage, Op, Ph } from '@/components/legal/Template'

export const metadata: Metadata = { title: 'Impressum – runmate' }

// Template (Phase 4): §5 DDG (Digitale-Dienste-Gesetz), §18 Abs. 2 MStV, §36 VSBG. Every value comes from the environment or is a placeholder.
export default function ImpressumPage() {
  return (
    <LegalPage title="Impressum" updated="02.11.2026">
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
        Telefon oder Kontaktformular: <Op field="phone">zweiter schneller Kontaktweg, z. B. Telefonnummer</Op>
      </p>

      <h2>Umsatzsteuer</h2>
      <p>
        <Op field="vat">Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG bzw. Wirtschafts-Identifikationsnummer, falls vorhanden; bei
          Kleinunternehmerregelung (§ 19 UStG) diesen Hinweis angeben oder den Abschnitt entfernen</Op>
      </p>
      <p>
        Die Abonnements werden über unseren Vertriebspartner Paddle.com Market Limited verkauft, der als Händler (Merchant of
        Record) auftritt und die Rechnungen ausstellt.
      </p>

      <h2>Registereintrag</h2>
      <p><Op field="register">Registergericht und Registernummer, falls eingetragen – sonst Abschnitt entfernen</Op></p>

      <h2>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
      <p><Ph>Name und Anschrift – nur nötig bei journalistisch-redaktionellen Inhalten (z. B. Blog), sonst entfernen</Ph></p>

      <h2>Verbraucherstreitbeilegung</h2>
      <p>
        Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle
        teilzunehmen. <Ph>Entscheidung bestätigen (§ 36 VSBG)</Ph>
      </p>

      <h2>Open Source</h2>
      <p>
        Der Quellcode von runmate steht unter der GNU Affero General Public License v3.0 (AGPL-3.0). Er ist öffentlich:{' '}
        <Op field="source">Link zum öffentlichen Repository</Op>
      </p>
    </LegalPage>
  )
}
