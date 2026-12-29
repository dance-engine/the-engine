import type { EventResponseType } from "@dance-engine/schemas/events";

/** /events/sample: a made-up event for the core theme editor's preview. Real events have a KSUID, so it can't clash. */
export const SAMPLE_EVENT_KSUID = "sample";
export const SAMPLE_EVENT_URL = "/api/sample-event";

type SampleItem = NonNullable<EventResponseType["items"]>[number];
type SampleBundle = NonNullable<EventResponseType["bundles"]>[number];

const item = (
  ksuid: string,
  name: string,
  column: string,
  row: string,
  price: number,
  studentPrice: number,
  status: SampleItem["status"] = "live",
) =>
  ({
    ksuid,
    entity_type: "ITEM",
    parent_event_ksuid: SAMPLE_EVENT_KSUID,
    name,
    description: `Entry to ${name}.`,
    primary_price: price,
    primary_price_name: "Standard",
    secondary_price: studentPrice,
    secondary_price_name: "Student",
    status,
    column,
    row,
  }) as SampleItem;

const pass = (ksuid: string, name: string, description: string, includes: string[], price: number, studentPrice: number) =>
  ({
    ksuid,
    entity_type: "BUNDLE",
    parent_event_ksuid: SAMPLE_EVENT_KSUID,
    name,
    description,
    includes,
    primary_price: price,
    primary_price_name: "Standard",
    secondary_price: studentPrice,
    secondary_price_name: "Student",
    status: "live",
  }) as SampleBundle;

const text = (value: string) => ({ type: "paragraph", content: [{ type: "text", text: value }] });

const description = JSON.stringify({
  type: "doc",
  content: [
    text("A weekend of workshops and social dancing. This is a sample event, for previewing your theme."),
    {
      type: "bulletList",
      content: ["Workshops for every level", "Two evening parties", "Guest teachers and DJs"].map((line) => ({
        type: "listItem",
        content: [text(line)],
      })),
    },
  ],
});

/** The first Saturday at least four weeks after `now`, so the sample is always an upcoming event. */
const upcomingSaturday = (now: Date) => {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 28, 11));
  date.setUTCDate(date.getUTCDate() + ((6 - date.getUTCDay() + 7) % 7));
  return date;
};

/** A weekend event with passes, a pricing table and a sold-out ticket, in the shape the public events API returns. */
export function getSampleEvent(now = new Date()): EventResponseType {
  const startsAt = upcomingSaturday(now);
  const endsAt = new Date(startsAt.getTime() + 36 * 60 * 60 * 1000);

  return {
    entity_type: "EVENT",
    ksuid: SAMPLE_EVENT_KSUID,
    name: "Spring Social Weekend",
    description,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    category: ["workshop", "party"],
    capacity: 250,
    status: "live",
    location: {
      entity_type: "LOCATION",
      ksuid: "sample-location",
      name: "Wellington Rooms",
      address: "Mount Pleasant\nLiverpool",
      lat: 53.4038,
      lng: 2.9706,
    } as EventResponseType["location"],
    meta: { highlight_bundle_ksuid: "sample-full-pass" },
    pricing_table: {
      enabled: true,
      column_title: "Day",
      row_title: "Type",
      columns: [
        { key: "saturday", title: "Saturday" },
        { key: "sunday", title: "Sunday" },
      ],
      rows: [
        { key: "workshops", title: "Workshops" },
        { key: "party", title: "Party" },
      ],
    },
    items: [
      item("sample-sat-workshops", "Saturday Workshops", "saturday", "workshops", 2800, 2200),
      item("sample-sat-party", "Saturday Party", "saturday", "party", 1800, 1400),
      item("sample-sun-workshops", "Sunday Workshops", "sunday", "workshops", 2800, 2200),
      item("sample-sun-party", "Sunday Party", "sunday", "party", 1500, 1200, "sold_out"),
    ],
    bundles: [
      pass("sample-saturday-pass", "Saturday Pass", "Saturday's workshops and party.", ["sample-sat-workshops", "sample-sat-party"], 4000, 3200),
      pass("sample-full-pass", "Full Pass", "The whole weekend.", ["sample-sat-workshops", "sample-sat-party", "sample-sun-workshops", "sample-sun-party"], 7000, 5600),
    ],
  };
}
