export const handedToEve: Record<string, unknown>[] = [];

export default {
  fetch: async (request: Request) => {
    handedToEve.push(await request.json());
    return new Response(null, { status: 200 });
  },
};
