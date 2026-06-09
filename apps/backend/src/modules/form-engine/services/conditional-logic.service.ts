// ============================================================
// Conditional Logic Service — evaluate show/hide/require rules
// ============================================================

export interface ConditionalLogicResult {
  visibleFields:  Set<string>;
  requiredFields: Set<string>;
}

type Operator = 'EQUALS' | 'NOT_EQUALS' | 'IN' | 'NOT_IN' | 'CONTAINS' | 'GREATER_THAN' | 'LESS_THAN' | 'IS_EMPTY' | 'IS_NOT_EMPTY';

class ConditionalLogicService {
  /**
   * Given the full schema and current formData, compute which fields
   * are visible and which are required after applying conditional rules.
   */
  evaluate(schema: any, formData: Record<string, any>): ConditionalLogicResult {
    const sections: any[] = schema?.sections ?? [];

    // Start with all fields visible + required as per base definition
    const visibleFields  = new Set<string>();
    const requiredFields = new Set<string>();

    for (const section of sections) {
      for (const field of section.fields ?? []) {
        if (!field.isHidden) visibleFields.add(field.key);
        if (field.required) requiredFields.add(field.key);
      }
    }

    // Apply top-level conditional logic rules
    const rules: any[] = schema?.conditionalLogic ?? [];
    for (const rule of rules) {
      const triggered = this.evaluateTrigger(rule.trigger, formData);
      if (triggered) {
        for (const action of rule.actions ?? []) {
          this.applyAction(action, visibleFields, requiredFields);
        }
      } else {
        // Invert: if a SHOW rule isn't triggered, hide the targets
        for (const action of rule.actions ?? []) {
          if (action.type === 'SHOW') {
            for (const target of action.targets ?? []) {
              visibleFields.delete(target);
            }
          }
        }
      }
    }

    // Apply field-level conditionalLogic
    for (const section of sections) {
      for (const field of section.fields ?? []) {
        const fieldLogic: any[] = field.conditionalLogic ?? [];
        for (const rule of fieldLogic) {
          const triggered = this.evaluateTrigger(rule.trigger, formData);
          if (triggered) this.applyAction(rule.action, visibleFields, requiredFields);
        }
      }
    }

    return { visibleFields, requiredFields };
  }

  private evaluateTrigger(trigger: any, formData: Record<string, any>): boolean {
    if (!trigger) return false;
    const fieldVal = formData[trigger.field];

    switch (trigger.operator as Operator) {
      case 'EQUALS':      return fieldVal === trigger.value;
      case 'NOT_EQUALS':  return fieldVal !== trigger.value;
      case 'IN':          return Array.isArray(trigger.value) && trigger.value.includes(fieldVal);
      case 'NOT_IN':      return Array.isArray(trigger.value) && !trigger.value.includes(fieldVal);
      case 'CONTAINS':    return typeof fieldVal === 'string' && fieldVal.includes(trigger.value);
      case 'GREATER_THAN': return Number(fieldVal) > Number(trigger.value);
      case 'LESS_THAN':   return Number(fieldVal) < Number(trigger.value);
      case 'IS_EMPTY':    return fieldVal === undefined || fieldVal === null || fieldVal === '';
      case 'IS_NOT_EMPTY': return fieldVal !== undefined && fieldVal !== null && fieldVal !== '';
      default:            return false;
    }
  }

  private applyAction(action: any, visibleFields: Set<string>, requiredFields: Set<string>) {
    const targets: string[] = action.targets ?? (action.target ? [action.target] : []);
    switch (action.type) {
      case 'SHOW':     targets.forEach(t => visibleFields.add(t));    break;
      case 'HIDE':     targets.forEach(t => visibleFields.delete(t)); break;
      case 'REQUIRE':  targets.forEach(t => requiredFields.add(t));   break;
      case 'OPTIONAL': targets.forEach(t => requiredFields.delete(t)); break;
    }
  }
}

export const conditionalLogicService = new ConditionalLogicService();
