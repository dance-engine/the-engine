'use client'
import React, { useEffect, useMemo } from "react";
import { useForm, FieldValues, Controller, Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import getInnerSchema from '@dance-engine/utils/getInnerSchema'

import TextInput from "@dance-engine/ui/form/fields/TextInput";
import HiddenInput from "@dance-engine/ui/form/fields/HiddenInput"
import Textarea from "@dance-engine/ui/form/fields/Textarea";
import RichTextEditor from '@dance-engine/ui/form/fields/RichTextEditor';
import NumberInput from "@dance-engine/ui/form/fields/NumberInput";
import DateInput from "@dance-engine/ui/form/fields/DateInput";
import Select from "@dance-engine/ui/form/fields/Select";
import CheckboxGroup from "@dance-engine/ui/form/fields/CheckBoxes";
import Checkbox from "@dance-engine/ui/form/fields/Checkbox";
import LocationPicker from "@dance-engine/ui/form/fields/LocationPicker"
import FileUploader from "./fields/FileUploader";
import MultiFileUploader from "./fields/MultiFileUploader";
import OnceOnly from "@dance-engine/ui/form/fields/OnceOnly";
import { DynamicFieldOptions, DynamicFormProps, MetaData } from '@dance-engine/ui/types' 
import { ZodObject, ZodRawShape } from "zod";
import Debug from '@dance-engine/ui/utils/Debug'
import { useLocalAutoSave } from '@dance-engine/utils/LocalAutosave'
import { labelFromSnake } from '@dance-engine/utils/textHelpers'
import { EntityType } from '@dance-engine/schemas'
import { format, parseISO } from "date-fns";

//! TODO Fix this to be generic not EVENT type

const isDynamicFieldOptions = (value: DynamicFieldOptions | MetaData | undefined): value is DynamicFieldOptions => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return (
    "multiline" in value ||
    "richText" in value ||
    "dateField" in value ||
    "checkboxesField" in value ||
    "hidden" in value ||
    "fileUploadField" in value ||
    "multiFileUploadField" in value ||
    "info" in value ||
    "onceOnly" in value ||
    "selectField" in value ||
    "currencyField" in value ||
    "showWhen" in value ||
    "customField" in value
  );
};

const getFieldMetadata = (metadata: MetaData | undefined, field: string): DynamicFieldOptions | undefined => {
  const fieldMetadata = metadata?.[field];
  return isDynamicFieldOptions(fieldMetadata) ? fieldMetadata : undefined;
};

export function transformFormData(formObj: FieldValues | null | undefined, metadata?: MetaData): EntityType | FieldValues {
  if (!formObj) return {}
  const dateFields = getDateFieldKeys(metadata)
  const newObj = { ...formObj };
  dateFields.forEach(field => {
    if (formObj[field]) {
      const date = parseISO(formObj[field]);
      newObj[field] = format(date, "yyyy-MM-dd'T'HH:mm");
    }
  });
  // Transform currency fields from cents to dollars for display
  Object.keys(metadata || {}).forEach(field => {
    const fieldMetadata = getFieldMetadata(metadata, field);
    if (fieldMetadata?.currencyField && typeof formObj[field] === 'number') {
      newObj[field] = formObj[field] / 100;
    }
  });
  return newObj as EntityType;
}

function getDateFieldKeys(metadata?: MetaData): string[] {
  const fallbackDateFields = ["starts_at", "ends_at"]
  if (!metadata) return fallbackDateFields

  const metadataDateFields = Object.entries(metadata)
    .filter(([, value]) => isDynamicFieldOptions(value) && value.dateField)
    .map(([key]) => key)

  // Only fall back to event defaults when no metadata was provided at all
  return metadataDateFields
}

export function transformFormDataForSubmit(
  formObj: FieldValues,
  metadata?: MetaData,
  dirtyFields?: Partial<Record<string, unknown>>
): FieldValues {
  const dateFields = getDateFieldKeys(metadata)
  const newObj = { ...formObj }

  dateFields.forEach((field) => {
    const value = formObj[field]
    if (!value) return

    const date = new Date(String(value))
    if (Number.isNaN(date.getTime())) return

    // datetime-local values are local; normalize to UTC for persistence.
    newObj[field] = date.toISOString()
  })

  // Currency fields are displayed in pounds but the API expects pennies.
  Object.keys(metadata || {}).forEach((field) => {
    const fieldMetadata = getFieldMetadata(metadata, field)
    if (!fieldMetadata?.currencyField) return

    const value = newObj[field]
    if (value === null || value === undefined || value === '') return

    const numericValue = typeof value === 'number' ? value : Number(value)
    if (Number.isNaN(numericValue)) return

    const isDirtyCurrencyField = Boolean(dirtyFields?.[field])
    newObj[field] = isDirtyCurrencyField
      ? Math.round(numericValue)
      : Math.round(numericValue * 100)
  })

  // Optional select fields should send null instead of an empty string.
  Object.keys(metadata || {}).forEach((field) => {
    const fieldMetadata = getFieldMetadata(metadata, field)
    if (!fieldMetadata?.selectField) return
    if (newObj[field] === '') {
      newObj[field] = null
    }
  })

  return newObj
}


