import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const organisation = request.headers.get("x-site-org");
  const apiBase = process.env.NEXT_PUBLIC_DANCE_ENGINE_API;
  if (!organisation || organisation === "default-org") {
    return NextResponse.json({ message: "Organisation not found." }, { status: 404 });
  }
  if (!apiBase) {
    return NextResponse.json({ message: "Checkout is temporarily unavailable." }, { status: 503 });
  }

  let order: unknown;
  try {
    order = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid checkout order." }, { status: 400 });
  }

  try {
    const response = await fetch(
      `${apiBase.replace(/\/$/, "")}/public/${encodeURIComponent(organisation)}/checkout/validate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order),
        cache: "no-store",
        signal: request.signal,
      },
    );
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = response.status < 500 && typeof data?.message === "string"
        ? data.message : "Unable to validate your order. Please try again.";
      return NextResponse.json({ message }, { status: response.status });
    }
    if (
      !Number.isInteger(data?.ticket_count) ||
      !Number.isInteger(data?.subtotal) ||
      !Number.isInteger(data?.platform_fee)
    ) {
      return NextResponse.json({ message: "Invalid checkout response." }, { status: 502 });
    }
    return NextResponse.json({
      ticket_count: data.ticket_count,
      subtotal: data.subtotal,
      platform_fee: data.platform_fee,
    });
  } catch {
    return NextResponse.json({ message: "Unable to validate your order. Please try again." }, { status: 502 });
  }
}
