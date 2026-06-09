// ============================================================
// Form Validator Service — server-side JSON schema validation
// ============================================================

export interface ValidationResult {
  isValid: boolean;
  errors:    { field: string; message: string }[];
  warnings:  { field: string; message: string }[];
}

class FormValidatorService {
  /**
   * Validate form data against a template schema.
   * Called on both SAVE_DRAFT (returns warnings only) and SUBMIT (returns errors for required).
   */
  validate(
    formData: Record<string, any>,
    schema: any,
    validationRules: any[],
    mode: 'DRAFT' | 'SUBMIT' = 'SUBMIT',
  ): ValidationResult {
    const errors:   { field: string; message: string }[] = [];
    const warnings: { field: string; message: string }[] = [];

    const sections: any[] = schema?.sections ?? [];

    for (const section of sections) {
      for (const field of section.fields ?? []) {
        const value = formData[field.key];
        const isEmpty = value === undefined || value === null || value === '' ||
          (Array.isArray(value) && value.length === 0);

        // ── Required check ──────────────────────────────────
        if (field.required && isEmpty) {
          if (mode === 'SUBMIT') {
            errors.push({ field: field.key, message: `${this.labelStr(field.label)} is required` });
          } else {
            warnings.push({ field: field.key, message: `${this.labelStr(field.label)} is required for submission` });
          }
          continue;
        }

        if (isEmpty) continue;

        // ── Type-specific validation ─────────────────────────
        const v = field.validation ?? {};
        if (v.maxLength && typeof value === 'string' && value.length > v.maxLength) {
          errors.push({ field: field.key, message: `${this.labelStr(field.label)} must be at most ${v.maxLength} characters` });
        }
        if (v.minLength && typeof value === 'string' && value.length < v.minLength) {
          errors.push({ field: field.key, message: `${this.labelStr(field.label)} must be at least ${v.minLength} characters` });
        }
        if (v.min !== undefined && typeof value === 'number' && value < v.min) {
          errors.push({ field: field.key, message: `${this.labelStr(field.label)} must be ≥ ${v.min}` });
        }
        if (v.max !== undefined && typeof value === 'number' && value > v.max) {
          errors.push({ field: field.key, message: `${this.labelStr(field.label)} must be ≤ ${v.max}` });
        }
        if (v.pattern && typeof value === 'string') {
          try {
            const re = new RegExp(v.pattern);
            if (!re.test(value)) {
              errors.push({ field: field.key, message: v.patternMessage ?? `${this.labelStr(field.label)} has invalid format` });
            }
          } catch { /* ignore bad regex */ }
        }
        if (field.type === 'EMAIL' && typeof value === 'string') {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            errors.push({ field: field.key, message: `${this.labelStr(field.label)} must be a valid email address` });
          }
        }

        // ── TABLE_GRID row validation ───────────────────────
        if (field.type === 'TABLE_GRID' && Array.isArray(value)) {
          const cols = field.gridConfig?.columns ?? [];
          value.forEach((row: any, idx: number) => {
            cols.forEach((col: any) => {
              if (col.required && (row[col.key] === undefined || row[col.key] === null || row[col.key] === '')) {
                errors.push({ field: `${field.key}[${idx}].${col.key}`, message: `Row ${idx + 1}: ${col.label} is required` });
              }
            });
          });
        }
      }
    }

    // ── P2-11: Soft warning rules (DRAFT mode) ────────────────
    // Surface advisory hints even when not blocking
    if (mode === 'DRAFT') {
      // Common fields that are often forgotten but not always required by template
      const advisoryChecks: { key: string; hint: string }[] = [
        { key: 'invoice_no',       hint: 'Invoice number is typically required for submission' },
        { key: 'bl_no',            hint: 'Bill of Lading number is often required for sea freight' },
        { key: 'consignee_name',   hint: 'Consignee name is required for submission' },
        { key: 'destination_country', hint: 'Destination country is required for submission' },
      ];
      for (const { key, hint } of advisoryChecks) {
        const val = formData[key];
        const isEmpty = val === undefined || val === null || val === '';
        // Only warn if this field is NOT already flagged as a required error
        const alreadyErrored = errors.some(e => e.field === key);
        if (isEmpty && !alreadyErrored) {
          // Check if field exists in schema (don't warn for irrelevant fields)
          const fieldInSchema = sections.some(s => (s.fields ?? []).some((f: any) => f.key === key));
          if (fieldInSchema) {
            warnings.push({ field: key, message: hint });
          }
        }
      }

      // Warn if goods_table is empty or has rows with no HS code / description
      const goodsTable = formData['goods_table'];
      if (Array.isArray(goodsTable) && goodsTable.length > 0) {
        goodsTable.forEach((row: any, idx: number) => {
          if (!row.hs_code) {
            warnings.push({ field: `goods_table[${idx}].hs_code`, message: `Row ${idx + 1}: HS Code is recommended for preferential COO` });
          }
          if (!row.description || String(row.description).length < 5) {
            warnings.push({ field: `goods_table[${idx}].description`, message: `Row ${idx + 1}: Please provide a detailed goods description` });
          }
        });
      }
    }

    return { isValid: errors.length === 0, errors, warnings };
  }

  private labelStr(label: any): string {
    if (typeof label === 'string') return label;
    if (typeof label === 'object' && label !== null) return label.en ?? Object.values(label)[0] ?? 'Field';
    return 'Field';
  }
}

export const formValidatorService = new FormValidatorService();
