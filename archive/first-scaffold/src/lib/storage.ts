export interface StorageUploadRequest {
  tenantId: string;
  folder: "storefront" | "pdfs" | "proofs" | "attachments" | "audio";
  filename: string;
  contentType: string;
}

export interface SignedUploadTarget {
  bucket: string;
  objectPath: string;
  publicUrl: string;
  uploadMode: "gcs_signed" | "demo_local";
}

/**
 * Generates tenant-prefixed Cloud Storage paths so assets are strictly isolated.
 * Production should swap the upload URL signer with @google-cloud/storage getSignedUrl().
 */
export function buildTenantObjectPath(req: StorageUploadRequest): SignedUploadTarget {
  const safeName = req.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const safeTenant = req.tenantId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const bucket = process.env.GCS_BUCKET_NAME || "accelsmb-assets-demo";
  const objectPath = `tenants/${safeTenant}/${req.folder}/${Date.now()}-${safeName}`;

  const isLive = Boolean(process.env.GCS_BUCKET_NAME && process.env.GOOGLE_CLOUD_PROJECT);
  return {
    bucket,
    objectPath,
    publicUrl: isLive
      ? `https://storage.googleapis.com/${bucket}/${objectPath}`
      : `/api/demo-assets/${encodeURIComponent(objectPath)}`,
    uploadMode: isLive ? "gcs_signed" : "demo_local",
  };
}
