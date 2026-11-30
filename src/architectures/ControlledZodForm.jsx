import React, { useState, useMemo } from 'react';
import { z } from 'zod';
import { STEP_NAMES } from '../formSpec.js';

export default function ControlledZodForm({ fields, onRecordValidation }) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState(() => {
    const init = {};
    for (const f of fields) init[f.name] = f.defaultValue;
    return init;
  });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('Idle');

  const schema = useMemo(() => {
    const shape = {};
    for (const f of fields) {
      if (f.kind === 'email') shape[f.name] = z.string().email('Invalid email');
      else if (f.kind === 'code') shape[f.name] = z.string().min(4, 'Code too short').regex(/^REG-/, 'Must start with REG-');
      else if (f.kind === 'amount') shape[f.name] = z.string().regex(/^\d+$/, 'Numeric only');
      else shape[f.name] = z.string().min(3, 'Minimum 3 chars');
    }
    return z.object(shape);
  }, [fields]);

  const handleChange = (name, val) => {
    const next = { ...values, [name]: val };
    setValues(next);
    const t0 = performance.now();
    const res = schema.safeParse(next);
    const dt = performance.now() - t0;
    onRecordValidation(dt);
    if (!res.success) {
      const nextErr = {};
      for (const issue of res.error.issues) nextErr[issue.path[0]] = issue.message;
      setErrors(nextErr);
    } else {
      setErrors({});
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const t0 = performance.now();
    const res = schema.safeParse(values);
    const dt = performance.now() - t0;
    onRecordValidation(dt);
    setStatus(res.success ? 'Submitted Valid Payload' : 'Validation Failed');
  };

  const stepFields = fields.filter((f) => f.step === step);

  return (
    <form onSubmit={handleSubmit}>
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
        {stepFields.map((f) => (
          <div key={f.id}>
            <label style={{ display: 'block', fontSize: 11, color: '#94a3b8' }}>{f.label}</label>
            <input
              data-testid={f.name}
              value={values[f.name] || ''}
              onChange={(e) => handleChange(f.name, e.target.value)}
              style={{ width: '94%', padding: '6px 8px', borderRadius: 4, border: '1px solid #334155', background: '#1e293b', color: '#fff' }}
            />
            {errors[f.name] && <span style={{ color: '#f87171', fontSize: 11 }}>{errors[f.name]}</span>}
          </div>
        ))}
      </div>

      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span data-testid="form-status">{status}</span>
        <button type="submit" data-testid="submit-btn" style={{ padding: '8px 16px', background: '#10b981', border: 'none', borderRadius: 6, color: '#fff', fontWeight: 600 }}>
          Submit Enterprise Form
        </button>
      </div>
    </form>
  );
}
