/** Client-side AES-256-GCM encryption for media blobs before uploading to Cloudflare R2 / S3. */
export async function encryptFileBlob(file: File): Promise<{
  ciphertext: Blob;
  ivBase64: string;
  keyBase64: string;
}> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = await file.arrayBuffer();
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  const rawKey = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  return {
    ciphertext: new Blob([encrypted], { type: 'application/octet-stream' }),
    ivBase64: btoa(String.fromCharCode(...iv)),
    keyBase64: btoa(String.fromCharCode(...rawKey)),
  };
}
