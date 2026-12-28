import { FormComponentSchema } from '@mobile-reality/mdma-spec';
import type {
  AttachableHandler,
  ComponentState,
  AttachableContext,
} from '@mobile-reality/mdma-runtime';

export const formHandler: AttachableHandler = {
  definition: {
    type: 'form',
    schema: FormComponentSchema,
    description: 'Interactive form with fields, validation, and submit action',
    version: '0.1.0',
  },

  initialize(_ctx: AttachableContext, props: unknown): ComponentState {
    const form = FormComponentSchema.parse(props);
    const values: Record<string, unknown> = {};
    for (const field of form.fields) {
      // hosts submit these values, so a field nobody filled in must stay absent
      if (field.defaultValue !== undefined) values[field.name] = field.defaultValue;
    }
    return {
      id: form.id,
      type: 'form',
      values,
      errors: [],
      touched: false,
      visible: true,
      disabled: false,
    };
  },
};
