import { MutationSchema, isMappingMutation, type Mutation } from "./mutations";
type Identity = { id: string; email: string };
export type DatabaseDependencies = {
  authenticate: () => Promise<Identity | Response>;
  isDeveloper: (email: string) => Promise<boolean>;
  canMap: (email: string) => Promise<boolean>;
  mutate: (input: Mutation, actor: string) => Promise<void>;
};
export function databasePatch(deps: DatabaseDependencies) {
  return async (request: Request) => {
    const user = await deps.authenticate();
    if (user instanceof Response) return user;
    if (!(await deps.isDeveloper(user.email)))
      return Response.json(
        { error: "Developer access is required." },
        { status: 403 },
      );
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      return Response.json({ error: "Request not allowed." }, { status: 403 });
    try {
      const parsed = MutationSchema.safeParse(await request.json());
      if (!parsed.success)
        return Response.json(
          { error: "Check the form and required confirmation." },
          { status: 400 },
        );
      if (isMappingMutation(parsed.data) && !(await deps.canMap(user.email)))
        return Response.json(
          { error: "Radiopaedia mapping management permission is required." },
          { status: 403 },
        );
      await deps.mutate(parsed.data, user.id);
      return Response.json(
        { ok: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return Response.json(
        {
          error:
            "Changes could not be saved. Refresh and check for an existing alias or a changed record before retrying.",
        },
        { status: 400 },
      );
    }
  };
}
