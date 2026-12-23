import { ConfigPackSchema, type ConfigPack } from '../domain/schema'

const core = {
  version: '1.0.0',
  requiredFields: ['title', 'description', 'severity'],
  intents: [
    { id: 'log-finding', examples: ['log a finding', 'record what I found', 'add an inspection observation'] },
    { id: 'search-manual', examples: ['search the manual', 'look up a procedure', 'find troubleshooting steps'] },
    { id: 'create-work-order', examples: ['create a work order', 'open a service ticket', 'start a new job'] },
    { id: 'read-back', examples: ['read that back', 'say the work order', 'repeat the details'] },
    { id: 'correct-field', examples: ['change the asset number', 'correct the severity', 'edit the description'] },
    { id: 'cancel', examples: ['cancel this', 'discard that', 'stop and clear'] },
  ],
  severityRules: [
    { phrase: 'fire', severity: 'critical' }, { phrase: 'smoke', severity: 'critical' },
    { phrase: 'gas leak', severity: 'critical' }, { phrase: 'electrical burning', severity: 'critical' },
    { phrase: 'injury', severity: 'critical' }, { phrase: 'unsafe', severity: 'high' },
    { phrase: 'urgent', severity: 'high' }, { phrase: 'shutdown', severity: 'high' },
  ] as const,
}

export const shippedPacks: ConfigPack[] = [
  ConfigPackSchema.parse({ ...core, id: 'hvac', name: 'HVAC service', description: 'Air handling, refrigeration, electrical, and comfort systems.', vocabulary: ['AHU', 'chiller', 'compressor', 'condenser', 'evaporator', 'refrigerant', 'filter', 'thermostat', 'airflow'], faultTypes: ['overheating', 'low pressure', 'high pressure', 'leak', 'blocked filter', 'poor airflow', 'electrical fault'] }),
  ConfigPackSchema.parse({ ...core, id: 'manufacturing', name: 'Manufacturing line', description: 'Production equipment, conveyors, drives, and safety systems.', vocabulary: ['conveyor', 'drive', 'motor', 'PLC', 'guard', 'bearing', 'sensor', 'line'], faultTypes: ['jam', 'bearing wear', 'drive fault', 'sensor fault', 'guard fault', 'overheating', 'misalignment'] }),
  ConfigPackSchema.parse({ ...core, id: 'data-center', name: 'Data center cooling', description: 'Cooling, power, and environmental systems for data centers.', vocabulary: ['CRAC', 'CRAH', 'chiller', 'rack', 'PDU', 'hot aisle', 'cold aisle', 'UPS'], faultTypes: ['hot spot', 'cooling loss', 'leak', 'airflow fault', 'power fault', 'temperature alarm'] }),
]

export function validatePack(input: unknown): ConfigPack {
  return ConfigPackSchema.parse(input)
}
