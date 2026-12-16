import { UseFormRegister, FieldValues, UseFormSetValue, Control, UseFormWatch } from "react-hook-form";
import { ZodTypeAny, ZodObject, ZodRawShape, infer as ZodInfer } from "zod";
import { ReactNode } from "react";
import { LatLngLiteral } from 'leaflet'

export interface CustomComponentProps {
  label: string;
  name: string;
  htmlFor?: string;
  error?: string;
  fieldSchema: ZodTypeAny;
  children: ReactNode;
}

export interface CheckboxGroupProps {
  label: string;
  name: string;
  register: UseFormRegister<FieldValues>;
  validate?: () => void;
  error?: string;
  fieldSchema: ZodTypeAny;
  /** Options supplied at runtime (e.g. an event's items). Needs control. Without them, the options come from the field's Zod enum. */
  options?: SelectOption[];
  control?: Control<FieldValues>;
  emptyMessage?: ReactNode;
}

export interface DateInputProps {
  label: string;
  name: string;
  register: UseFormRegister<FieldValues>;
  error?: string;
  fieldSchema: ZodTypeAny;
}

// Map & Location

export interface LocationPickerProps {
  label: string;
  name: string;
  register: UseFormRegister<FieldValues>;
  validate?: () => void;
  setValue: UseFormSetValue<FieldValues>;
  control: Control<FieldValues>;
  MapComponent?: React.FC<MapPickerProps>;
  error?: {name:string, lat:string, lng:string, address:string };
  fieldSchema: ZodTypeAny; // This will be the location schema passed to each field
}

export interface SelectOption {
  label: string,
  value: string
}

export type LoadOptionsCallback = (options: Array<{ value: string; label: string }>) => void;

export interface MapPickerProps {
  lat: number, 
  lng: number, 
  onChange: (latlng: LatLngLiteral) => void
}

export interface NumberInputProps {
  label: string;
  name: string;
  register: UseFormRegister<FieldValues>;
  validate: () => void;
  error?: string;
  fieldSchema: ZodTypeAny;
  currency?: boolean;
}

// RichText
export interface RichTextEditorProps {
  label: string;
  name: string;
  value: string;
  onChange: (content: string) => void;
  error?: string;
  fieldSchema: ZodTypeAny;
}

export interface SelectProps {
  label: string;
  name: string;
  options: Array<string | SelectOption>;
  register: UseFormRegister<FieldValues>;
  validate: () => void;
  error?: string;
  fieldSchema: ZodTypeAny;
}

export interface TextareaProps {
  label: string;
  name: string;
  register: UseFormRegister<FieldValues>;
  validate?: () => void;
  error?: string;
  fieldSchema: ZodTypeAny;
  
}

export interface TextInputProps {
  label: string;
  name: string;
  register: UseFormRegister<FieldValues>;
  validate: () => void;
  error?: string;
  fieldSchema: ZodTypeAny;
}

export interface OnceOnlyInputProps {
  label: string;
  name: string;
  currentValue: string;
  isDirty?: boolean; // Optional, used to determine if the field has been modified
  register: UseFormRegister<FieldValues>;
  validate: () => void;
  error?: string;
  fieldSchema: ZodTypeAny;
}

export interface HiddenInputProps {
  name: string;
  register: UseFormRegister<FieldValues>;
}

// export interface DynamicFormProps {
//   schema: ZodObject<ZodRawShape>;
//   metadata?: MetaData;
//   onSubmit: (data: FieldValues) => void;
//   MapComponent?: React.FC<MapPickerProps>
//   initValues?: 
// }

export interface DynamicFormProps<T extends ZodObject<ZodRawShape>> {
  schema: T;
  /** Validates the form instead of schema when set, e.g. schema.superRefine(...) for rules across fields. schema still decides which fields are shown. */
  resolverSchema?: ZodTypeAny;
  metadata?: MetaData;
  onSubmit: (data: FieldValues) => void;
  /** A second save button beside Save, e.g. "Save and add another": validated and submitted the same way, then passed to its own handler. */
  secondarySubmit?: { label: string; onSubmit: (data: FieldValues) => void };
  onValuesChange?: (context: {
    values: FieldValues;
    dirtyFields: Partial<Record<string, unknown>>;
    setValue: UseFormSetValue<FieldValues>;
  }) => void;
  MapComponent?: React.FC<MapPickerProps>; // Has to be a client component and load dynamically from nextjs
  data?: ZodInfer<T>; // 🔥 Extracts the correct type from schema
  persistKey?: DanceEngineEntity
  orgSlug?: string
}

export interface DynamicFieldOptions { 
  multiline?: boolean, 
  richText?: boolean, 
  dateField?: boolean, 
  checkboxesField?: boolean,
  /** Options for a checkboxesField that isn't a Zod enum. The value is stored as an array of the chosen option values. */
  checkboxOptions?: SelectOption[];
  /** Shown instead of the checkboxes when checkboxOptions is empty. */
  checkboxEmptyMessage?: ReactNode;
  hidden?: boolean,
  fileUploadField?: string;
  multiFileUploadField?: boolean;
  info?: boolean;
  onceOnly?: boolean; // This field can only be set once and is not editable after that
  selectField?: boolean; // show as select input
  selectOptions?: Array<string | SelectOption>;
  currencyField?: boolean; // render currency formatting
  /** Only render the field while this returns true for the current form values. The value is kept either way. */
  showWhen?: (values: FieldValues) => boolean;
  /** Render the field with this instead of the input picked from its schema type. */
  customField?: (props: CustomFieldProps) => ReactNode;
}

export interface CustomFieldProps {
  name: string;
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  fieldSchema: ZodTypeAny;
}

export interface MultiFileUploaderProps {
  label: string;
  name: string;
  entity?: DanceEngineEntity;
  register: UseFormRegister<FieldValues>;
  setValue: UseFormSetValue<FieldValues>;
  error?: string;
  fieldSchema: ZodTypeAny;
  uploadUrl: string;
}

export type MetaData = {
  [key: string]: DynamicFieldOptions | MetaData;
}

export interface FileUploaderProps {
  label: string;
  name: string;
  entity?: DanceEngineEntity,
  register: UseFormRegister<FieldValues>;
  validate: () => void;
  setValue: UseFormSetValue<FieldValues>;
  watch: UseFormWatch<FieldValues>;
  error?: string;
  fieldSchema: ZodTypeAny;
  uploadUrl: string; // API endpoint for presigned post
}

export interface DanceEngineEntity {
  entity_type: string,
  ksuid: string
}