// Fields whose showWhen says they're hidden for these values.
const getHiddenFields = (fields: string[], metadata: MetaData | undefined, values: FieldValues): string[] =>
  fields.filter((field) => {
    const showWhen = getFieldMetadata(metadata, field)?.showWhen;
    return Boolean(showWhen && !showWhen(values));
  });

/** Marks drafts saved with prices in pennies, the API's units. */
const DRAFT_UNITS = "api";

const DynamicForm: React.FC<DynamicFormProps<ZodObject<ZodRawShape>>> = ({ schema, resolverSchema, metadata, onSubmit, secondarySubmit, onValuesChange, MapComponent, data, persistKey, orgSlug}) => {
  // Hidden fields (showWhen) are left out before validating, so a value left behind in a field you can't
  // see, e.g. an empty location after switching an event to "Redirect to Event Site", can't block saving.
  // They're left out of what's submitted too.
  const hiddenFieldsAwareResolver: Resolver<FieldValues> = (values, context, options) => {
    const visibleValues = { ...values };
    getHiddenFields(Object.keys(schema.shape), metadata, values).forEach((field) => delete visibleValues[field]);
    return zodResolver(resolverSchema ?? schema)(visibleValues, context, options);
  };
  const {
    register,
    control,
    handleSubmit,
    trigger,
    watch,
    setValue,
    reset,
    formState: { errors, isDirty, dirtyFields},
  } = useForm<FieldValues>({ 
    defaultValues: data,
    resolver: hiddenFieldsAwareResolver,
  });

  const presignedUrlEndpoint = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/{org}/generate-presigned-url`.replace('/{org}',`/${orgSlug}`)
  const watchedValues = watch();
  // Drafts are kept in the API's units (prices in pennies), converted exactly as Save does: on screen,
  // untouched prices are in pounds and edited ones already in pennies. Loading a draft then converts
  // it for display once, the same as loading from the server.
  // Kept as the same object until a value changes, so the autosave timer isn't restarted on every render.
  const draftJson = JSON.stringify({
    ...transformFormDataForSubmit(watchedValues, metadata, dirtyFields as Partial<Record<string, unknown>>),
    meta: { ...(watchedValues.meta || {}), draft_units: DRAFT_UNITS },
  });
  const draftValues = useMemo(() => JSON.parse(draftJson), [draftJson]);
  const { status: autosaveStatus, isStatusVisible: isAutosaveStatusVisible,  loadFromStorage } = useLocalAutoSave<EntityType>({
    data: draftValues as EntityType,
    entityType: data?.entity_type || "UNKNOWN",
    activeOrgId: orgSlug,
    remoteUpdatedAt: data?.updated_at,
    isDirty
  });

  useEffect(() => {
    const stored = loadFromStorage() as (EntityType & { meta?: { draft_units?: string } }) | null;
    // Drafts saved before prices were kept in pennies hold a mix of pounds and pennies (loading them
    // divided prices by 100 again each time), so they're ignored in favour of the server's copy.
    const draft = stored?.meta?.draft_units === DRAFT_UNITS ? stored : null;
    console.log("Comparing versions \nlocal:",draft?.version,"\nremote:",data?.version, "[",(draft && draft.version && data && draft.version >= data.version),"]")
    if (!data || (draft && draft.version && data && draft.version >= data.version)) { 
      console.info("Loading Cached", "\nDraft", draft, "\nData", data)
      reset(transformFormData(draft as FieldValues, metadata) as EntityType)
    } else { 
      console.info("Loading Remote", "\nDraft", draft, "\nData", data)
      reset(transformFormData(data, metadata) as EntityType)
    }  
  }, [loadFromStorage, data, reset, metadata]);

  useEffect(() => {
    onValuesChange?.({
      values: watchedValues,
      dirtyFields: dirtyFields as Partial<Record<string, unknown>>,
      setValue,
    });
  }, [watchedValues, dirtyFields, setValue, onValuesChange]);
  
  const fields = Object.keys(schema.shape);
  const hiddenFields = getHiddenFields(fields, metadata, watchedValues);
  const unshownErrorFields = Object.keys(errors).filter((field) =>
    !fields.includes(field) || hiddenFields.includes(field) || getFieldMetadata(metadata, field)?.hidden
  );
  

  // Both save buttons validate and transform the same way; only what happens with the data differs.
  const submitTo = (handler: (data: FieldValues) => void) =>
    handleSubmit((data) => {
      handler(transformFormDataForSubmit(data, metadata, dirtyFields as Partial<Record<string, unknown>>))
      setValue("meta.saved", "saving")
      setValue("meta.updated_at", new Date().toISOString())
    })

  return (
    <form onSubmit={submitTo(onSubmit)} 
      className="space-y-4 w-full relative">
      {/* {errors && <div className="text-red-500">{JSON.stringify(errors)}</div>} */}
      <Debug className="absolute right-0" debug={{ formState: isDirty ? "Dirty" : "Clean", values: watchedValues, errors: errors}} /> 
      {/* <div>Org: {orgSlug} {JSON.stringify(data,null,2)}</div> */}
      <div className={`fixed bg-gray-500 top-24 right-10 rounded-md transition-opacity duration-750 text-gray-50 px-3 py-1 ${isAutosaveStatusVisible ? "opacity-100" : "opacity-0"}`}>{autosaveStatus}</div>
      {/* <Debug debug={errors} className="absolute right-10 top-10"/> */}
      {fields.map((field) => {
        const rawSchema = schema.shape[field];
        if (!rawSchema) return null;

        const fieldSchema = getInnerSchema(rawSchema);
        const fieldType = fieldSchema._def.typeName;
        const fieldMetadata = getFieldMetadata(metadata, field);
        const isMultiline = fieldMetadata?.multiline; // Get metadata for the field
        const richText = fieldMetadata?.richText; // Get metadata for the field
        const dateField = fieldMetadata?.dateField; // Get metadata for the field
        const checkboxesField = fieldMetadata?.checkboxesField; // Get metadata for the field
        const isHidden = fieldMetadata?.hidden
        const isSingleFileUpload = fieldMetadata?.fileUploadField === 'single'
        const isMultiFileUpload = fieldMetadata?.multiFileUploadField === true
        const isDisplayInfo = fieldMetadata?.info
        const isOnceOnly = fieldMetadata?.onceOnly; // Get metadata for the field
        const isCurrency = fieldMetadata?.currencyField; // Get metadata for the field
        const isSelect = fieldMetadata?.selectField;
        const selectOptions = fieldMetadata?.selectOptions ?? [];
        const customField = fieldMetadata?.customField;

        if (fieldMetadata?.showWhen && !fieldMetadata.showWhen(watchedValues)) return null;

        return (
          <div key={field} className={`flex flex-col ${isDisplayInfo ? "mb-1" : null}`}>
            { isHidden ? (
              <HiddenInput name={field} register={register} />
            ) : customField ? (
              <Controller
                control={control}
                name={field}
                render={({ field: fieldController }) => (
                  <>{customField({
                    name: field,
                    label: field,
                    value: fieldController.value,
                    onChange: fieldController.onChange,
                    error: errors[field]?.message as string,
                    fieldSchema,
                  })}</>
                )}
              />
            ) : dateField ? (
              <>
                {/* <TextInput label={field} name={field} register={register} error={errors[field]?.message as string} fieldSchema={fieldSchema}  validate={() => {trigger(field)}} /> */}
                <DateInput label={field} name={field} register={register} error={errors[field]?.message as string} fieldSchema={fieldSchema} />
              </>
            ) : richText ? (
              <Controller
                control={control}
                name={field}
                defaultValue=""
                render={({ field: fieldController }) => (
                  <RichTextEditor label={field} name={field} value={fieldController.value} onChange={fieldController.onChange} error={errors[field]?.message as string} fieldSchema={fieldSchema}/>
                )}
              />
            ) : isMultiline ? (
              <Textarea label={field} name={field} fieldSchema={fieldSchema} 
                register={register} validate={() => {trigger(field)}}
                error={errors[field]?.message as string}
              />
            ) : isSingleFileUpload ? (
              <FileUploader label={field} name={field} fieldSchema={fieldSchema} watch={watch} uploadUrl={presignedUrlEndpoint}
                {...(persistKey ? { entity: persistKey } : {})}
                register={register} validate={() => {trigger(field)}} setValue={setValue}
                error={errors[field]?.message as string}
              />
            ) : isMultiFileUpload ? (
              <MultiFileUploader label={field} name={field} fieldSchema={fieldSchema} uploadUrl={presignedUrlEndpoint}
                {...(persistKey ? { entity: persistKey } : {})}
                register={register} setValue={setValue}
                error={errors[field]?.message as string}
              />
            ) : checkboxesField ? (
              <CheckboxGroup
                label={field} name={field}
                register={register}
                fieldSchema={fieldSchema} // Pass the ZodEnum schema for roles
                error={errors[field]?.message as string} // Display error message for roles
                {...(fieldMetadata?.checkboxOptions ? {
                  options: fieldMetadata.checkboxOptions,
                  control,
                  emptyMessage: fieldMetadata.checkboxEmptyMessage,
                } : {})}
              />
            ) : isDisplayInfo ? (
              <div className="text-sm leading-none">
                <span className="text-gray-400 capitalize text-sm mr-2">{labelFromSnake(field)}: </span>
                <span className="font-medium text-gray-500">{watch(field)}</span>
              </div>
            ) : isOnceOnly ? (
              <OnceOnly label={field} name={field} 
                currentValue={watch(field)}
                isDirty={Object.keys(dirtyFields).includes(field)}
                register={register} validate={() => {trigger(field)}} 
                error={errors[field]?.message as string} fieldSchema={fieldSchema} 
                />
            ) : isSelect ? (
              <Select
                label={field}
                name={field}
                options={selectOptions}
                fieldSchema={fieldSchema}
                register={register}
                validate={() => {trigger(field)}}
                error={errors[field]?.message as string}
              />
            ) : fieldType === "ZodObject" ? ( //TODO Don't assume all object are LocationPickers
              <div> 
                {/* {JSON.stringify((errors[field] as unknown as {name: {message:string}})?.name?.message )} */}
                {/* {JSON.stringify(getValues(field))} */}
                {typeof window !== "undefined" &&<LocationPicker label={field} control={control} name={field} fieldSchema={fieldSchema} MapComponent={MapComponent}
              register={register} setValue={setValue} validate={() => {trigger(field)}}
              error={{
                name: (errors[field] as unknown as {name: {message:string}})?.name?.message, 
                lat:(errors[field] as unknown as {lat: {message:string}})?.lat?.message, 
                lng: (errors[field] as unknown as {lng: {message:string}})?.lng?.message,
                address: (errors[field] as unknown as {address: {message:string}})?.address?.message 
              }}

              // error={
              //   errors[field] ? {name: errors[field]['name'].message as string, lat: errors[field]['lat'].message,lng: errors[field]['lng'].message } 
              //   : {name:"", lat:"", lng:""} 
              />}
              
              </div>
            ) : fieldType === "ZodNumber" ? (
              <NumberInput label={field} name={field} fieldSchema={fieldSchema}
              register={register} validate={() => {trigger(field)}}
              error={errors[field]?.message as string} currency={isCurrency} />
            ) : fieldType === "ZodEnum" ? (
              <Select label={field} name={field} options={Object.values(fieldSchema._def.values)} fieldSchema={fieldSchema}
              register={register} validate={() => {trigger(field)}}
              error={errors[field]?.message as string}  />
            ) : fieldType === "ZodBoolean" ? (
              <Checkbox label={field} name={field} fieldSchema={fieldSchema}
              register={register}
              error={errors[field]?.message as string} />
            ) : fieldType === "ZodString" ?(
              <TextInput label={field} name={field} fieldSchema={fieldSchema}
              register={register} validate={() => {trigger(field)}}
              error={errors[field]?.message as string}  />
            ) : (
              <div className="hidden">Unknown field {field} : {fieldType}</div>
            )}
          </div>
        );
      })}

      {/* Errors on fields that aren't drawn would otherwise stop Save with no visible reason. */}
      {unshownErrorFields.length > 0 && (
        <p className="text-red-600 text-sm" role="alert">
          Can&apos;t save yet: check {unshownErrorFields.map((field) => labelFromSnake(field)).join(", ")}.
          {unshownErrorFields.map((field) => errors[field]?.message).filter(Boolean).length > 0 &&
            ` (${unshownErrorFields.map((field) => errors[field]?.message).filter(Boolean).join("; ")})`}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="bg-cerise-on-light text-white py-2 px-4 rounded-md mt-3">
          Save
        </button>
        {secondarySubmit ? (
          <button
            type="button"
            onClick={submitTo(secondarySubmit.onSubmit)}
            className="border border-cerise-on-light text-cerise-on-light dark:text-white py-2 px-4 rounded-md mt-3"
          >
            {secondarySubmit.label}
          </button>
        ) : null}
      </div>
    </form>
  );
};

export default DynamicForm;
