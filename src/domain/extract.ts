import type { ConfigPack, Finding, WorkOrder } from './schema'

const patterns: Array<[string, RegExp]> = [
  ['assetId', /\b(?:(?:asset|unit|machine)[\s#:-]*)?((?:ahu|chiller|pump)[\s#:-]*[A-Z0-9][A-Z0-9-]{1,15}|[A-Z0-9][A-Z0-9-]{1,15})\b/i],
  ['reading', /\b\d+(?:\.\d+)?\s?(?:psi|bar|°?f|°?c|v|a|hz|rpm|%|amps?|volts?|cfm|l\/s|gpm|mm|cm|kpa|kw)\b/i],
  ['partNumber', /\b(?:part|p\/n)[\s#:-]*([A-Z0-9][A-Z0-9-]{2,20})\b/i],
]

export function extractFindings(text: string, pack: ConfigPack): Finding[] {
  const findings: Finding[] = []
  for (const [field, pattern] of patterns) {
    const match = pattern.exec(text)
    if (!match) continue
    const value = match[1] && field !== 'reading' ? match[1] : match[0]
    const offset = match.index + (match[1] && field !== 'reading' ? match[0].indexOf(match[1]) : 0)
    findings.push({ field, value, confidence: 1, start: offset, end: offset + value.length })
  }
  const fault = pack.faultTypes.find((item) => text.toLowerCase().includes(item.toLowerCase()))
  if (fault) {
    const start = text.toLowerCase().indexOf(fault.toLowerCase())
    findings.push({ field: 'faultType', value: fault, confidence: 1, start, end: start + fault.length })
  }
  return findings.sort((a, b) => a.start - b.start)
}

export function inferSeverity(text: string, pack: ConfigPack): WorkOrder['severity'] {
  const normalized = text.toLowerCase()
  const ordered = [...pack.severityRules].sort((a, b) => b.phrase.length - a.phrase.length)
  return ordered.find((rule) => normalized.includes(rule.phrase.toLowerCase()))?.severity ?? 'normal'
}

export function suggestWorkOrder(text: string, pack: ConfigPack) {
  const clean = text.trim()
  const findings = extractFindings(clean, pack)
  const firstSentence = clean.split(/[.!?\n]/, 1)[0]?.trim() ?? clean
  const title = firstSentence.length > 72 ? firstSentence.slice(0, 69) + '…' : firstSentence
  return {
    title: title || 'Field finding',
    description: clean,
    assetId: findings.find((item) => item.field === 'assetId')?.value,
    faultType: findings.find((item) => item.field === 'faultType')?.value,
    severity: inferSeverity(clean, pack),
    findings,
  }
}

