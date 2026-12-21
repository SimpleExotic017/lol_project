import { supabase } from "@/lib/supabase";

const AVATARS_BUCKET = "avatars";

function getExtension(uri: string, mimeType?: string | null): string {
  if (mimeType?.includes("png")) return "png";
  if (mimeType?.includes("webp")) return "webp";
  const match = uri.split("?")[0].match(/\.([a-zA-Z0-9]+)$/);
  return match ? match[1].toLowerCase() : "jpg";
}

function getContentType(ext: string): string {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

export async function uploadProfileAvatar(
  profileId: string,
  sourceUri: string,
  mimeType?: string | null,
): Promise<string> {
  const ext = getExtension(sourceUri, mimeType);
  const objectPath = `${profileId}/avatar.${ext}`;

  const response = await fetch(sourceUri);
  const arrayBuffer = await response.arrayBuffer();

  const { error } = await supabase.storage
    .from(AVATARS_BUCKET)
    .upload(objectPath, arrayBuffer, {
      contentType: getContentType(ext),
      upsert: true,
    });

  if (error) {
    throw error;
  }

  const { data } = supabase.storage
    .from(AVATARS_BUCKET)
    .getPublicUrl(objectPath);
  return `${data.publicUrl}?v=${Date.now()}`;
}