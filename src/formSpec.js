// Deterministic 5-step enterprise onboarding schema specification (50, 125, or 250 fields)
export const STEP_NAMES = [
  '1. Corporate Identity',
  '2. Regulatory & Tax',
  '3. Banking & Treasury',
  '4. Security & Compliance',
  '5. SLA & Final Review'
];

export function generateFields(totalFields) {
  const fields = [];
  for (let i = 0; i < totalFields; i++) {
    const step = i % 5;
    const kind = i % 4 === 0 ? 'email' : i % 4 === 1 ? 'code' : i % 4 === 2 ? 'amount' : 'text';
    fields.push({
      id: `field_${i}`,
      name: `field_${i}`,
      step,
      kind,
      label: `Enterprise Attribute #${i + 1} (${kind.toUpperCase()})`,
      defaultValue:
        kind === 'email'
          ? `ops${i}@enterprise.org`
          : kind === 'code'
          ? `REG-${String(1000 + i)}`
          : kind === 'amount'
          ? String(1000 + (i * 15))
          : `Validated Enterprise Value ${i + 1}`
    });
  }
  return fields;
}
