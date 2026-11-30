import React, { useMemo, useEffect, useCallback, Profiler } from 'react';
import { generateFields } from './formSpec.js';
import ControlledZodForm from './architectures/ControlledZodForm.jsx';
import RhfYupForm from './architectures/RhfYupForm.jsx';
import ActionZodForm from './architectures/ActionZodForm.jsx';
import ActionValibotForm from './architectures/ActionValibotForm.jsx';

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const arch = params.get('arch') || 'action_valibot'; // controlled_zod | rhf_yup | action_zod | action_valibot
  const fieldCount = Number(params.get('fields') || 125);

  const fields = useMemo(() => generateFields(fieldCount), [fieldCount]);

  useEffect(() => {
    window.__FORM_PERF__ = {
      commits: 0,
      renderMs: 0,
      validationSamples: [],
      reset() {
        this.commits = 0;
        this.renderMs = 0;
        this.validationSamples = [];
      }
    };
  }, []);

  const handleRecordValidation = useCallback((ms) => {
    if (window.__FORM_PERF__) {
      window.__FORM_PERF__.validationSamples.push(ms);
    }
  }, []);

  const onRender = (_id, _phase, actualDuration) => {
    if (window.__FORM_PERF__) {
      window.__FORM_PERF__.commits += 1;
      window.__FORM_PERF__.renderMs += actualDuration;
    }
  };

  return (
    <div style={{ maxWidth: 1020, margin: '0 auto', padding: 20 }}>
      <h2 style={{ marginTop: 0, fontSize: 16 }}>
        Form Architecture: {arch.toUpperCase()} | Controlled Fields: {fieldCount}
      </h2>
      <Profiler id="enterprise-form" onRender={onRender}>
        {arch === 'controlled_zod' && <ControlledZodForm fields={fields} onRecordValidation={handleRecordValidation} />}
        {arch === 'rhf_yup' && <RhfYupForm fields={fields} onRecordValidation={handleRecordValidation} />}
        {arch === 'action_zod' && <ActionZodForm fields={fields} onRecordValidation={handleRecordValidation} />}
        {arch === 'action_valibot' && <ActionValibotForm fields={fields} onRecordValidation={handleRecordValidation} />}
      </Profiler>
    </div>
  );
}
