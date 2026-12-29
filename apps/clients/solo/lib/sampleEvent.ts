import type { EventResponseType } from "@dance-engine/schemas/events";

// Made-up events for the core theme editor's preview, at /events/<ksuid>. Real events have a KSUID, so these
// can't clash. Core's ThemeEditor lists the same ones.
const SAMPLE_CONGRESS_KSUID = "sample";
const SAMPLE_MASSIVE_KSUID = "sample-massive";
const SAMPLE_BASIC_KSUID = "sample-basic";

export const isSampleEvent = (ksuid: string) =>
  [SAMPLE_CONGRESS_KSUID, SAMPLE_MASSIVE_KSUID, SAMPLE_BASIC_KSUID].includes(ksuid);

/** Where the event page loads a sample event from, instead of the public events API. */
export const sampleEventUrl = (ksuid: string) => `/api/sample-event?event=${ksuid}`;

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
    parent_event_ksuid: SAMPLE_CONGRESS_KSUID,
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
    parent_event_ksuid: SAMPLE_CONGRESS_KSUID,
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
    text("Two days of workshops and social dancing. This is a sample event, for previewing your theme."),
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

/** A two-day event with passes, a pricing table and a sold-out ticket. */
function getSampleCongress(now: Date): EventResponseType {
  const startsAt = upcomingSaturday(now);
  const endsAt = new Date(startsAt.getTime() + 36 * 60 * 60 * 1000);

  return {
    entity_type: "EVENT",
    ksuid: SAMPLE_CONGRESS_KSUID,
    name: "Two Day Congress",
    description,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    category: ["congress"],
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

const WEEKEND_ONE = ["friday", "saturday", "sunday"];
const MIDWEEK = ["monday", "tuesday", "wednesday", "thursday"];
const WEEKEND_TWO = ["friday-2", "saturday-2", "sunday-2", "monday-2"];
const MAIN_WEEK = [...MIDWEEK, ...WEEKEND_TWO];
const ALL_DAYS = [...WEEKEND_ONE, ...MAIN_WEEK];

const massiveDays = ALL_DAYS.map((key) => {
  const weekday = key.replace("-2", "");
  return { key, title: `${weekday[0]?.toUpperCase()}${weekday.slice(1)}` };
});

const massiveTypes = [
  { key: "workshops", title: "Daytime Workshops" },
  { key: "beach-party", title: "Beach Party" },
  { key: "island-party", title: "Island Party" },
  { key: "night-party", title: "Night Party" },
];

const massiveItemKsuid = (day: string, type: string) => `${SAMPLE_MASSIVE_KSUID}-${day}-${type}`;

/** The island party is one night only, and the last day is just a closing party. */
const isMassiveSession = (day: string, type: string) =>
  type === "island-party" ? day === "tuesday" : type === "night-party" || day !== "monday-2";

/** Sessions are only sold in passes, so they have no price of their own. */
const massiveItems = massiveDays.flatMap((day) =>
  massiveTypes
    .filter((type) => isMassiveSession(day.key, type.key))
    .map(
      (type) =>
        ({
          ksuid: massiveItemKsuid(day.key, type.key),
          entity_type: "ITEM",
          parent_event_ksuid: SAMPLE_MASSIVE_KSUID,
          name: `${day.title} ${type.title}`,
          description: "",
          not_purchaseable: true,
          status: "live",
          column: type.key,
          row: day.key,
        }) as SampleItem,
    ),
);

const massivePass = (key: string, name: string, description: string, days: string[], types: string[], price: number) =>
  ({
    ksuid: `${SAMPLE_MASSIVE_KSUID}-${key}`,
    entity_type: "BUNDLE",
    parent_event_ksuid: SAMPLE_MASSIVE_KSUID,
    name,
    description,
    includes: days.flatMap((day) =>
      types.filter((type) => isMassiveSession(day, type)).map((type) => massiveItemKsuid(day, type)),
    ),
    primary_price: price,
    primary_price_name: "Standard",
    status: "live",
  }) as SampleBundle;

/** An eleven-day event sold only in passes, many of them overlapping, with a big pricing table of what each covers. */
function getSampleMassive(now: Date): EventResponseType {
  // The Friday before the sample Saturday, until the small hours after the closing party on Monday week.
  const startsAt = new Date(upcomingSaturday(now).getTime() - 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + (10 * 24 + 16) * 60 * 60 * 1000);
  const parties = ["beach-party", "night-party"];
  const standard = ["workshops", ...parties];

  return {
    ...getSampleCongress(now),
    ksuid: SAMPLE_MASSIVE_KSUID,
    name: "Massive Event",
    description: JSON.stringify({
      type: "doc",
      content: [
        text("Eleven days of workshops, beach parties and late nights. This is a sample event, for previewing your theme."),
        text("Every session is sold as part of a pass, from a few days to the whole event."),
      ],
    }),
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    capacity: 1000,
    meta: { highlight_bundle_ksuid: `${SAMPLE_MASSIVE_KSUID}-full` },
    pricing_table: {
      enabled: true,
      column_title: "Type",
      row_title: "Day",
      columns: massiveTypes,
      rows: massiveDays,
    },
    items: massiveItems,
    bundles: [
      massivePass("everything", "Two in One Full Pass", "The opening weekend and the main week: workshops and two parties a day.", ALL_DAYS, standard, 60000),
      massivePass("premium", "Premium Pass", "The main week, with the exclusive Island Party.", MAIN_WEEK, [...standard, "island-party"], 48000),
      massivePass("full", "Full Pass", "The main week: all the workshops and all the parties.", MAIN_WEEK, standard, 44000),
      massivePass("everything-party", "Two in One Party Pass", "Every party from the opening weekend to the last night.", ALL_DAYS, parties, 41000),
      massivePass("signature", "Signature Pass", "Wednesday to the end: a long weekend, but longer.", ["wednesday", "thursday", ...WEEKEND_TWO], standard, 32000),
      massivePass("premium-party", "Premium Party Pass", "The main week's parties, with the exclusive Island Party.", MAIN_WEEK, [...parties, "island-party"], 30000),
      massivePass("party", "Party Pass", "The main week's parties, on the beach and into the night.", MAIN_WEEK, parties, 27000),
      massivePass("opening", "Opening Weekend Pass", "The first three days, workshops and parties.", WEEKEND_ONE, standard, 23500),
      massivePass("midweek", "Midweek Pass", "Monday to Thursday, for when your weekend is already taken.", MIDWEEK, standard, 22000),
      massivePass("signature-party", "Signature Party Pass", "Every party from Wednesday to the end.", ["wednesday", "thursday", ...WEEKEND_TWO], parties, 21000),
      massivePass("kick-start", "Kick-start Pass", "Monday and Tuesday, workshops and parties.", ["monday", "tuesday"], standard, 13000),
    ],
  };
}

const basicTicket = (key: string, name: string, description: string, price: number) => ({
  ksuid: `${SAMPLE_BASIC_KSUID}-${key}`,
  parent_event_ksuid: SAMPLE_BASIC_KSUID,
  name,
  description,
  primary_price: price,
  primary_price_name: "Standard",
  status: "live",
});

const basicItem = (key: string, name: string, description: string, price: number) =>
  ({ ...basicTicket(key, name, description, price), entity_type: "ITEM" }) as SampleItem;

const basicBundle = (key: string, name: string, description: string, includes: string[], price: number) =>
  ({
    ...basicTicket(key, name, description, price),
    entity_type: "BUNDLE",
    includes: includes.map((itemKey) => `${SAMPLE_BASIC_KSUID}-${itemKey}`),
  }) as SampleBundle;

/** A one-day event with bundles and no pricing table, so its bundles and items are all shown as cards. */
function getSampleBasic(now: Date): EventResponseType {
  const startsAt = upcomingSaturday(now);
  const endsAt = new Date(startsAt.getTime() + 14 * 60 * 60 * 1000);

  return {
    ...getSampleCongress(now),
    ksuid: SAMPLE_BASIC_KSUID,
    name: "Basic Event",
    description: JSON.stringify({
      type: "doc",
      content: [text("An afternoon of workshops and a party. This is a sample event, for previewing your theme.")],
    }),
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    category: ["workshop", "party"],
    capacity: 120,
    meta: undefined,
    pricing_table: undefined,
    items: [
      basicItem("improvers", "Improvers Workshop", "Build on the basics.", 1500),
      basicItem("advanced", "Advanced Workshop", "For confident dancers.", 1500),
      basicItem("party", "Evening Party", "Social dancing until late.", 1000),
    ],
    bundles: [
      basicBundle("day", "Full Day", "Both workshops and the party.", ["improvers", "advanced", "party"], 3200),
      basicBundle("improvers-party", "Improvers & Party", "The improvers workshop, then the party.", ["improvers", "party"], 2200),
    ],
  };
}

/** A sample event in the shape the public events API returns, or undefined if there isn't one with this ksuid. */
export function getSampleEvent(ksuid: string, now = new Date()): EventResponseType | undefined {
  if (ksuid === SAMPLE_CONGRESS_KSUID) return getSampleCongress(now);
  if (ksuid === SAMPLE_MASSIVE_KSUID) return getSampleMassive(now);
  if (ksuid === SAMPLE_BASIC_KSUID) return getSampleBasic(now);
  return undefined;
}
