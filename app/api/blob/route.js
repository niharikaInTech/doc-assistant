import { handleUpload } from "@vercel/blob/client";
import { del } from "@vercel/blob";

export async function POST(request) {
  try {
    const result = await handleUpload({
      body: await request.json(),
      request,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: ["application/pdf", "text/plain"],
        maximumSizeInBytes: 5 * 1024 * 1024,
        addRandomSuffix: true,
      }),
    });
    return Response.json(result);
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

// Remove the file once its text has been extracted
export async function DELETE(request) {
  const { url } = await request.json();
  await del(url);
  return Response.json({ ok: true });
}
