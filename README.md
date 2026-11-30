# React 19 Server Actions & Form Validation Architectures Benchmark

24-tier full-factorial benchmark comparing `controlled_zod`, `rhf_yup` (React Hook Form + Yup), `action_zod` (`useActionState` + Zod), and `action_valibot` (`useActionState` + Valibot) across 50, 125, and 250 enterprise form fields under 1x and 4x CPU throttling.

## Run Instructions (Windows PowerShell)

```powershell
npm install
npm run build
npm run benchmark
```

Results are saved to `results_react19_forms_validation.csv`.
