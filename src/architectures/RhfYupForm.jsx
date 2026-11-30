import React, { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { STEP_NAMES } from '../formSpec.js';

export default function RhfYupForm({ fields, onRecordValidation }) {
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState('Idle');

  const { defaultValues, schema } = useMemo(() => {
    const defs = {};
    const shape = {};
    for (const f of fields) {
      defs[f.name] = f.defaultValue;
      if (f.kind === 'email') shape[f.name] = yup.string().email('Invalid email').required();
      else if (f.kind === 'code') shape[f.name] = yup.string().min(4).matches(/^REG-/, 'Must start with REG-').required();
      else if (f.kind === 'amount') shape[f.name] = yup.string().matches(/^\d+$/, 'Numeric only').required();
      else shape[f.name] = yup.string().min(3).required();
    }
    return { defaultValues: defs, schema: yup.object().shape(shape) };
  }, [fields]);

  const timedResolver = useMemo(() => {
    const base = yupResolver(schema);
    return async (values, context, options) => {
      const t0 = performance.now();
      const out = await base(values, context, options);
      onRecordValidation(performance.now() - t0);
      return out;
    };
  }, [schema, onRecordValidation]);

  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues,
    resolver: timedResolver,
    mode: 'onChange'
  });

  const onSubmit = () => setStatus('Submitted Valid Payload');

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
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
              data-testid={f.name}
              {...register(f.name)}
              style={{ width: '94%', padding: '6px 8px', borderRadius: 4, border: '1px solid #334155', background: '#1e293b', color: '#fff' }}
            />
            {errors[f.name] && <span style={{ color: '#f87171', fontSize: 11 }}>{errors[f.name]?.message}</span>}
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
