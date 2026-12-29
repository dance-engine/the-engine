// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import JumpToCartTab from "./JumpToCartTab";

it("links to the cart, and goes away while the cart is on screen", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let report: (entries: { isIntersecting: boolean; boundingClientRect: { top: number } }[]) => void = () => {};
  const observe = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof report) {
        report = callback;
      }
      observe = observe;
      disconnect() {}
    },
  );
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(<><JumpToCartTab /><section id="checkout" /></>));
  const tab = () => container.querySelector('a[href="#checkout"]');

  expect(observe).toHaveBeenCalledWith(container.querySelector("#checkout"));
  expect(tab()?.textContent).toBe("Jump to cart↓");
  act(() => report([{ isIntersecting: true, boundingClientRect: { top: 100 } }]));
  expect(tab()).toBeNull();
  act(() => report([{ isIntersecting: false, boundingClientRect: { top: 900 } }]));
  expect(tab()?.textContent).toBe("Jump to cart↓");
  // Scrolled past it, to the details further down the page.
  act(() => report([{ isIntersecting: false, boundingClientRect: { top: -900 } }]));
  expect(tab()?.textContent).toBe("Jump to cart↑");

  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
