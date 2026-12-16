import { describe, expect, it } from "vitest";
import { transformFormData, transformFormDataForSubmit } from "./DynamicForm";

const metadata = { primary_price: { currencyField: true }, secondary_price: { currencyField: true } };
type Prices = { primary_price?: number; secondary_price?: number };
const display = (values: Record<string, unknown>) => transformFormData(values, metadata) as Prices;

/** What the form autosaves: its values in the API's units, as Save sends them. */
const draftOf = (onScreen: Record<string, unknown>, dirty: Record<string, boolean> = {}) =>
  transformFormDataForSubmit(onScreen, metadata, dirty);

describe("price drafts", () => {
  it("survive being reloaded again and again", () => {
    // £410 from the server, shown in pounds.
    let onScreen: Prices = display({ primary_price: 41000 });
    expect(onScreen.primary_price).toBe(410);
    for (let reload = 0; reload < 3; reload += 1) {
      onScreen = display(draftOf(onScreen));
    }
    expect(onScreen.primary_price).toBe(410);
  });

  it("keep an edited price (already in pennies on screen) and an untouched one", () => {
    // The input turns what's typed (£12.50) into pennies; the untouched price is still in pounds.
    const draft = draftOf({ primary_price: 1250, secondary_price: 8 }, { primary_price: true });
    expect(draft).toMatchObject({ primary_price: 1250, secondary_price: 800 });
    expect(display(draft)).toMatchObject({ primary_price: 12.5, secondary_price: 8 });
  });
});
