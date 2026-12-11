import { eventSchemaWithBooking, EventType } from './eventSchema'
import { customerSchema, CustomerType } from './customerSchema'
import { locationSchema, LocationType } from './locationSchema'
import { ticketSchema, TicketTypeExtended } from './ticketSchema'
import { SafeParseReturnType, ZodTypeAny } from 'zod'
export { mediaUploadSchema, type MediaUploadType } from './mediaUploadSchema'

export const schemaRegistry = {
  "EVENT": eventSchemaWithBooking,
  "LOCATION": locationSchema,
  "CUSTOMER": customerSchema,
  "TICKET": ticketSchema,
  // ...
} as const

export const validateEntity = <T extends EntityNameType>(
  type: T,
  data: unknown
): SafeParseReturnType<unknown, ReturnType<(typeof schemaRegistry)[T]['parse']>> => {
  const schema = schemaRegistry[type] as ZodTypeAny
  return schema.safeParse(data)
}

export type EntityNameType = keyof typeof schemaRegistry
export type EntityData<T extends EntityNameType> = ReturnType<(typeof schemaRegistry)[T]['parse']>
export type EntityType = EventType | CustomerType | LocationType | TicketTypeExtended
