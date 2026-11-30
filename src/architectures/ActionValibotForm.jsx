import React, { useState, useMemo, useActionState } from 'react';
import * as v from 'valibot';
import { STEP_NAMES } from '../formSpec.js';

export default function ActionValibotForm({ fields, onRecordValidation }) {
  const [step, setStep] = useState(0);

  const schema = useMemo(() => {
    const shape = {};
    for (const f of fields) {
      if (f.kind === 'email') shape[f.name] = v.pipe(v.string(), v.email('Invalid email'));
      else if (f.kind === 'code') shape[f.name] = v.pipe(v.string(), v.minLength(4), v.regex(/^REG-/, 'Must start with REG-'));
      else if (f.kind === 'amount') shape[f.name] = v.pipe(v.string(), v.regex(/^\d+$/, 'Numeric only'));
      else shape[f.name] = v.pipe(v.string(), v.minLength(3));
    }
    return v.object(shape);
  }, [fields]);

  const [state, formAction, isPending] = useActionState(
    async (_prevState, formData) => {
      const payload = Object.fromEntries(formData.entries());
      const t0 = performance.now();
      const res = v.safeParse(schema, payload);
      onRecordValidation(performance.now() - t0);
      if (!res.success) {
        const errs = {};
        for (const issue of res.issues) {
          const key = issue.path?.[0]?.key;
          if (key) errs[key] = issue.message;
        }
        return { status: 'Validation Failed', errors: errs };
      }
      return { status: 'Submitted Valid Payload', errors: {} };
    },
    { status: 'Idle', errors: {} }
  );

  return (
    <form action={formAction}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {STEP_NAMES.map((sName, idx) => (
          <button
            type="button"
            key={idx}
            data-testid={`step-${idx}`}
            onClick={() => setStep(idx)}
            style={{
              padding: '6px 10px',
              borderRadius: 4,
              border: '1px solid #475569',
              background: step === idx ? '#2563eb' : '#1e293b',
              color: '#fff',
              cursor: 'pointer'
            }}
          >
            {sName}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, maxHeight: 420, overflowY: 'auto', padding: 10, border: '1px solid #334155', borderRadius: 6 }}>
        {fields.map((f) => (
          <div key={f.id} style={{ display: f.step === step ? 'block' : 'none' }}>
            <label style={{ display: 'block', fontSize: 11, color: '#94a3b8' }}>{f.label}</label>
            <input
              name={f.name}
              data-testid={f.name}
              defaultValue={f.defaultValue}
              style={{ width: '94%', padding: '6px 8px', borderRadius: 4, border: '1px solid #334155', background: '#1e293b', color: '#fff' }}
            />
            {state.errors[f.name] && <span style={{ color: '#f87171', fontSize: 11 }}>{state.errors[f.name]}</span>}
          </div>
        ))}
      </div>

      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span data-testid="form-status">{isPending ? 'Submitting...' : state.status}</span>
        <button type="submit" data-testid="submit-btn" style={{ padding: '8px 16px', background: '#10b981', border: 'none', borderRadius: 6, color: '#fff', fontWeight: 600 }}>
          Submit Enterprise Form
        </button>
      </div>
    </form>
  );
}
