# Newcastle Salsa Congress: site plan

Their site (31 pages, read on 1 January 2027) becomes 7 pages. This is for the pitch demo, and for building their real site after it.
It uses the `newcastle-salsa-congress` theme. Facts marked **(confirm)** are contradicted somewhere on their own site: see [To confirm](#to-confirm).

## Pages

| Page | Address | In the menu | Replaces |
| --- | --- | --- | --- |
| Home | `/` (the page called `home`) | Logo links here | Both home pages, About us, Photos, Event news |
| Programme | `/programme` | Programme | Programme, 3 day timetables, DJ timetables, Pre-party, Party nights, Daytime dancing, Dance styles |
| Artists | `/line-up` | Artists | Artists 2027 |
| Hotel & travel | `/hotel-travel` | Hotel & travel | Accommodation, Grand Hotel, Travel plans & room shares |
| Help | `/help` | Help | FAQs, Contact |
| Tickets | The event page, `/events/<event id>` | **Book now**, shown as a button | Tickets, Problem with booking or payment |
| Policies | `/policies` | No: linked from Help and Tickets | Terms, Code of conduct, Refunds, Wristbands, PAR-Q, Lifts & dips |

Not moving across:

- **August Latin dance event:** its own event in Dance Engine. It then shows at `/events`.
- **XSalsa classes in Durham:** a different audience. Link to it from Help, or give it its own site later.
- **Newcastle App:** the page is empty.

### Setup

- Turn on **Settings → Organisation → Single page site**, or `/` shows the events list instead of Home.
- The menu comes from one **Menu** section on `home`. It applies to every page.
- **Don't use `/artists`.** Solo has a hard-coded page there listing another event's artists, and it wins over a content page.
- There is no table section, so timetables can't be built as grids (see [Programme](#programme)).

## Home

Job: say what it is, when and where, then get people to Tickets.

| # | Section | Content |
| --- | --- | --- |
| 1 | Hero | Label: "7–10 January 2027 · Holiday Inn, Seaton Burn". Heading: "The friendliest dance congress in the UK". Intro: 120 workshops, 60+ artists, parties till dawn. Buttons: Book now, See the programme |
| 2 | Three column callout | **Learn:** 120 workshops, complete beginner to masterclass. **Party:** salsa, bachata and kizomba rooms every night. **Belong:** nearly 20 years of bringing dancers together |
| 3 | Section grid, as cards | The weekend at a glance: Thursday pre-party, Friday, Saturday (Sweet Seventies), Sunday. Two lines each, linking to that day on Programme |
| 4 | Image and text | Headline artists: Nicolai Vigneswaren, Andreas Ru, Lewis & Katrin, Tamba, Rasa Pauzaite. Button: Meet the artists |
| 5 | Testimonials | Real reviews with names. Their site has one unnamed quote, so **ask them for three or four** |
| 6 | Image | One big crowd photo by their photographer (Emma Lou) |
| 7 | Image and text | Hosts Sam & Natalie, in their own words. Keep it short |
| 8 | Call to action | "Ready to dance?" Book now. Second link: Where to stay |
| 9 | Text | 2028 dates: 7–9 January, pre-party on the 6th |
| – | Menu | Anywhere on the page |

A countdown would suit section 1 or 8, but only once the theme's countdown has been checked.

## Programme

Job: what's on, when and in which room. People will use this on a phone during the weekend.

| # | Section | Content |
| --- | --- | --- |
| 1 | Hero | "Four days, 120 workshops". Buttons jump to `#thursday`, `#friday`, `#saturday`, `#sunday` |
| 2 | Text | How it works: 50 minute workshops, the four levels, and putting your name down at Salsa Reception for popular ones (first come, first served; it doesn't guarantee entry) |
| 3 | Menu jump + Image and text | **Thursday pre-party:** free with a Gold Pass. Workshops, then salsa, bachata, kizomba and line-ups with Eşref and DJ Marky |
| 4 | Menu jump + Text, three times | **Friday, Saturday, Sunday:** opening time, workshops by time, shows, party rooms |
| 5 | Call to action | Saturday is Sweet Seventies. Fancy dress is optional |
| 6 | FAQ | One question per style: "What is kizomba?" and so on, two sentences each. Their page has 2,000 words on this |

**Timetables:** put each day in as text, with the time as a heading and one line per room, like this:

> **3pm**
> Cheviot 1 & 2: Phil Kaila, Salsa shines (Improvers)
> Cheviot 3: Sarah Leigh, Reggaeton (All levels)

It reads well on a phone, can be searched, and can be corrected on the day. Their current pictures can't. The full text is [below](#workshop-timetables).
A proper timetable section, filtered by day, style and level, would be a strong thing to offer them, but it isn't built: don't show it as if it were.

### The days

| | Reception | Workshops | Dinner break | Party | Shows | Rooms after the shows |
| --- | --- | --- | --- | --- | --- | --- |
| Thursday | – | 8pm | – | From 7pm **(confirm)** | – | One relaxed party |
| Friday | 2pm | 3pm | – | 9pm | 11pm | Salsa & mix: Cheviot 1 & 2. Bachata: Ridley. Kizomba: Cheviot 3 |
| Saturday | 9.30am **(confirm)** | 9am | 7pm | 8.30pm in Samalie, 9.30pm in Cheviot | 11pm | Same as Friday |
| Sunday | 10am **(confirm)** | 9.30am | 7.30pm | 9.30pm | 11pm **(confirm)** | Same as Friday |

## Artists

Job: show the quality of the line-up quickly.

1. **Hero:** "World champions to local heroes".
2. **Section grid, as cards:** headline artists, each with a photo, name, styles and two lines.
3. **Section grid, as cards:** everyone else teaching, with a photo and styles.
4. **Text:** DJs, then performers, then the photographer.
5. **Call to action:** Book now.

Names as listed on their site:

- **Teachers:** Angeleon BG, Alfie Alleyne, Andreas Ru "Salsa Rebel", Aaron Bradley-Bevan, Basil Pinnock & Heidi Turner, Beatriz & Laia, Ben & Steph, Brooke Jay, Donna Taylor, Gill Alleyne, Emma Tan, Eşref Parranda Ulas, Heather & Gio, Jeydikson Lima, Jo Barret, Joanne & Graham, John & Hanna, John Paul Tango, Katie Harley, Korey & Kaleigh, Laura Marvel, Leane Cavanagh, Lewis & Katrin, Lotty Dall, Mariana Petryk, Mark Hobbs, Martin Martinez & Teddy Ivanova, Phil Kaila, Rahul Salsa Twin (TBC), Rasa Pauzaite, Richard & Angela, Rohan Brown, Sally Green, Sam & Natalie, Sarah Leigh, Sisi Zheng, Sue Spice, Tamba, Valentino, Xris Pentland
- **DJs:** John Seddon, Jeydikson, Mark Hobbs, Martinez, Muzu, Puma, Rohan Brown, Sally, Xris
- **Performers:** the page has two overlapping lists, so ask for the final one

On the timetable but missing from that list: Nicolai Vigneswaren (only in the page's introduction), Libby Fairhurst, Bachatalicious, Tees Valley Salsa, Canni Salsa (only listed as performers), Tudor & Laia.
Spellings differ between pages (Korey/Kory, Kaleigh/Kayleigh, Steph/Stef, Barret/Barratt, Leane/Leanne), so **get them checked before publishing**.

## Hotel & travel

| # | Section | Content |
| --- | --- | --- |
| 1 | Hero | "Stay where the party is". Holiday Inn, Great North Road, Seaton Burn, NE13 6BP |
| 2 | Image and text | **Holiday Inn:** ring the hotel, weekdays 9am–5pm, and quote "salsa congress". Don't book online, as it shows as full because rooms are held for the congress. It sells out, so ask for the waiting list. 20% off spa treatments on Thursday and Monday |
| 3 | Section grid, as cards | **If it's full.** Walking distance: Travelodge Seaton Burn NE13 6EP. A few minutes' drive: Grand Hotel NE3 5HN (their second choice), Snowy Owl NE23 8AU, Premier Inn NE23 7QA, Novotel NE3 3TY. About 12 minutes: Holiday Inn Express NE16 3BE and the airport hotels (Premier Inn, Britannia, DoubleTree) |
| 4 | Three column callout | **Train:** Newcastle, or Cramlington if you're coming from Scotland. **Car:** 300 free spaces, but busy on Saturday evening. **Plane, bus or coach:** a short taxi from the airport; Cramlington is the best bus stop |
| 5 | Call to action | Room, car and taxi shares: their Facebook group |

Leave the Grand Hotel's prices out until they send new ones: the published rates are for January 2025.

## Help

FAQ sections by topic, then contact details.

- **Passes:** what each includes, whether you get a ticket, what's sold on the door, and sold-out passes and official resales
- **Arriving:** when reception opens, what to bring, wristbands (keep it on all weekend; a lost one is charged at full price)
- **During the weekend:** levels, popular workshops, food and water, practice rooms
- **Changing plans:** name changes (£6), deferrals (£12), and the deadline **(confirm)**. Link to Policies
- **Photos:** you may be photographed, and how to opt out at check-in
- **Feeling unsafe:** find a steward (lanyard, front desk), and a link to the code of conduct
- **Contact:** phone, text and email. Suggest a congress email address in place of the personal one

**"Will I get a ticket?" needs a new answer.** Theirs says proof of payment is the ticket. With Dance Engine, buyers get a ticket.

## Tickets

This is the event in Dance Engine, not a content page. Event: Newcastle Salsa Congress 2027, 7–10 January 2027, Holiday Inn Seaton Burn.

| Pass | Price | Includes |
| --- | --- | --- |
| Gold Pass | £169 **(confirm)** | Everything, Thursday to Sunday: pre-party, all workshops and masterclasses, parties and shows |
| Friday Pass | £35 | Friday afternoon and evening workshops, party and shows. Online only |
| Saturday Night Pass | £29 | Doors 7pm, workshops from 8.30pm, party and shows |
| Sunday Afternoon & Night Pass | £69 **(confirm)** | Workshops from midday, party and shows |

- "No booking fees" is one of their selling points, so show all-in prices.
- Their tickets page says the remaining Gold Passes are for **leads only**, and graphics show some passes as sold out. Ask what's really left.
- Online payment replaces their bank transfer and PayPal instructions. Their site publishes personal bank details on several pages: **don't copy them anywhere**, and suggest they take them down.

## Policies

One page with a menu jump for each part, in this order:

1. **Code of conduct** and how to report a problem. Keep their wording: it's good
2. **Refunds, name changes and deferrals**, as one version in place of their two
3. **Wristbands**
4. **Health questionnaire (PAR-Q)**
5. **Lifts & dips waiver**

They need to approve any rewording here. The waiver tries to exclude liability for negligence, which UK law limits, so suggest they have it checked.

## To confirm

| What | Their site says |
| --- | --- |
| Gold Pass price | £169 on most pages, £99 on About us |
| Dates | 7th–10th, 8th–10th, and "8th–11th" on posters |
| Pre-party start | 7pm on three pages, 8pm on the congress home page |
| Saturday opening | Reception 9.30am and workshops 10am, but the timetable starts at 9am |
| Sunday opening | Reception 10am and workshops "10.30pm", but the timetable starts at 9.30am |
| Sunday shows | 11pm on Programme. Last year's DJ timetable had 10.30pm |
| Sunday passes | £19 cash on the door in the FAQ, £69 online on Tickets |
| Saturday theme | Sweet Seventies. About us still says Icons |
| Refund if they cancel | A full refund on one page, less PayPal fees on another |
| Name change deadline | 72 hours before, given as both Tuesday 3pm and Thursday 3pm |
| How long it's been running | "Nearly 20 years", and "17th year" on About us |
| DJ timetables | Still January 2026, so 2027's are needed |
| Hotel booking line | Five different numbers across their pages |

**Also needed from them:** original photos without text on them, artist photos, named reviews, the final performer list and the Saturday and Sunday timetable originals.

## Order of work

1. **For the demo:** the event and its passes, then Home and Programme. They show the biggest improvement.
2. **Next:** Artists, Hotel & travel, Help.
3. **Before it goes live:** Policies, and every **(confirm)** answered.

In the theme, still to do or check: the footer colour, countdown, sidebar, logo carousel, embeds and checkout page.

## Workshop timetables

Typed out from the pictures on their site, so check them against the originals. Levels: **All**, **Imp** (improvers), **Int** (intermediate), **Adv** (advanced).
There are 120 workshops: 18 on Friday, 53 on Saturday and 49 on Sunday.

### Friday

| Time | Cheviot 1 & 2 | Cheviot 3 | Ridley | Samalie |
| --- | --- | --- | --- | --- |
| 3pm | Phil Kaila, Salsa shines (Imp) | Sarah Leigh, Reggaeton (All) | Tees Valley Salsa, Bachata (All) | Social dancing |
| 4pm | Libby Fairhurst, Salsa footwork & styling (Imp) | Donna, Bolero (All) | John & Hanna, Crossbody salsa (All) | Social dancing |
| 5pm | Lewis & Katrin, Salsa turn patterns (Imp) | Sal K, Kizomba intro (All) | Eşref, Rueda de casino (Imp) | Social dancing |
| 6pm | Closed for rehearsals | Nicolai V, Smooth salsa (Imp) | Andreas Ru, Dirty Dancing (All) | Social dancing |
| 7pm | Gill Alleyne, Cha cha (Imp) | Richard & Angela, Crossbody salsa (Int) | Andreas Ru, Dirty Dancing, continued (All) | Social dancing |
| 8pm | Jeydikson Lima, Kizomba (Imp) | Angeleon BG, Cuban salsa (All) | Rasa, Ladies' salsa styling (Int) | Social dancing |
| 9pm | Party and shows | Party and shows | John Paul, Tango (Imp) | – |

The Dirty Dancing workshop runs for two hours and has 70 places.

### Saturday

| Time | Cheviot 1 & 2 | Cheviot 3 | Hadrian | Vickers | Stephenson | Samalie |
| --- | --- | --- | --- | --- | --- | --- |
| 9am | Lotty Dall, Seventies Fitsteps (All) | – | – | – | – | – |
| 10am | Sue Spice, Cha cha (All) | Sarah Leigh, Cubaton (All) | Donna, Bolero (Imp) | – | – | – |
| 11am | Rasa, Bachata moderna partnerwork (Int) | Lewis & Katrin, Crossbody salsa (Int) | Eşref, Salsa casino (All) | Sarah Leigh, Body isolation (All) | Ben & Stef, Role rotation (Imp) | John & Hanna, Bachata (Imp) |
| 12pm | Tamba, Musicality (All) | Basil & Heidi, Conversion to On2 (Imp) | Rohan Brown, Son suelta (Imp) | Sam & Natalie, Bachata (Imp) | Angeleon BG, Cuban salsa (All) | Phil Kaila, Dips and tricks (Adv) |
| 1pm | Andreas Ru, Smooth salsa (Int) | Valentino, Rumba (Imp) | Bachatalicious, Sensual bachata (Imp) | Mariana Petryk, Dominican bachata (Imp) | Richard & Angela, Crossbody salsa (Int) | Korey & Kayleigh, Waltz (Imp) |
| 2pm | Valentino, Cha cha (Imp) | Basil & Heidi, Dance to understand music (Imp) | Rohan Brown, Switch class (All) | Leanne, Kizomba (Int) | Bachatalicious, Sensual bachata masterclass (Adv) | Eşref, Rueda de casino (Imp) |
| 3pm | Korey & Kayleigh, Jive (Imp) | Alfie Alleyne, Kizomba (Int) | Andreas Ru, Dips and tricks (Int) | Mariana Petryk, Bachata styling (Int) | Laura Marvel, Salsa (Imp) | Tudor & Laia, Role rotation (All) |
| 4pm | Basil & Heidi, Son Cubano (All) | Rasa, Choreography & freestyle (Imp) | Sal K, Kizomba connections (Int) | Tees Valley Salsa, Crossbody salsa (Imp) | Angeleon BG, Rueda structures (Imp) | Valentino, Samba (All) |
| 5pm | Gill Alleyne, Bachata (Int) | Tamba, Transform your social dancing (All) | Sal K, Kizomba (Imp) | Xris Pentland, Crossbody salsa (Adv) | – | Social dancing |
| 6pm | Jeydikson Lima, Afro house (Imp) | Angeleon BG, Cuban salsa (Int) | Alfie Alleyne, Kizomba (All) | Richard & Angela, Crossbody salsa (All) | – | Social dancing |
| 7pm | Dinner break and show rehearsals | | | | | |
| 8.30pm | Jeydikson Lima, Kizomba (Imp) | Martin Martinez, Sensual bachata (Imp) | John & Hanna, Crossbody salsa (Imp) | Brooke, Country line dance (All) | – | Party starts |

Also at 2pm, in the Hunter Room: Phil Kaila, Merengue (Imp).
Their two Saturday pictures differ on Phil Kaila's 12pm class: one says "Dips and tricks", the other "Kizomba dips and tricks".

### Sunday

| Time | Cheviot 1 & 2 | Cheviot 3 | Hadrian | Vickers | Stephenson | Samalie |
| --- | --- | --- | --- | --- | --- | --- |
| 9.30am | Lotty Dall, Seventies Fitsteps (All) | – | – | – | – | – |
| 10.30am | Katie Harley, Bachata (Imp) | Sarah Leigh, The Stretch Edits (All) | Laura Marvel, Salsa (Imp) | Practice | Practice | Chilled social |
| 11.30am | Rasa, Bachata footwork, musicality (All) | Alfie Alleyne, Kizomba fusion (All) | Korey & Kayleigh, Quickstep (All) | Bachatalicious, Sensual bachata masterclass (Adv) | Practice | Xris Pentland, Crossbody salsa (Imp) |
| 12.30pm | Andreas Ru, Smooth salsa (Imp) | Tamba, Cuban masterclass (Adv) | Sal K, Kizomba (Int) | Mariana Petryk, Bachata (All) | Sarah Leigh, Repartu, Cuban urban styling (Imp) | Phil Kaila, Afrobeats (Imp) |
| 1.30pm | Rohan Brown, Rueda (Imp) | Valentino, Cha cha (All) | Lewis & Katrin, Crossbody salsa (Int) | Phil Kaila, Merengue (All) | Tudor & Laia, Role rotation (All) | Ben & Stef, Bachatango (Imp) |
| 2.30pm | Andreas Ru, Dips & tricks (Int) | Basil & Heidi, Pachanga (Imp) | John Paul, Tango (All) | Jo Barratt, Beginners' Cuban (All) | Sue Spice, Cha cha (Imp) | Brooke, Country line dance (All) |
| 3.30pm | Xris Pentland, Crossbody salsa (Adv) | Rasa, Dominican bachata (All) | Valentino, Rumba (Imp) | Leanne, Kizomba (Imp) | Angeleon BG, Cuban salsa (Int) | Tango social |
| 4.30pm | Bachatalicious, Sensual bachata (Imp) | Richard & Angela, Crossbody salsa (Imp) | Basil & Heidi, Dance to understand the music (Int) | Alfie Alleyne, Kizomba (Imp) | Laura Marvel, Bachata (All) | – |
| 5.30pm | Korey & Kayleigh, Samba (All) | John & Hanna, Bachatango (Int) | Valentino, Cha cha (Adv) | Canni Salsa, Cuban building blocks (Imp) | Guest teacher (Imp) | – |
| 6.30pm | Jeydikson Lima, Roda de samba (Imp) | Aaron Bradley-Bevan, Enhance your dance (All) | Richard & Angela, Crossbody salsa (Int) | Sisi Zheng, Bachata styling (All) | Practice | Cha cha social |
| 7.30pm | Dinner break and show rehearsals | | | | | Rumba & samba social |
| 8.30pm | Eşref, Rueda casino (All) | Aaron Bradley-Bevan, Bachata styling for everyone (All) | Laura Marvel, Crossbody salsa (Imp) | – | – | Party till late |
