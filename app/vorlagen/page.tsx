'use client'

import { VStack } from '@astryxdesign/core/VStack'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Table, pixel } from '@astryxdesign/core/Table'
import { Button } from '@astryxdesign/core/Button'

// Overview of the scaffolded Astryx templates (18-01, temporary), each with what it would become in runmate.
const T: [id: string, name: string, runmate: string][] = [
  ['dashboard-scorecard', 'Executive Summary', 'Plan: Kennzahlen der Woche, Zielerreichung als Balken, rechts „Was sich geändert hat und warum“'],
  ['dashboard-progress', 'Project Status', 'Plan/Saison: Block als Zeitstrahl bis zum Rennen, Umfang als Burndown, Risiken rechts'],
  ['dashboard-alert-rail', 'Service Monitoring', 'Plan: Form, Belastung, Ruhepuls als Kacheln mit Verlauf, rechts Hinweise der Plan-Engine'],
  ['dashboard-comparison', 'Data Dashboard', 'Analyse: viele Kennzahlen mit Verlauf und Veränderung zur Vorwoche/zum Vormonat'],
  ['dashboard-composition', 'Portfolio', 'Analyse: Fitness-Verlauf groß, rechts die wichtigsten Läufe'],
  ['dashboard', 'Analytics', 'Analyse: Hauptdiagramm, Kennzahlen, Aufschlüsselungen'],
  ['detail-page', 'Order Detail', 'Einzelner Lauf: Abschnitte links, Notizen und Daten rechts'],
  ['table-filter', 'Filterable Table', 'Läufe: Liste mit Filtern, Gruppen und gespeicherten Ansichten'],
]

export default function Templates() {
  return (
    <VStack gap={6} padding={8} maxWidth={1100}>
      <VStack gap={1}><Heading level={1}>Astryx-Vorlagen</Heading>
        <Text color="secondary">Unverändert aus Astryx, mit englischen Beispieldaten. „Ansehen“ öffnet die Vorlage.</Text></VStack>
      <Table data={T.map(([id, name, use]) => ({ id, name, use }))} idKey="id" columns={[
        { key: 'name', header: 'Vorlage', width: pixel(190), renderCell: (r) => <Text weight="semibold">{r.name}</Text> },
        { key: 'use', header: 'Was daraus in runmate würde', renderCell: (r) => <Text color="secondary">{r.use}</Text> },
        { key: 'open', header: '', width: pixel(120), align: 'end', renderCell: (r) => <Button label="Ansehen" href={`/vorlagen/${r.id}?theme=stone`} /> },
      ]} />
    </VStack>
  )
}
