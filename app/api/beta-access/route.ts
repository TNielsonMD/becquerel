// Older landing pages may still submit this form. Leave the body unread.
export function POST(_request: Request) {
  return Response.json(
    { error: "Becquerel is in a closed institutional beta and is not accepting applications." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
