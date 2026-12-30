import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  NoSuchKey,
} from '@aws-sdk/client-s3'

export type ChatUpload = {
  key: string
  body: File
  httpMetadata: { contentType: string; contentDisposition: string }
  customMetadata: { uploader: string; originalName: string; expires?: string }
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

function location(key: string) {
  const Bucket = process.env.R2_PRIVATE_UPLOAD_BUCKET
  if (!Bucket) throw new Error('Private upload bucket is not configured')
  return { Bucket, Key: key }
}

export async function storeUpload(upload: ChatUpload) {
  await getS3Client().send(
    new PutObjectCommand({
      ...location(upload.key),
      Body: new Uint8Array(await upload.body.arrayBuffer()),
      ContentType: upload.httpMetadata.contentType,
      ContentDisposition: upload.httpMetadata.contentDisposition,
      Metadata: upload.customMetadata,
    })
  )
}

export async function readUpload(key: string) {
  try {
    const object = await getS3Client().send(new GetObjectCommand(location(key)))
    if (!object.Body) return null
    return {
      body: object.Body.transformToWebStream(),
      customMetadata: object.Metadata,
      httpMetadata: {
        contentType: object.ContentType,
        contentDisposition: object.ContentDisposition,
      },
    }
  } catch (error) {
    if (error instanceof NoSuchKey) return null
    throw error
  }
}

export async function deleteUpload(key: string) {
  await getS3Client().send(new DeleteObjectCommand(location(key)))
}

export async function deleteUploads(prefix: string) {
  const { Bucket } = location(prefix)
  for (;;) {
    const page = await getS3Client().send(new ListObjectsV2Command({ Bucket, Prefix: prefix }))
    const Objects = (page.Contents ?? []).map(({ Key }) => ({ Key }))
    if (Objects.length) {
      const { Errors } = await getS3Client().send(
        new DeleteObjectsCommand({ Bucket, Delete: { Objects } })
      )
      if (Errors?.length) throw new Error('Could not delete every upload')
    }
    if (!page.IsTruncated) return
  }
}
