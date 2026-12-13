// Who runs this installation, for the legal pages. The values are personal data and this repository is public, so they
// come from the environment (LEGAL_*), never from the code. Whatever is missing stays a visible placeholder on the
// page (components/legal/Template.tsx Op). Read when the pages are built: redeploy after a change.
export const OPERATOR_FIELDS = {
  name: 'LEGAL_NAME',                 // full name, or the company with its legal form
  street: 'LEGAL_STREET',             // an address for service, no PO box
  city: 'LEGAL_CITY',                 // postcode and town
  email: 'LEGAL_EMAIL',
  phone: 'LEGAL_PHONE',               // or another quick way to reach the operator
  privacyEmail: 'LEGAL_PRIVACY_EMAIL',   // falls back to LEGAL_EMAIL
  vat: 'LEGAL_VAT',                   // VAT id, or the sentence on § 19 UStG
  register: 'LEGAL_REGISTER',         // court and number
  authority: 'LEGAL_AUTHORITY',       // data protection authority with its address
  source: 'LEGAL_SOURCE_URL',         // where the source code is published (AGPL-3.0 § 13)
} as const
export type OperatorField = keyof typeof OPERATOR_FIELDS

export function operator(field: OperatorField): string | null {
  const read = (f: OperatorField) => process.env[OPERATOR_FIELDS[f]]?.trim() || null
  return read(field) ?? (field === 'privacyEmail' ? read('email') : null)
}

// 'Name, Straße, PLZ Ort' once all three are known.
export function operatorAddress(): string | null {
  const parts = [operator('street'), operator('city')]
  return parts.every(Boolean) ? parts.join(', ') : null
}

// The operator confirms that the texts were checked by a lawyer: only then does the note above each page go.
export const legalReviewed = () => ['1', 'true', 'yes'].includes((process.env.LEGAL_REVIEWED ?? '').trim().toLowerCase())

export const SITE_DOMAIN = 'runmate.dev'
export const siteDomain = () => process.env.APP_HOST?.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '') || SITE_DOMAIN
