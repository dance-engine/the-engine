'use client'
import React from "react";
import { Controller } from "react-hook-form";

import getInnerSchema from '@dance-engine/utils/getInnerSchema'
import CustomComponent from "./CustomComponent";
import { CheckboxGroupProps } from '../../types/form'

const inputClassName = "col-start-1 row-start-1 appearance-none rounded-sm border border-gray-300 bg-white checked:border-dark-highlight checked:bg-dark-highlight indeterminate:border-dark-highlight indeterminate:bg-dark-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-highlight disabled:border-gray-300 disabled:bg-gray-100 disabled:checked:bg-gray-100 forced-colors:appearance-auto"

const Tick = () => (
  <svg
    fill="none"
    viewBox="0 0 14 14"
    className="pointer-events-none col-start-1 row-start-1 size-3.5 self-center justify-self-center stroke-white group-has-disabled:stroke-gray-950/25"
  >
    <path d="M3 8L6 11L11 3.5" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="opacity-0 group-has-checked:opacity-100" />
    <path d="M3 7H11" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="opacity-0 group-has-indeterminate:opacity-100" />
  </svg>
)

const CheckboxGroup: React.FC<CheckboxGroupProps> = ({
  label,
  name,
  register,
  error,
  fieldSchema,
  options,
  control,
  emptyMessage,
}: CheckboxGroupProps) => {
  // Options supplied at runtime, such as the items an event has. The value is
  // kept as an array even when only one option exists, which plain registered
  // checkboxes don't guarantee.
  if (options && control) {
    return (
      <CustomComponent label={label} name={name} htmlFor={name} error={error} fieldSchema={fieldSchema}>
        {options.length === 0 ? (
          <div className="text-sm text-gray-500">{emptyMessage ?? "Nothing to choose from yet."}</div>
        ) : (
          <Controller
            control={control}
            name={name}
            render={({ field }) => {
              const selected: string[] = Array.isArray(field.value) ? field.value : []
              const toggle = (value: string, checked: boolean) => {
                field.onChange(checked ? [...selected.filter((v) => v !== value), value] : selected.filter((v) => v !== value))
              }
              const known = new Set(options.map((option) => option.value))
              const unknown = selected.filter((value) => !known.has(value))
              return (
                <div className="space-y-2 grid grid-cols-1 md:flex flex-wrap gap-6 items-start">
                  {options.map((option) => (
                    <label key={option.value} className="flex items-center gap-2 leading-none">
                      <div className="group grid size-4 grid-cols-1">
                        <input
                          type="checkbox"
                          name={name}
                          value={option.value}
                          checked={selected.includes(option.value)}
                          onChange={(e) => toggle(option.value, e.target.checked)}
                          onBlur={field.onBlur}
                          className={inputClassName}
                        />
                        <Tick />
                      </div>
                      {option.label}
                    </label>
                  ))}
                  {unknown.map((value) => (
                    <label key={value} className="flex items-center gap-2 leading-none text-gray-500">
                      <div className="group grid size-4 grid-cols-1">
                        <input
                          type="checkbox"
                          name={name}
                          value={value}
                          checked
                          onChange={(e) => toggle(value, e.target.checked)}
                          className={inputClassName}
                        />
                        <Tick />
                      </div>
                      Unknown ({value})
                    </label>
                  ))}
                </div>
              )
            }}
          />
        )}
      </CustomComponent>
    )
  }

  const enumOptions = getInnerSchema(fieldSchema)._def.values; // Assuming your enum has a `_def.values` array for the options

  return (
    <CustomComponent label={label} name={name} htmlFor={name} error={error} fieldSchema={fieldSchema}>
      <div className="space-y-2 grid grid-cols-1 md:flex flex-wrap gap-6 items-start">
        {enumOptions && enumOptions.map((option: string, index: number) => (
          <label key={index} className="flex items-center gap-2 capitalize leading-none">
            <div className="group grid size-4 grid-cols-1">
              <input
                {...register(name)} // Register the checkbox group with React Hook Form
                type="checkbox"
                value={option}
                name={name}
                aria-describedby="comments-description"
                className={inputClassName}
              />
              <Tick />
            </div>
            {option}
          </label>
        ))}
      </div>
    </CustomComponent>
  );
};

export default CheckboxGroup;
