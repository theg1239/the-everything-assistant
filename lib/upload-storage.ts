import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

export type ChatUpload = {
  key: string
  body: ArrayBuffer
  httpMetadata: { contentType: string; contentDisposition: string }
  customMetadata: { uploader: string; originalName: string }
}

const getS3Client = () => {
  const endpoint = process.env.R2_ENDPOINT
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error('Missing R2 credentials (R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)')
  }

  return new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  })
}

const buildPublicUrl = (bucket: string, key: string) => {
  const base = process.env.R2_PUBLIC_BASE_URL || process.env.R2_ENDPOINT
  if (!base) return ''

  const trimmed = base.replace(/\/$/, '')
  if (process.env.R2_PUBLIC_BASE_URL) {
    return `${trimmed}/${encodeURIComponent(key)}`
  }
  return `${trimmed}/${bucket}/${encodeURIComponent(key)}`
}

// Node development uses the S3 API. The Worker build uses its native R2 binding.
export async function storeUpload(upload: ChatUpload): Promise<string> {
  const bucket = process.env.R2_UPLOAD_BUCKET
  if (!bucket) throw new Error('R2_UPLOAD_BUCKET is not configured')
  const client = getS3Client()
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: upload.key,
      Body: new Uint8Array(upload.body),
      ContentType: upload.httpMetadata.contentType,
      ContentDisposition: upload.httpMetadata.contentDisposition,
      Metadata: upload.customMetadata,
    })
  )
  return buildPublicUrl(bucket, upload.key)
}
